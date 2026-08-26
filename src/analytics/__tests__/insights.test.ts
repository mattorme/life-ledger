import { describe as suite, expect, it } from 'vitest';
import { evaluateRules, rankInsights } from '../insights/rules';
import { normalise } from '../core/series';
import { rangeOfDays, shiftDays } from '@/lib/date';
import type { DailyRollup, MetricDefinition } from '../types';

const metric = (over: Partial<MetricDefinition> = {}): MetricDefinition => ({
  slug: 'work.deep_work_s', domainId: 'work', displayName: 'Deep work',
  valueType: 'duration_s', canonicalUnit: 's', dailyAggregation: 'sum',
  periodAggregation: 'sum', direction: 'higher_better', missingPolicy: 'gap',
  displayPrecision: 1, correlatable: true, ...over,
});

const build = (values: readonly (number | null)[], from = '2026-01-01', over = {}) => {
  const dates = rangeOfDays(from, shiftDays(from, values.length - 1));
  const rollups: DailyRollup[] = values.flatMap((v, i) =>
    v === null ? [] : [{
      metricSlug: 'work.deep_work_s', date: dates[i] as string, total: v,
      n: 1, mean: v, min: v, max: v, last: v,
    }],
  );
  return normalise(metric(over), rollups, { from, to: dates[dates.length - 1] as string });
};

const flat = (days: number, value: number, from = '2026-01-01') =>
  build(Array.from({ length: days }, () => value), from);

suite('coverage rule', () => {
  it('fires when a metric is barely logged', () => {
    // 6 of 30 days = 20% coverage.
    const sparse = build(Array.from({ length: 30 }, (_, i) => (i % 5 === 0 ? 3600 : null)));
    const insights = evaluateRules({
      current: sparse, previous: sparse, longWindow: sparse,
    });
    const coverage = insights.find((i) => i.provenance === 'derived' && i.id.startsWith('coverage'));
    expect(coverage).toBeDefined();
    expect(coverage?.supporting.loggedDays).toBe(6);
  });

  it('outranks behaviour findings, because thin data invalidates them', () => {
    const sparse = build(Array.from({ length: 30 }, (_, i) => (i % 5 === 0 ? 3600 : null)));
    const ranked = rankInsights(
      evaluateRules({ current: sparse, previous: sparse, longWindow: sparse }),
    );
    expect(ranked[0]?.id).toMatch(/^coverage/);
  });

  it('stays quiet on well-logged data', () => {
    const dense = flat(30, 3600);
    const ids = evaluateRules({ current: dense, previous: dense, longWindow: dense })
      .map((i) => i.id);
    expect(ids.some((id) => id.startsWith('coverage'))).toBe(false);
  });
});

suite('period change rule', () => {
  it('stays silent on ordinary variation', () => {
    const history = build(Array.from({ length: 120 }, (_, i) => 3600 + (i % 7) * 60));
    const current = flat(30, 3700, '2026-05-01');
    const ids = evaluateRules({ current, previous: current, longWindow: history }).map((i) => i.id);
    expect(ids.some((id) => id.startsWith('change'))).toBe(false);
  });

  it('will not fire on thinly-logged periods', () => {
    const history = build(Array.from({ length: 120 }, (_, i) => 3600 + (i % 7) * 60));
    // 20% coverage: a departure here is a logging artefact, not behaviour.
    const sparse = build(
      Array.from({ length: 30 }, (_, i) => (i % 5 === 0 ? 30_000 : null)), '2026-05-01',
    );
    const ids = evaluateRules({ current: sparse, previous: sparse, longWindow: history })
      .map((i) => i.id);
    expect(ids.some((id) => id.startsWith('change'))).toBe(false);
  });
});

suite('trend rule', () => {
  it('fires on a clean directional trend and states the slope', () => {
    const rising = build(Array.from({ length: 120 }, (_, i) => 1800 + i * 30));
    const trend = evaluateRules({ current: rising, previous: rising, longWindow: rising })
      .find((i) => i.provenance === 'trend');
    expect(trend).toBeDefined();
    expect(trend?.title).toContain('rising');
    expect(Number(trend?.supporting.slopePerWeek)).toBeGreaterThan(0);
  });

  it('stays silent on noise — the honest reading of short noisy data', () => {
    let seed = 7;
    const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const noisy = build(Array.from({ length: 120 }, () => 1800 + random() * 3600));
    const ids = evaluateRules({ current: noisy, previous: noisy, longWindow: noisy })
      .map((i) => i.provenance);
    expect(ids).not.toContain('trend');
  });

  it('needs at least 8 weekly buckets', () => {
    const short = build(Array.from({ length: 21 }, (_, i) => 1800 + i * 60));
    const ids = evaluateRules({ current: short, previous: short, longWindow: short })
      .map((i) => i.provenance);
    expect(ids).not.toContain('trend');
  });
});

suite('streak rule', () => {
  it('reports a run and names the record', () => {
    const consistent = flat(40, 3600);
    const streak = evaluateRules({
      current: consistent, previous: consistent, longWindow: consistent,
    }).find((i) => i.id.startsWith('streak'));
    expect(streak).toBeDefined();
    expect(streak?.supporting.current).toBe(40);
    expect(streak?.body).toContain('longest run so far');
  });

  it('ignores runs shorter than a week', () => {
    const brief = build([...Array.from({ length: 3 }, () => 3600), 0, 0, 0, 0, 0, 0, 0]);
    const ids = evaluateRules({ current: brief, previous: brief, longWindow: brief })
      .map((i) => i.id);
    expect(ids.some((id) => id.startsWith('streak'))).toBe(false);
  });
});

suite('supporting evidence', () => {
  it('attaches numbers to every insight, so any claim can be expanded', () => {
    const rising = build(Array.from({ length: 120 }, (_, i) => 1800 + i * 30));
    const insights = evaluateRules({ current: rising, previous: rising, longWindow: rising });
    expect(insights.length).toBeGreaterThan(0);
    for (const insight of insights) {
      expect(Object.keys(insight.supporting).length).toBeGreaterThan(0);
    }
  });
});

suite('stock metrics', () => {
  // Net worth and body weight carry their last value forward: a weekly
  // snapshot is complete data, and a carried value trivially satisfies a
  // streak. Rules that assume daily logging must not fire on them.
  const stock = (values: readonly (number | null)[]) =>
    build(values, '2026-01-01', {
      slug: 'finance.net_worth_minor', displayName: 'Net worth',
      missingPolicy: 'carry_forward', dailyAggregation: 'last', periodAggregation: 'last',
    });

  const weekly = Array.from({ length: 180 }, (_, i) => (i % 7 === 0 ? 100_000 + i * 500 : null));

  it('does not call weekly balance snapshots "barely logged"', () => {
    const series = stock(weekly);
    const ids = evaluateRules({ current: series, previous: series, longWindow: series })
      .map((i) => i.id);
    expect(ids.some((id) => id.startsWith('coverage'))).toBe(false);
  });

  it('does not award a streak for a value that carries forward', () => {
    const series = stock(weekly);
    const ids = evaluateRules({ current: series, previous: series, longWindow: series })
      .map((i) => i.id);
    expect(ids.some((id) => id.startsWith('streak'))).toBe(false);
  });

  it('still reports a real trend in a stock metric', () => {
    const series = stock(weekly);
    const ids = evaluateRules({ current: series, previous: series, longWindow: series })
      .map((i) => i.provenance);
    expect(ids).toContain('trend');
  });
});
