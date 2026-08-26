import { formatFor } from '@/features/dashboard/format';
import { getMetric } from '@/analytics/registry';
import type { GoalProgress } from './goals';

export interface RateDisplay {
  readonly text: string;
  readonly period: 'day' | 'week';
}

/**
 * A rate of 0.57 workouts/day formats as "1/day" at the metric's precision,
 * and 0.118/day formats as "0/day" — both misleading. Low-precision counts and
 * scores therefore switch to a weekly rate; continuous metrics (durations,
 * money, mass) keep their daily one, since they never round away.
 */
export function formatRate(metricSlug: string, perDay: number): RateDisplay {
  const fmt = formatFor(metricSlug);
  const { valueType, displayPrecision } = getMetric(metricSlug);

  const isDiscrete = valueType === 'count' || valueType === 'score';
  const smallestVisible = 10 ** -displayPrecision;
  const roundsAway = isDiscrete && perDay !== 0 && Math.abs(perDay) < smallestVisible * 2;

  return roundsAway
    ? { text: `${fmt(perDay * 7)}/wk`, period: 'week' }
    : { text: `${fmt(perDay)}/day`, period: 'day' };
}

export interface GoalRow {
  readonly label: string;
  readonly value: string;
}

/**
 * Cumulative goals are about pace; average goals are about level. Showing
 * "needs 2s/day" against a sleep average is nonsense, so the two kinds get
 * different rows rather than one generic template.
 */
export function goalRows(p: GoalProgress): readonly GoalRow[] {
  const fmt = formatFor(p.goal.metricSlug);

  if (p.goal.kind === 'daily_average') {
    return [
      { label: 'Current average', value: fmt(p.currentValue) },
      { label: 'Target average', value: fmt(p.goal.targetValue) },
      {
        label: 'Gap',
        value:
          p.currentValue >= p.goal.targetValue
            ? 'target met'
            : `${fmt(p.goal.targetValue - p.currentValue)} short`,
      },
    ];
  }

  return [
    { label: 'Current pace', value: formatRate(p.goal.metricSlug, p.currentRate).text },
    { label: 'Needs', value: formatRate(p.goal.metricSlug, p.requiredRate).text },
  ];
}

/** Average-type goals have no completion date — they are a level, not a finish line. */
export const showsProjection = (p: GoalProgress): boolean =>
  p.goal.kind !== 'daily_average';
