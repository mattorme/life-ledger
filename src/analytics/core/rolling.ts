import type { Point, Series } from '../types';

/**
 * Trailing moving average. Gaps are skipped rather than treated as zero, and a
 * window with no observations stays null instead of inventing a value.
 */
export function rollingMean(series: Series, window: number): Series {
  const points: Point[] = series.points.map((p, i) => {
    const slice = series.points.slice(Math.max(0, i - window + 1), i + 1);
    const values = slice.flatMap((s) => (s.value === null ? [] : [s.value]));
    return {
      date: p.date,
      value: values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length,
      n: values.length,
    };
  });
  return { ...series, points };
}

/** Exponentially weighted mean; `alpha` from a half-life in buckets. */
export function ewma(series: Series, halfLife: number): Series {
  const alpha = 1 - Math.exp(-Math.LN2 / halfLife);
  let acc: number | null = null;

  const points: Point[] = series.points.map((p) => {
    if (p.value !== null) acc = acc === null ? p.value : alpha * p.value + (1 - alpha) * acc;
    return { date: p.date, value: acc, n: p.n };
  });

  return { ...series, points };
}

/** Running total, carrying gaps forward rather than resetting. */
export function cumulative(series: Series): Series {
  let acc = 0;
  let started = false;

  const points: Point[] = series.points.map((p) => {
    if (p.value !== null) { acc += p.value; started = true; }
    return { date: p.date, value: started ? acc : null, n: p.n };
  });

  return { ...series, points };
}
