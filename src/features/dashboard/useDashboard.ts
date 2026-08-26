import { useMemo } from 'react';
import {
  lastNDays, periodRange, priorPartialRange, shiftDays, todayLocal,
  type DateRange, type LocalDate,
} from '@/lib/date';
import { bucket, normalise } from '@/analytics/core/series';
import { describe, headline } from '@/analytics/core/descriptive';
import { rollingMean } from '@/analytics/core/rolling';
import { computeStreaks } from '@/analytics/core/streaks';
import { compare, type Comparison } from '@/analytics/core/compare';
import { correlate, adjustFDR, isNotable, strengthOf } from '@/analytics/stats/correlation';
import { projectLinear, type ProjectionOutcome } from '@/analytics/projections/engine';
import { getMetric } from '@/analytics/registry';
import { seed } from '@/data/seed';
import type { DailyRollup, Series } from '@/analytics/types';

const rowsFor = (slug: string, range: DateRange): readonly DailyRollup[] =>
  (seed().rollups[slug] ?? []).filter((r) => r.date >= range.from && r.date <= range.to);

export const seriesFor = (slug: string, range: DateRange): Series =>
  normalise(getMetric(slug), rowsFor(slug, range), range);

export interface HeadlineMetric {
  readonly slug: string;
  readonly title: string;
  readonly value: number | null;
  readonly comparison: Comparison;
  readonly spark: Series;
  readonly domainId: string;
}

export interface CorrelationCard {
  readonly aSlug: string;
  readonly bSlug: string;
  readonly aName: string;
  readonly bName: string;
  readonly n: number;
  readonly r: number;
  readonly strength: string;
  readonly lagDays: number;
  readonly notable: boolean;
}

const PAIRS: readonly (readonly [string, string, number])[] = [
  ['sleep.duration_s', 'wellbeing.focus', 1],
  ['sleep.duration_s', 'work.deep_work_s', 1],
  ['sleep.duration_s', 'wellbeing.mood', 1],
  ['fitness.workouts', 'wellbeing.mood', 0],
  ['work.hours_s', 'wellbeing.focus', 0],
  ['nutrition.protein_g', 'fitness.training_volume_g', 0],
  ['nutrition.energy_kcal', 'fitness.body_mass_g', 0],
  ['work.meeting_s', 'work.deep_work_s', 0],
  ['learning.study_s', 'wellbeing.focus', 0],
  ['work.hours_s', 'sleep.duration_s', 0],
];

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
  readonly correlations: readonly CorrelationCard[];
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
    const raw = PAIRS.map(([a, b, lag]) => ({
      a, b, lag,
      result: correlate(seriesFor(a, window180).points, seriesFor(b, window180).points, lag),
    }));
    const qValues = adjustFDR(raw.map((x) => x.result.pValue));

    const correlations: CorrelationCard[] = raw
      .map((x, i) => ({ ...x, q: qValues[i] ?? null }))
      .filter((x) => x.result.sufficient && x.result.pearson !== null)
      .map((x) => ({
        aSlug: x.a,
        bSlug: x.b,
        aName: getMetric(x.a).displayName,
        bName: getMetric(x.b).displayName,
        n: x.result.n,
        r: x.result.pearson as number,
        strength: strengthOf(x.result.pearson as number),
        lagDays: x.lag,
        notable: isNotable(x.result, x.q),
      }))
      .sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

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
      correlations,
      netWorth: { current: headline(netWorthSeries), series: netWorthSeries },
      coverage: describe(seriesFor('work.hours_s', window90)).coverage,
    };
  }, [today]);
}
