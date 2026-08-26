import { verifyFigures } from './verify';

/**
 * The analyst's control loop, extracted from the Edge Function so it can be
 * tested without a network call or an API key. The function supplies the
 * model and the tools; this owns the rules — round limits, refusal handling,
 * evidence collection, and the fabrication guard.
 */

export interface ToolUse {
  readonly id: string;
  readonly name: string;
  readonly input: Record<string, unknown>;
}

export interface ModelReply {
  readonly text: string;
  readonly toolUses: readonly ToolUse[];
  readonly refused: boolean;
}

export interface EvidenceEntry {
  readonly tool: string;
  readonly input: Record<string, unknown>;
  readonly output: unknown;
}

export type ModelFn = (evidence: readonly EvidenceEntry[]) => Promise<ModelReply>;
export type ToolFn = (name: string, input: Record<string, unknown>) => Promise<unknown>;

export type AnalystOutcome =
  | { readonly ok: true; readonly answer: string; readonly evidence: readonly EvidenceEntry[] }
  | {
      readonly ok: false;
      readonly reason: 'refused' | 'unverified' | 'exhausted' | 'empty';
      readonly message: string;
      readonly unsupported?: readonly number[];
    };

export interface LoopOptions {
  readonly maxRounds?: number;
}

export async function runAnalystLoop(
  callModel: ModelFn,
  runTool: ToolFn,
  options: LoopOptions = {},
): Promise<AnalystOutcome> {
  const maxRounds = options.maxRounds ?? 8;
  const evidence: EvidenceEntry[] = [];

  for (let round = 0; round < maxRounds; round++) {
    const reply = await callModel(evidence);

    if (reply.refused) {
      return {
        ok: false,
        reason: 'refused',
        message: 'That question cannot be answered here.',
      };
    }

    if (reply.toolUses.length > 0) {
      for (const use of reply.toolUses) {
        evidence.push({
          tool: use.name,
          input: use.input,
          output: await runTool(use.name, use.input),
        });
      }
      continue;
    }

    const answer = reply.text.trim();
    if (answer.length === 0) {
      return { ok: false, reason: 'empty', message: 'The analyst returned nothing.' };
    }

    // The guard that makes fabrication structurally visible: every figure in
    // the answer must trace back to a tool result.
    const check = verifyFigures(answer, evidence);
    if (!check.ok) {
      return {
        ok: false,
        reason: 'unverified',
        message: 'The analyst produced an answer we could not verify against your data.',
        unsupported: check.unsupported,
      };
    }

    return { ok: true, answer, evidence };
  }

  return {
    ok: false,
    reason: 'exhausted',
    message: 'The analyst took too long to reach an answer.',
  };
}
