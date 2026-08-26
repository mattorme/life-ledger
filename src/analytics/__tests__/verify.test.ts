import { describe, expect, it } from 'vitest';
import { collectNumbers, extractFigures, verifyFigures } from '../ai/verify';

const evidence = [
  { tool: 'get_metric_summary', output: { total: 186_120, mean: 6204, logged_days: 30, coverage: 0.833 } },
  { tool: 'get_correlations', output: { results: [{ pearson_r: 0.71, paired_days: 110 }] } },
];

describe('extractFigures', () => {
  it('ignores small integers and years, which appear constantly in prose', () => {
    expect(extractFigures('over the last 7 days in 2026 across 3 goals')).toEqual([]);
  });

  it('reads numbers with thousands separators as one figure', () => {
    expect(extractFigures('you logged 186,120 seconds')).toEqual([186120]);
  });

  it('picks up decimals and negatives', () => {
    expect(extractFigures('r = 0.71 and a change of -12.5%')).toEqual([0.71, -12.5]);
  });
});

describe('collectNumbers', () => {
  it('finds numbers however deeply nested', () => {
    const found = collectNumbers(evidence);
    expect(found.has(186_120)).toBe(true);
    expect(found.has(0.71)).toBe(true);
    expect(found.has(110)).toBe(true);
  });

  it('reads numbers out of strings, so date windows count as evidence', () => {
    expect(collectNumbers({ window: '2026-02-27 to 2026-08-26' }).has(2026)).toBe(true);
  });
});

describe('verifyFigures', () => {
  it('accepts figures taken straight from the evidence', () => {
    expect(verifyFigures('You logged 186,120 seconds across 110 paired days.', evidence).ok).toBe(true);
  });

  it('accepts a seconds-to-hours conversion', () => {
    // 186120 / 3600 = 51.7
    expect(verifyFigures('That is about 51.7 hours.', evidence).ok).toBe(true);
  });

  it('accepts a ratio rendered as a percentage', () => {
    // coverage 0.833 -> 83.3%
    expect(verifyFigures('Coverage was 83.3%.', evidence).ok).toBe(true);
  });

  it('accepts sensible rounding', () => {
    expect(verifyFigures('Roughly 52 hours, r of 0.7.', evidence).ok).toBe(true);
  });

  it('rejects a figure nobody computed — the failure that matters', () => {
    const result = verifyFigures('Your average was 4,912 seconds per day.', evidence);
    expect(result.ok).toBe(false);
    expect(result.unsupported).toContain(4912);
  });

  it('rejects an invented correlation strength', () => {
    expect(verifyFigures('Sleep and focus correlate at 0.94.', evidence).ok).toBe(false);
  });

  it('passes text with no figures at all', () => {
    const result = verifyFigures('There is not enough data to say anything yet.', evidence);
    expect(result).toMatchObject({ ok: true, checked: 0 });
  });

  it('rejects everything when there is no evidence', () => {
    expect(verifyFigures('Your total was 4,000.', []).ok).toBe(false);
  });
});
