import type { Series } from '../types';
import { observed } from './series';

export interface Descriptive {
  readonly total: number;
  readonly mean: number | null;
  readonly median: number | null;
  readonly min: number | null;
  readonly max: number | null;
  readonly stdDev: number | null;
  readonly p25: number | null;
  readonly p75: number | null;
  /** Buckets with a real value — the denominator behind `mean`. */
  readonly n: number;
  readonly coverage: number;
}

export function quantile(sorted: readonly number[], q: number): number | null {
  if (sorted.length === 0) return null;
  if (sorted.length === 1) return sorted[0] ?? null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo];
  const b = sorted[hi];
  if (a === undefined || b === undefined) return null;
  return lo === hi ? a : a + (b - a) * (pos - lo);
}

export function describe(series: Series): Descriptive {
  const values = observed(series);
  const n = values.length;

  if (n === 0) {
    return {
      total: 0, mean: null, median: null, min: null, max: null,
      stdDev: null, p25: null, p75: null, n: 0, coverage: series.coverage,
    };
  }

  const total = values.reduce((a, b) => a + b, 0);
  const mean = total / n;
  const sorted = [...values].sort((a, b) => a - b);
  // Sample standard deviation; undefined for a single observation.
  const stdDev =
    n < 2 ? null : Math.sqrt(values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1));

  return {
    total,
    mean,
    median: quantile(sorted, 0.5),
    min: sorted[0] ?? null,
    max: sorted[sorted.length - 1] ?? null,
    stdDev,
    p25: quantile(sorted, 0.25),
    p75: quantile(sorted, 0.75),
    n,
    coverage: series.coverage,
  };
}

/** The headline figure for a period, per the metric's period aggregation. */
export function headline(series: Series): number | null {
  const d = describe(series);
  switch (series.metric.periodAggregation) {
    case 'sum': return d.n === 0 ? null : d.total;
    case 'avg': return d.mean;
    case 'max': return d.max;
    case 'min': return d.min;
    case 'last': {
      const withValue = series.points.filter((p) => p.value !== null);
      return withValue[withValue.length - 1]?.value ?? null;
    }
  }
}
