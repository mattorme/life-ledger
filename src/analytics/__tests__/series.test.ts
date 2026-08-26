import { describe, expect, it } from 'vitest';
import { array, assert, integer, property } from 'fast-check';
import { bucket, normalise, observed } from '../core/series';
import { describe as describeSeries, headline, quantile } from '../core/descriptive';
import { computeStreaks } from '../core/streaks';
import { cumulative, ewma, rollingMean } from '../core/rolling';
import type { DailyRollup, MetricDefinition } from '../types';

const metric = (over: Partial<MetricDefinition> = {}): MetricDefinition => ({
  slug: 'work.hours_s', domainId: 'work', displayName: 'Hours', valueType: 'duration_s',
  canonicalUnit: 's', dailyAggregation: 'sum', periodAggregation: 'sum',
  direction: 'higher_better', missingPolicy: 'zero', displayPrecision: 1,
  correlatable: true, ...over,
});

const rollup = (date: string, total: number): DailyRollup => ({
  metricSlug: 'x', date, total, n: 1, mean: total, min: total, max: total, last: total,
});

const RANGE = { from: '2026-08-01', to: '2026-08-05' };

describe('normalise — missing-data policy', () => {
  it('treats absence as zero when the policy says zero', () => {
    const s = normalise(metric(), [rollup('2026-08-01', 10), rollup('2026-08-03', 20)], RANGE);
    expect(s.points.map((p) => p.value)).toEqual([10, 0, 20, 0, 0]);
    expect(s.coverage).toBeCloseTo(2 / 5);
  });

  it('preserves gaps as null when the policy says gap', () => {
    const s = normalise(metric({ missingPolicy: 'gap' }), [rollup('2026-08-01', 7)], RANGE);
    expect(s.points.map((p) => p.value)).toEqual([7, null, null, null, null]);
  });

  it('carries the last value forward for stock-like metrics', () => {
    const s = normalise(
      metric({ missingPolicy: 'carry_forward', dailyAggregation: 'last' }),
      [rollup('2026-08-02', 82), rollup('2026-08-04', 81)],
      RANGE,
    );
    // Nothing to carry before the first observation.
    expect(s.points.map((p) => p.value)).toEqual([null, 82, 82, 81, 81]);
  });

  it('reports zero coverage for an empty series', () => {
    expect(normalise(metric(), [], RANGE).coverage).toBe(0);
  });
});

describe('bucket — period aggregation', () => {
  const rollups = [
    rollup('2026-08-03', 4), rollup('2026-08-04', 6),
    rollup('2026-08-10', 5), rollup('2026-08-11', 5),
  ];
  const range = { from: '2026-08-03', to: '2026-08-16' };

  it('sums flow metrics across a week', () => {
    const weekly = bucket(normalise(metric(), rollups, range), 'week');
    expect(weekly.points.map((p) => p.value)).toEqual([10, 10]);
  });

  it('averages stock metrics across a week', () => {
    const weightMetric = metric({
      periodAggregation: 'avg', dailyAggregation: 'last', missingPolicy: 'gap',
    });
    const weekly = bucket(normalise(weightMetric, rollups, range), 'week');
    // Averaging body weights, not summing them — the generic-analytics trap.
    expect(weekly.points.map((p) => p.value)).toEqual([5, 5]);
  });

  it('leaves a daily series untouched', () => {
    const daily = normalise(metric(), rollups, range);
    expect(bucket(daily, 'day')).toBe(daily);
  });

  it('preserves the total when bucketing a sum metric', () => {
    assert(
      property(array(integer({ min: 0, max: 500 }), { minLength: 1, maxLength: 28 }),
        (values) => {
          const rs = values.map((v, i) => rollup(`2026-09-${String(i + 1).padStart(2, '0')}`, v));
          const r = { from: '2026-09-01', to: `2026-09-${String(values.length).padStart(2, '0')}` };
          const daily = normalise(metric(), rs, r);
          const monthly = bucket(daily, 'month');
          const total = values.reduce((a, b) => a + b, 0);
          return monthly.points[0]?.value === total;
        }),
    );
  });
});

describe('descriptive', () => {
  it('divides by observed buckets, not elapsed ones', () => {
    const s = normalise(metric({ missingPolicy: 'gap' }),
      [rollup('2026-08-01', 10), rollup('2026-08-05', 20)], RANGE);
    const d = describeSeries(s);
    expect(d.n).toBe(2);
    expect(d.mean).toBe(15);
    expect(d.total).toBe(30);
  });

  it('returns nulls rather than NaN for an empty series', () => {
    const d = describeSeries(normalise(metric({ missingPolicy: 'gap' }), [], RANGE));
    expect(d).toMatchObject({ n: 0, mean: null, median: null, stdDev: null, total: 0 });
  });

  it('leaves standard deviation undefined for a single observation', () => {
    const s = normalise(metric({ missingPolicy: 'gap' }), [rollup('2026-08-01', 5)], RANGE);
    expect(describeSeries(s).stdDev).toBeNull();
  });

  it('computes quantiles by interpolation', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([1, 2, 3, 4, 5], 0.25)).toBe(2);
    expect(quantile([], 0.5)).toBeNull();
    expect(quantile([7], 0.9)).toBe(7);
  });

  it('picks the headline per period aggregation', () => {
    const rs = [rollup('2026-08-01', 10), rollup('2026-08-02', 20)];
    expect(headline(normalise(metric(), rs, RANGE))).toBe(30);
    expect(headline(normalise(metric({ periodAggregation: 'avg', missingPolicy: 'gap' }), rs, RANGE))).toBe(15);
    expect(headline(normalise(metric({ periodAggregation: 'max', missingPolicy: 'gap' }), rs, RANGE))).toBe(20);
    expect(headline(normalise(metric({ periodAggregation: 'last', missingPolicy: 'gap' }), rs, RANGE))).toBe(20);
  });
});

describe('rolling', () => {
  const s = normalise(metric(),
    [rollup('2026-08-01', 2), rollup('2026-08-02', 4), rollup('2026-08-03', 6),
     rollup('2026-08-04', 8), rollup('2026-08-05', 10)], RANGE);

  it('computes a trailing mean', () => {
    expect(rollingMean(s, 3).points.map((p) => p.value)).toEqual([2, 3, 4, 6, 8]);
  });

  it('accumulates a running total', () => {
    expect(cumulative(s).points.map((p) => p.value)).toEqual([2, 6, 12, 20, 30]);
  });

  it('weights recent observations more heavily than a flat mean', () => {
    const last = ewma(s, 2).points[4]?.value;
    expect(last).not.toBeNull();
    expect(last as number).toBeGreaterThan(6); // flat mean is 6
    expect(last as number).toBeLessThan(10);
  });

  it('leaves a fully empty window null', () => {
    const gapped = normalise(metric({ missingPolicy: 'gap' }), [], RANGE);
    expect(rollingMean(gapped, 3).points.every((p) => p.value === null)).toBe(true);
    expect(observed(gapped)).toHaveLength(0);
  });
});

describe('streaks', () => {
  const build = (values: readonly number[]) =>
    normalise(metric(), values.map((v, i) =>
      rollup(`2026-08-${String(i + 1).padStart(2, '0')}`, v)),
      { from: '2026-08-01', to: `2026-08-${String(values.length).padStart(2, '0')}` });

  const rule = { threshold: 1, comparison: 'gte' as const };

  it('tracks current and longest runs', () => {
    const s = computeStreaks(build([1, 1, 0, 1, 1, 1]), rule);
    expect(s.current).toBe(3);
    expect(s.longest).toBe(3);
    expect(s.currentStart).toBe('2026-08-04');
  });

  it('reports zero when the most recent day breaks the run', () => {
    const s = computeStreaks(build([1, 1, 1, 0]), rule);
    expect(s.current).toBe(0);
    expect(s.longest).toBe(3);
    expect(s.currentStart).toBeNull();
  });

  it('does not let a declared rest day break a streak', () => {
    const s = computeStreaks(build([1, 1, 0, 1]), { ...rule, neutralDays: ['2026-08-03'] });
    expect(s.current).toBe(3);
  });

  it('supports lower-is-better rules', () => {
    const s = computeStreaks(build([0, 0, 5, 0]), { threshold: 1, comparison: 'lte' });
    expect(s.longest).toBe(2);
    expect(s.current).toBe(1);
  });
});
