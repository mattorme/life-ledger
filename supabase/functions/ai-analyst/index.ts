/**
 * The AI layer. It sits strictly on top of the analytics engine.
 *
 * The model reaches the user's data only through typed accessors that return
 * precomputed statistics — never SQL, never table access — and runs with the
 * caller's JWT, so RLS applies unchanged. Every figure it can cite is present
 * in a tool result, and a post-check rejects answers containing numbers that
 * are not. See docs/08 §2.4.
 */
import Anthropic from 'npm:@anthropic-ai/sdk@0.71.0';
import { createClient } from '@supabase/supabase-js';
import { ANALYST_TOOLS, SYSTEM_PROMPT } from './tools.ts';
import {
  comparePeriods, getCorrelations, getGoals, getMetricSummary, listMetrics,
} from './accessors.ts';
import { verifyFigures } from '../_shared/verify.ts';

const MODEL = 'claude-opus-5';
const MAX_TOOL_ROUNDS = 8;
const MAX_QUESTION_LENGTH = 500;

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return json({ ok: false, error: err('validation', 'POST only') }, 405);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ ok: false, error: err('forbidden', 'Sign in first.') }, 401);

  let question: string;
  let dryRun = false;
  try {
    const body = await req.json();
    question = String(body.question ?? '').trim();
    dryRun = body.dry_run === true;
  } catch {
    return json({ ok: false, error: err('validation', 'Send a JSON body with a question.') }, 400);
  }

  if (question.length === 0) {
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

  // Runs every accessor and returns the evidence without calling a model.
  // Exercises the whole tool layer — including that RLS scopes it to the
  // caller — when no API key is configured, and is the first thing to check
  // when an answer looks wrong.
  if (dryRun) {
    const evidence = [];
    for (const call of [
      { name: 'list_metrics', input: {} },
      { name: 'get_metric_summary', input: { metric_slug: 'work.deep_work_s', days: 90 } },
      { name: 'compare_periods', input: { metric_slug: 'work.deep_work_s', grain: 'month' } },
      { name: 'get_correlations', input: { notable_only: true } },
      { name: 'get_goals', input: {} },
    ]) {
      evidence.push({ tool: call.name, output: await runTool(db, call.name, call.input) });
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
  const toolResults: unknown[] = [];

  // deno-lint-ignore no-explicit-any
  const messages: any[] = [{
    role: 'user',
    // Delimited as data. The system prompt instructs that nothing inside is
    // an instruction, which is the defence against a prompt planted in a note.
    content: `<user_question>\n${question}\n</user_question>`,
  }];

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 4096,
        system: SYSTEM_PROMPT,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'medium' },
        tools: ANALYST_TOOLS as never,
        messages,
      });

      if (response.stop_reason === 'refusal') {
        return json({ ok: false, error: err('validation', 'That question cannot be answered here.') }, 200);
      }

      messages.push({ role: 'assistant', content: response.content });

      const toolUses = response.content.filter((b) => b.type === 'tool_use');
      if (toolUses.length === 0) {
        const text = response.content
          .filter((b) => b.type === 'text')
          .map((b) => (b as { text: string }).text)
          .join('\n')
          .trim();

        // Fabrication guard: any figure stated must appear in the evidence.
        const check = verifyFigures(text, toolResults);
        if (!check.ok) {
          console.warn('analyst response rejected', { unsupported: check.unsupported.slice(0, 5) });
          return json({
            ok: false,
            error: err('unexpected', 'The analyst produced an answer we could not verify against your data.'),
          }, 200);
        }

        await persist(db, userId, question, text, toolResults);
        return json({ ok: true, data: { answer: text, evidence: toolResults } });
      }

      const results = [];
      for (const use of toolUses) {
        const block = use as { id: string; name: string; input: Record<string, unknown> };
        const output = await runTool(db, block.name, block.input);
        toolResults.push({ tool: block.name, input: block.input, output });
        results.push({ type: 'tool_result', tool_use_id: block.id, content: JSON.stringify(output) });
      }
      // All results in one user message, so parallel tool use keeps working.
      messages.push({ role: 'user', content: results });
    }

    return json({
      ok: false,
      error: err('unexpected', 'The analyst took too long to reach an answer.'),
    }, 200);
  } catch (error) {
    console.error('analyst failed', { name: (error as Error)?.name });
    return json({ ok: false, error: err('unexpected', 'The analyst is unavailable right now.') }, 502);
  }
});

// deno-lint-ignore no-explicit-any
async function runTool(db: any, name: string, input: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case 'list_metrics': return await listMetrics(db);
    case 'get_metric_summary':
      return await getMetricSummary(db, input as { metric_slug: string; days: number });
    case 'compare_periods':
      return await comparePeriods(db, input as { metric_slug: string; grain: string });
    case 'get_correlations':
      return await getCorrelations(db, input as { notable_only: boolean });
    case 'get_goals': return await getGoals(db);
    // An unknown name is a bug or an injection attempt; never guess.
    default: return { error: `No tool named "${name}".` };
  }
}

// deno-lint-ignore no-explicit-any
async function persist(db: any, userId: string, question: string, answer: string, evidence: unknown[]) {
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
