import { describe, expect, it } from 'vitest';
import { assessConfidence, projectCompound, projectLinear, projectRate } from '../projections/engine';
import { normalise } from '../core/series';
import { rangeOfDays, shiftDays } from '@/lib/date';
import type { DailyRollup, MetricDefinition } from '../types';

const metric: MetricDefinition = {
  slug: 'work.hours_s', domainId: 'work', displayName: 'Hours', valueType: 'duration_s',
  canonicalUnit: 's', dailyAggregation: 'sum', periodAggregation: 'sum',
  direction: 'higher_better', missingPolicy: 'gap', displayPrecision: 1, correlatable: true,
};

const build = (values: readonly number[], from = '2026-01-01') => {
  const dates = rangeOfDays(from, shiftDays(from, values.length - 1));
  const rollups: DailyRollup[] = values.map((v, i) => ({
    metricSlug: metric.slug, date: dates[i] as string, total: v, n: 1,
    mean: v, min: v, max: v, last: v,
  }));
  return normalise(metric, rollups, { from, to: dates[dates.length - 1] as string });
};

const horizonAfter = (series: ReturnType<typeof build>, days: number) => {
  const last = series.points[series.points.length - 1]!.date;
  return rangeOfDays(shiftDays(last, 1), shiftDays(last, days));
};

describe('projectLinear', () => {
  it('extrapolates a clean trend and collapses the band on a perfect fit', () => {
    const s = build(Array.from({ length: 30 }, (_, i) => i));
    const out = projectLinear(s, horizonAfter(s, 10));
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.result.params.slope).toBeCloseTo(1);
    expect(out.result.params.r2).toBeCloseTo(1);
    const first = out.result.points[0]!;
    expect(first.value).toBeCloseTo(30);
    expect(first.upper! - first.lower!).toBeLessThan(1e-6);
    expect(out.result.confidence).toBe('high');
  });

  it('refuses below the minimum observations and says what is needed', () => {
    const out = projectLinear(build([1, 2, 3, 4, 5]), ['2026-02-01']);
    expect(out.ok).toBe(false);
    if (out.ok) return;
    expect(out.reason).toBe('insufficient_data');
    expect(out.needed).toBe('9 more logged days');
  });

  it('widens the interval further from the observed data', () => {
    const noisy = Array.from({ length: 40 }, (_, i) => i + (i % 5) * 3);
    const s = build(noisy);
    const out = projectLinear(s, horizonAfter(s, 60));
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const pts = out.result.points;
    const nearWidth = pts[0]!.upper! - pts[0]!.lower!;
    const farWidth = pts[pts.length - 1]!.upper! - pts[pts.length - 1]!.lower!;
    expect(farWidth).toBeGreaterThan(nearWidth);
  });

  it('caps confidence when projecting far beyond the observed span', () => {
    const s = build(Array.from({ length: 30 }, (_, i) => i));
    const out = projectLinear(s, horizonAfter(s, 400));
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.result.confidence).toBe('low');
    expect(out.result.caveats.join(' ')).toMatch(/further ahead/);
  });

  it('states its basis with the logged-day denominator', () => {
    const values = Array.from({ length: 30 }, (_, i) => (i % 3 === 0 ? 0 : i));
    const s = build(values);
    const out = projectLinear(s, horizonAfter(s, 5));
    if (!out.ok) return;
    expect(out.result.basisLabel).toBe('Based on your last 30 days (30 logged)');
  });

  it('is deterministic — no clock leakage', () => {
    const s = build(Array.from({ length: 30 }, (_, i) => i * 2));
    const h = horizonAfter(s, 5);
    expect(projectLinear(s, h)).toEqual(projectLinear(s, h));
  });
});

describe('projectRate', () => {
  it('projects goal accumulation from a mean daily rate', () => {
    const s = build(Array.from({ length: 30 }, () => 10));
    const out = projectRate(s, horizonAfter(s, 10), 300);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.result.params.ratePerDay).toBeCloseTo(10);
    expect(out.result.points[9]!.value).toBeCloseTo(400);
  });

  it('requires more observations than the linear method', () => {
    const out = projectRate(build(Array.from({ length: 15 }, () => 5)), ['2026-03-01']);
    expect(out.ok).toBe(false);
    if (out.ok) return;
    expect(out.needed).toBe('6 more logged days');
  });

  it('reports low fit quality when the daily rate is erratic', () => {
    const erratic = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 0 : 40));
    const out = projectRate(build(erratic), horizonAfter(build(erratic), 10));
    if (!out.ok) return;
    expect(out.result.params.coefficientOfVariation).toBeGreaterThan(0.5);
    expect(out.result.confidence).toBe('low');
  });
});

describe('assessConfidence', () => {
  const base = { n: 60, minN: 14, coverage: 0.9, fitQuality: 0.8, daysSinceLast: 0, horizonRatio: 0.3 };

  it('rewards a strong fit over a full window', () => {
    expect(assessConfidence(base).confidence).toBe('high');
  });

  it('returns insufficient below the minimum', () => {
    expect(assessConfidence({ ...base, n: 5 }).confidence).toBe('insufficient');
  });

  it('caps on sparse coverage, stale data and long horizons', () => {
    expect(assessConfidence({ ...base, coverage: 0.2 }).confidence).toBe('low');
    expect(assessConfidence({ ...base, daysSinceLast: 30 }).confidence).toBe('low');
    expect(assessConfidence({ ...base, horizonRatio: 3 }).confidence).toBe('low');
    expect(assessConfidence({ ...base, horizonRatio: 1.5 }).confidence).toBe('moderate');
  });

  it('never raises confidence when data quality falls', () => {
    const order = ['insufficient', 'low', 'moderate', 'high'];
    const good = order.indexOf(assessConfidence(base).confidence);
    const worse = order.indexOf(assessConfidence({ ...base, coverage: 0.1, daysSinceLast: 40 }).confidence);
    expect(worse).toBeLessThanOrEqual(good);
  });

  it('explains itself in caveats', () => {
    const { caveats } = assessConfidence({ ...base, coverage: 0.2, daysSinceLast: 30 });
    expect(caveats).toHaveLength(2);
    expect(caveats[0]).toMatch(/20% of days/);
  });
});

describe('projectCompound', () => {
  it('matches closed-form future value for a lump sum', () => {
    const [, expected] = projectCompound({
      principal: 100_000, monthlyContribution: 0, annualRate: 0.12,
      annualInflation: 0, months: 12, startDate: '2026-01-01',
    });
    // 100000 * (1 + 0.01)^12
    expect(expected!.finalNominal).toBeCloseTo(100_000 * 1.01 ** 12, 2);
  });

  it('handles a zero growth rate without dividing by zero', () => {
    const [, expected] = projectCompound({
      principal: 0, monthlyContribution: 500, annualRate: 0,
      annualInflation: 0, months: 24, startDate: '2026-01-01',
    });
    expect(expected!.finalNominal).toBeCloseTo(12_000);
  });

  it('handles negative growth', () => {
    const [, expected] = projectCompound({
      principal: 10_000, monthlyContribution: 0, annualRate: -0.12,
      annualInflation: 0, months: 12, startDate: '2026-01-01',
    });
    expect(expected!.finalNominal).toBeLessThan(10_000);
  });

  it('discounts to real terms', () => {
    const [, expected] = projectCompound({
      principal: 100_000, monthlyContribution: 0, annualRate: 0.05,
      annualInflation: 0.03, months: 120, startDate: '2026-01-01',
    });
    expect(expected!.finalReal).toBeLessThan(expected!.finalNominal);
    expect(expected!.finalReal).toBeCloseTo(expected!.finalNominal / 1.03 ** 10, 2);
  });

  it('orders the three scenarios', () => {
    const [low, mid, high] = projectCompound({
      principal: 50_000, monthlyContribution: 1_000, annualRate: 0.07,
      annualInflation: 0.025, months: 60, startDate: '2026-01-01',
    });
    expect(low!.finalNominal).toBeLessThan(mid!.finalNominal);
    expect(mid!.finalNominal).toBeLessThan(high!.finalNominal);
    expect(low!.label).toBe('conservative');
  });
});
