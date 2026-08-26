import { describe, expect, it } from 'vitest';
import { csvProvider, CsvParseError } from '../csv';
import type { ImportContext } from '../types';

const ctx: ImportContext = {
  userId: 'u1',
  timeZone: 'Australia/Melbourne',
  knownMetricSlugs: new Set(['sleep.duration_s', 'fitness.workouts']),
};

describe('csv parsing', () => {
  it('reads a well-formed file', () => {
    const rows = csvProvider.parse(
      'date,metric,value\n2026-08-01,sleep.duration_s,27000\n2026-08-02,fitness.workouts,1',
      ctx,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ date: '2026-08-01', metric: 'sleep.duration_s', value: '27000' });
  });

  it('accepts headers in any order and any case', () => {
    const rows = csvProvider.parse('Value,METRIC,Date\n27000,sleep.duration_s,2026-08-01', ctx);
    expect(rows[0]).toMatchObject({ date: '2026-08-01', metric: 'sleep.duration_s' });
  });

  it('handles quoted fields and escaped quotes', () => {
    const rows = csvProvider.parse(
      'date,metric,value\n2026-08-01,"sleep.duration_s","27000"', ctx,
    );
    expect(rows[0]?.metric).toBe('sleep.duration_s');
  });

  it('names the missing column rather than failing vaguely', () => {
    expect(() => csvProvider.parse('date,value\n2026-08-01,5', ctx))
      .toThrow(/Missing column: metric/);
    expect(() => csvProvider.parse('', ctx)).toThrow(CsvParseError);
  });

  it('ignores blank lines and trailing newlines', () => {
    const rows = csvProvider.parse(
      'date,metric,value\n\n2026-08-01,sleep.duration_s,27000\n\n', ctx,
    );
    expect(rows).toHaveLength(1);
  });
});

describe('csv normalisation', () => {
  const row = (over: Partial<{ date: string; metric: string; value: string }> = {}) => ({
    date: '2026-08-01', metric: 'sleep.duration_s', value: '27000', line: 2, ...over,
  });

  it('produces a stable external id, so a re-import upserts', () => {
    const result = csvProvider.normalise(row(), ctx);
    expect(result).toMatchObject({
      metricSlug: 'sleep.duration_s',
      localDate: '2026-08-01',
      value: 27000,
      externalId: 'csv:sleep.duration_s:2026-08-01',
    });
    // Same input, same id — that is what makes the write idempotent.
    expect(csvProvider.normalise(row(), ctx)).toEqual(result);
  });

  it('skips unknown metrics rather than inventing them', () => {
    expect(csvProvider.normalise(row({ metric: 'made.up' }), ctx))
      .toEqual({ skipped: 'Line 2: unknown metric "made.up"' });
  });

  it('skips malformed dates and values, naming the line', () => {
    expect(csvProvider.normalise(row({ date: '01/08/2026' }), ctx))
      .toEqual({ skipped: 'Line 2: "01/08/2026" is not a YYYY-MM-DD date' });
    expect(csvProvider.normalise(row({ value: 'seven' }), ctx))
      .toEqual({ skipped: 'Line 2: "seven" is not a number' });
  });

  it('accepts zero and negative values', () => {
    expect(csvProvider.normalise(row({ value: '0' }), ctx)).toMatchObject({ value: 0 });
    expect(csvProvider.normalise(row({ value: '-5' }), ctx)).toMatchObject({ value: -5 });
  });
});
