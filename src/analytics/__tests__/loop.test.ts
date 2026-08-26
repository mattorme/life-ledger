import { describe, expect, it, vi } from 'vitest';
import { runAnalystLoop, type ModelReply, type ToolFn } from '../ai/loop';

const say = (text: string): ModelReply => ({ text, toolUses: [], refused: false });

const call = (name: string, input: Record<string, unknown> = {}): ModelReply => ({
  text: '',
  toolUses: [{ id: `t-${name}`, name, input }],
  refused: false,
});

const tools: ToolFn = async (name) => {
  if (name === 'get_metric_summary') return { total: 186_120, logged_days: 61, coverage: 0.67 };
  if (name === 'list_metrics') return { metrics: [{ metric_slug: 'work.deep_work_s' }] };
  return { error: `No tool named "${name}".` };
};

describe('analyst loop', () => {
  it('runs tools, then returns a verified answer with its evidence', async () => {
    const replies = [call('get_metric_summary', { days: 90 }), say('You logged 186,120 seconds.')];
    let i = 0;

    const result = await runAnalystLoop(async () => replies[i++] as ModelReply, tools);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.answer).toContain('186,120');
    expect(result.evidence).toHaveLength(1);
    expect(result.evidence[0]?.tool).toBe('get_metric_summary');
  });

  it('passes accumulated evidence back to the model each round', async () => {
    const seen: number[] = [];
    const replies = [call('list_metrics'), call('get_metric_summary'), say('Coverage was 67%.')];
    let i = 0;

    await runAnalystLoop(async (evidence) => {
      seen.push(evidence.length);
      return replies[i++] as ModelReply;
    }, tools);

    expect(seen).toEqual([0, 1, 2]);
  });

  it('rejects an answer containing a figure nobody computed', async () => {
    const replies = [call('get_metric_summary'), say('Your average was 4,912 seconds a day.')];
    let i = 0;

    const result = await runAnalystLoop(async () => replies[i++] as ModelReply, tools);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('unverified');
    expect(result.unsupported).toContain(4912);
  });

  it('surfaces a refusal without calling any tool', async () => {
    const runTool = vi.fn(tools);
    const result = await runAnalystLoop(
      async () => ({ text: '', toolUses: [], refused: true }),
      runTool,
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('refused');
    expect(runTool).not.toHaveBeenCalled();
  });

  it('stops after the round limit rather than looping forever', async () => {
    const result = await runAnalystLoop(async () => call('list_metrics'), tools, { maxRounds: 3 });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('exhausted');
  });

  it('returns an unknown-tool error as evidence rather than throwing', async () => {
    const replies = [call('drop_all_tables'), say('That tool does not exist.')];
    let i = 0;

    const result = await runAnalystLoop(async () => replies[i++] as ModelReply, tools);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.evidence[0]?.output).toMatchObject({ error: expect.stringContaining('No tool') });
  });

  it('executes every tool in a parallel round', async () => {
    const replies: ModelReply[] = [
      {
        text: '',
        refused: false,
        toolUses: [
          { id: 'a', name: 'list_metrics', input: {} },
          { id: 'b', name: 'get_metric_summary', input: {} },
        ],
      },
      say('Both were read.'),
    ];
    let i = 0;

    const result = await runAnalystLoop(async () => replies[i++] as ModelReply, tools);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.evidence.map((e) => e.tool)).toEqual(['list_metrics', 'get_metric_summary']);
  });

  it('refuses an empty answer', async () => {
    const result = await runAnalystLoop(async () => say('   '), tools);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('empty');
  });

  it('accepts an answer with no figures at all', async () => {
    const replies = [call('list_metrics'), say('There is not enough data to answer that yet.')];
    let i = 0;
    const result = await runAnalystLoop(async () => replies[i++] as ModelReply, tools);
    expect(result.ok).toBe(true);
  });
});
