import { useMemo } from 'react';
import {
  lastNDays, periodRange, priorPartialRange, shiftDays, todayLocal,
  type DateRange, type LocalDate,
} from '@/lib/date';
import { bucket } from '@/analytics/core/series';
import { describe, headline } from '@/analytics/core/descriptive';
import { rollingMean } from '@/analytics/core/rolling';
import { computeStreaks } from '@/analytics/core/streaks';
import { compare, type Comparison } from '@/analytics/core/compare';
import { projectLinear, type ProjectionOutcome } from '@/analytics/projections/engine';
import { getMetric } from '@/analytics/registry';
import { useMetricData, type SeriesFor } from '@/features/metrics/MetricDataProvider';
import type { Series } from '@/analytics/types';

export interface HeadlineMetric {
  readonly slug: string;
  readonly title: string;
  readonly value: number | null;
  readonly comparison: Comparison;
  readonly spark: Series;
  readonly domainId: string;
}

export interface Dashboard {
  readonly today: LocalDate;
  readonly monthRange: DateRange;
  readonly headlines: readonly HeadlineMetric[];
  readonly deepWorkTrend: Series;
  readonly deepWorkProjection: ProjectionOutcome;
  readonly weeklyWork: Series;
  readonly sleepSeries: Series;
  readonly workoutHeatmap: Series;
  readonly streak: { current: number; longest: number };
  readonly netWorth: { current: number | null; series: Series };
  readonly coverage: number;
}

const HEADLINES: readonly { slug: string; title: string }[] = [
  { slug: 'work.hours_s', title: 'Hours worked' },
  { slug: 'work.deep_work_s', title: 'Deep work' },
  { slug: 'fitness.training_volume_g', title: 'Training volume' },
  { slug: 'sleep.duration_s', title: 'Sleep / night' },
  { slug: 'nutrition.protein_g', title: 'Protein / day' },
  { slug: 'work.income_accrued_minor', title: 'Income accrued' },
];

/**
 * Every number here is computed by src/analytics from the underlying daily
 * rows — nothing is precomputed or hardcoded. Swapping the seed source for
 * Supabase changes this file's imports and nothing else.
 */
export function useDashboard(today: LocalDate = todayLocal()): Dashboard {
  const { seriesFor } = useMetricData();

  return useMemo(() => {
    const monthRange = periodRange(today, 'month');
    const priorRange = priorPartialRange(monthRange, 'month');
    const window90 = lastNDays(90, today);
    const window180 = lastNDays(180, today);

    const headlines: HeadlineMetric[] = HEADLINES.map(({ slug, title }) => {
      const current = seriesFor(slug, monthRange);
      const previous = seriesFor(slug, priorRange);
      return {
        slug,
        title,
        domainId: getMetric(slug).domainId,
        value: headline(current),
        comparison: compare(current, previous, 'previous'),
        spark: seriesFor(slug, lastNDays(30, today)),
      };
    });

    // Deep work: 7-day rolling line plus a linear projection 30 days out.
    const deepWorkRaw = seriesFor('work.deep_work_s', window90);
    const deepWorkTrend = rollingMean(deepWorkRaw, 7);
    const horizon = Array.from({ length: 30 }, (_, i) => shiftDays(today, i + 1));
    const deepWorkProjection = projectLinear(deepWorkTrend, horizon);

    const weeklyWork = bucket(seriesFor('work.hours_s', lastNDays(84, today)), 'week');
    const sleepSeries = seriesFor('sleep.duration_s', window90);
    const workoutHeatmap = seriesFor('fitness.workouts', window180);

    const streak = computeStreaks(
      seriesFor('work.deep_work_s', lastNDays(365, today)),
      { threshold: 3600, comparison: 'gte' },
    );

    // Correlations over 180 days, with FDR control across the whole family
    // tested — see docs/04-analytics-engine.md §6.

    const netWorthSeries = seriesFor('finance.net_worth_minor', lastNDays(365, today));

    return {
      today,
      monthRange,
      headlines,
      deepWorkTrend,
      deepWorkProjection,
      weeklyWork,
      sleepSeries,
      workoutHeatmap,
      streak: { current: streak.current, longest: streak.longest },
      netWorth: { current: headline(netWorthSeries), series: netWorthSeries },
      coverage: describe(seriesFor('work.hours_s', window90)).coverage,
    };
  }, [today, seriesFor]);
}

/** Re-exported so callers do not have to reach into the provider directly. */
export type { SeriesFor };
