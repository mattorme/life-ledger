import { bucketStart, rangeOfDays, type DateRange, type Grain } from '@/lib/date';
import type { Aggregation, DailyRollup, MetricDefinition, Point, Series } from '../types';

const pickDaily = (r: DailyRollup, agg: Aggregation): number => {
  switch (agg) {
    case 'sum': return r.total;
    case 'avg': return r.mean;
    case 'last': return r.last;
    case 'max': return r.max;
    case 'min': return r.min;
  }
};

/**
 * Turns sparse rollup rows into a dense, gap-aware daily series over `range`.
 * Applies the metric's missing-data policy exactly once, here — every
 * downstream consumer then reads the same interpretation of absence.
 */
export function normalise(
  metric: MetricDefinition,
  rollups: readonly DailyRollup[],
  range: DateRange,
): Series {
  const byDate = new Map(rollups.map((r) => [r.date, r]));
  const days = rangeOfDays(range.from, range.to);

  let carried: number | null = null;
  let logged = 0;

  const points: Point[] = days.map((date) => {
    const row = byDate.get(date);
    if (row) {
      logged += 1;
      carried = pickDaily(row, metric.dailyAggregation);
      return { date, value: carried, n: row.n };
    }
    switch (metric.missingPolicy) {
      case 'zero': return { date, value: 0, n: 0 };
      case 'carry_forward': return { date, value: carried, n: 0 };
      case 'gap': return { date, value: null, n: 0 };
    }
  });

  return {
    metric,
    grain: 'day',
    points,
    coverage: days.length === 0 ? 0 : logged / days.length,
  };
}

const aggregate = (values: readonly number[], agg: Aggregation): number | null => {
  if (values.length === 0) return null;
  switch (agg) {
    case 'sum': return values.reduce((a, b) => a + b, 0);
    case 'avg': return values.reduce((a, b) => a + b, 0) / values.length;
    case 'last': return values[values.length - 1] ?? null;
    case 'max': return Math.max(...values);
    case 'min': return Math.min(...values);
  }
};

/**
 * Collapses a daily series into coarser buckets using the metric's
 * `periodAggregation` — which is why a month of body weights averages and a
 * month of work hours sums.
 */
export function bucket(series: Series, grain: Grain): Series {
  if (grain === 'day') return series;

  const groups = new Map<string, { values: number[]; n: number; observed: number }>();

  for (const p of series.points) {
    const key = bucketStart(p.date, grain);
    const g = groups.get(key) ?? { values: [], n: 0, observed: 0 };
    if (p.value !== null) {
      g.values.push(p.value);
      if (p.n > 0) g.observed += 1;
    }
    g.n += p.n;
    groups.set(key, g);
  }

  const points: Point[] = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, g]) => ({
      date,
      value: aggregate(g.values, series.metric.periodAggregation),
      n: g.n,
    }));

  const withData = points.filter((p) => p.value !== null).length;

  return {
    metric: series.metric,
    grain,
    points,
    coverage: points.length === 0 ? 0 : withData / points.length,
  };
}

/** Values only, gaps dropped. The input to every statistic. */
export const observed = (series: Series): readonly number[] =>
  series.points.flatMap((p) => (p.value === null ? [] : [p.value]));
