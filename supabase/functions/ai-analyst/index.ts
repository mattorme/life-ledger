/**
 * The AI layer. It sits strictly on top of the analytics engine.
 *
 * The model reaches the user's data only through typed accessors that return
 * precomputed statistics — never SQL, never table access — and runs with the
 * caller's JWT, so RLS applies unchanged. The control loop, including the
 * fabrication guard, lives in ../_shared/loop.ts so it is unit-tested; this
 * file is the transport around it. See docs/08 §2.4.
 */
import Anthropic from 'npm:@anthropic-ai/sdk@0.71.0';
import { createClient } from '@supabase/supabase-js';
import { ANALYST_TOOLS, SYSTEM_PROMPT } from './tools.ts';
import {
  comparePeriods, getCorrelations, getGoals, getMetricSummary, listMetrics,
} from './accessors.ts';
import { runAnalystLoop, type EvidenceEntry, type ModelReply } from '../_shared/loop.ts';

const MODEL = 'claude-opus-5';
const MAX_QUESTION_LENGTH = 500;

const DRY_RUN_CALLS = [
  { name: 'list_metrics', input: {} },
  { name: 'get_metric_summary', input: { metric_slug: 'work.deep_work_s', days: 90 } },
  { name: 'compare_periods', input: { metric_slug: 'work.deep_work_s', grain: 'month' } },
  { name: 'get_correlations', input: { notable_only: true } },
  { name: 'get_goals', input: {} },
] as const;

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return json({ ok: false, error: err('validation', 'POST only') }, 405);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ ok: false, error: err('forbidden', 'Sign in first.') }, 401);

  let question = '';
  let dryRun = false;
  try {
    const body = await req.json();
    question = String(body.question ?? '').trim();
    dryRun = body.dry_run === true;
  } catch {
    return json({ ok: false, error: err('validation', 'Send a JSON body with a question.') }, 400);
  }

  if (!dryRun && question.length === 0) {
    return json({ ok: false, error: err('validation', 'Ask a question.') }, 400);
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    return json({ ok: false, error: err('validation', 'That question is too long.') }, 400);
  }

  // The caller's JWT, not the service key — RLS is the boundary.
  const db = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } },
  );

  const { data: userResult } = await db.auth.getUser();
  const userId = userResult?.user?.id;
  if (!userId) return json({ ok: false, error: err('forbidden', 'Sign in first.') }, 401);

  const runTool = (name: string, input: Record<string, unknown>) => dispatch(db, name, input);

  // Exercises every accessor without calling a model. Verifies the whole tool
  // layer — including that RLS scopes it to the caller — when no key is set,
  // and is the first thing to check when an answer looks wrong.
  if (dryRun) {
    const evidence: EvidenceEntry[] = [];
    for (const c of DRY_RUN_CALLS) {
      evidence.push({ tool: c.name, input: c.input, output: await runTool(c.name, c.input) });
    }
    return json({ ok: true, data: { answer: '(dry run — no model was called)', evidence } });
  }

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) {
    return json({
      ok: false,
      error: err('unexpected', 'The analyst is not configured. Set ANTHROPIC_API_KEY.'),
    }, 503);
  }

  const anthropic = new Anthropic({ apiKey });
  // deno-lint-ignore no-explicit-any
  const messages: any[] = [{
    // Delimited as data. The system prompt states that nothing inside is an
    // instruction, which is the defence against a prompt planted in a note.
    role: 'user',
    content: `<user_question>\n${question}\n</user_question>`,
  }];

  // Ids of tool_use blocks awaiting a result, in the order the loop will
  // execute them. The loop owns execution; this only relays the results.
  let pending: string[] = [];
  let relayed = 0;

  const callModel = async (evidence: readonly EvidenceEntry[]): Promise<ModelReply> => {
    // Relay results for evidence produced since the last call, all in ONE
    // user message — splitting them degrades parallel tool use.
    if (pending.length > 0) {
      const fresh = evidence.slice(relayed);
      messages.push({
        role: 'user',
        content: fresh.map((entry, i) => ({
          type: 'tool_result',
          tool_use_id: pending[i],
          content: JSON.stringify(entry.output),
        })),
      });
      relayed = evidence.length;
      pending = [];
    }

    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium' },
      tools: ANALYST_TOOLS as never,
      messages,
    });

    messages.push({ role: 'assistant', content: response.content });

    const toolUses = response.content
      .filter((b) => b.type === 'tool_use')
      .map((b) => {
        const block = b as { id: string; name: string; input: Record<string, unknown> };
        return { id: block.id, name: block.name, input: block.input };
      });

    pending = toolUses.map((u) => u.id);

    return {
      refused: response.stop_reason === 'refusal',
      toolUses,
      text: response.content
        .filter((b) => b.type === 'text')
        .map((b) => (b as { text: string }).text)
        .join('\n'),
    };
  };

  try {
    const outcome = await runAnalystLoop(callModel, runTool);

    if (!outcome.ok) {
      if (outcome.reason === 'unverified') {
        console.warn('analyst answer rejected', { unsupported: outcome.unsupported?.slice(0, 5) });
      }
      return json({ ok: false, error: err('unexpected', outcome.message) }, 200);
    }

    await persist(db, userId, question, outcome.answer, outcome.evidence);
    return json({ ok: true, data: { answer: outcome.answer, evidence: outcome.evidence } });
  } catch (error) {
    console.error('analyst failed', { name: (error as Error)?.name });
    return json({ ok: false, error: err('unexpected', 'The analyst is unavailable right now.') }, 502);
  }
});

// deno-lint-ignore no-explicit-any
function dispatch(db: any, name: string, input: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case 'list_metrics': return listMetrics(db);
    case 'get_metric_summary':
      return getMetricSummary(db, input as { metric_slug: string; days: number });
    case 'compare_periods':
      return comparePeriods(db, input as { metric_slug: string; grain: string });
    case 'get_correlations':
      return getCorrelations(db, input as { notable_only: boolean });
    case 'get_goals': return getGoals(db);
    // An unknown name is a bug or an injection attempt; never guess.
    default: return Promise.resolve({ error: `No tool named "${name}".` });
  }
}

// deno-lint-ignore no-explicit-any
async function persist(db: any, userId: string, question: string, answer: string, evidence: unknown) {
  const conversationId = crypto.randomUUID();
  await db.from('ai_conversations').insert({
    id: conversationId, user_id: userId, title: question.slice(0, 80),
  });
  await db.from('ai_messages').insert([
    { id: crypto.randomUUID(), user_id: userId, conversation_id: conversationId,
      role: 'user', content: question },
    // The exact evidence is stored, so any claim can be audited afterwards.
    { id: crypto.randomUUID(), user_id: userId, conversation_id: conversationId,
      role: 'assistant', content: answer, analytics_payload: evidence, model: MODEL },
  ]);
}

const err = (code: string, message: string) => ({ code, message });

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
