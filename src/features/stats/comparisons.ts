import {
  bucketStart, daysBetween, rangeOfDays, shiftDays, type Grain, type LocalDate,
} from '@/lib/date';
import { headline } from '@/analytics/core/descriptive';
import type { SeriesFor } from '@/features/metrics/MetricDataProvider';
import type { MetricDefinition } from '@/analytics/types';

export interface HistoricalBaselines {
  readonly average: number | null;
  readonly best: number | null;
  /** Complete comparable periods found. */
  readonly count: number;
  readonly elapsedDays: number;
}

/**
 * Baselines measured over the SAME elapsed span as the current period.
 *
 * A quarter that is 40 days old must be compared against the first 40 days of
 * each previous quarter — not against complete ones, which would make every
 * in-progress period look like a collapse. This is the like-for-like rule from
 * docs/04-analytics-engine.md §4 applied to the average and best bases, not
 * just to the previous-period one.
 */
export interface BaselineOptions {
  readonly metric: MetricDefinition;
  readonly seriesFor: SeriesFor;
  readonly grain: Grain;
  readonly currentStart: LocalDate;
  readonly today: LocalDate;
  readonly lookbackDays?: number;
}

export function historicalBaselines({
  metric, seriesFor, grain, currentStart, today, lookbackDays = 540,
}: BaselineOptions): HistoricalBaselines {
  const elapsedDays = daysBetween(currentStart, today);

  // Walk back period by period, collecting each one's equivalent opening window.
  const values: number[] = [];
  let cursor = bucketStart(shiftDays(currentStart, -1), grain);
  const earliest = shiftDays(today, -lookbackDays);

  while (cursor >= earliest) {
    const windowEnd = shiftDays(cursor, elapsedDays);
    const series = seriesFor(metric.slug, { from: cursor, to: windowEnd });
    const value = headline(series);
    // Require the window to have real data before it counts as comparable.
    if (value !== null && series.coverage > 0) values.push(value);
    cursor = bucketStart(shiftDays(cursor, -1), grain);
  }

  if (values.length < 3) {
    return { average: null, best: null, count: values.length, elapsedDays };
  }

  return {
    average: values.reduce((a, b) => a + b, 0) / values.length,
    best: metric.direction === 'lower_better' ? Math.min(...values) : Math.max(...values),
    count: values.length,
    elapsedDays,
  };
}

export const elapsedLabel = (currentStart: LocalDate, today: LocalDate): string => {
  const days = rangeOfDays(currentStart, today).length;
  return `first ${days} day${days === 1 ? '' : 's'}`;
};
