import { daysBetween, shiftDays, todayLocal, type LocalDate } from '@/lib/date';
import type { SeriesFor } from '@/features/metrics/MetricDataProvider';
import { describe } from '@/analytics/core/descriptive';

export type GoalKind = 'cumulative_total' | 'target_value' | 'daily_average';
export type PaceStatus = 'ahead' | 'on_track' | 'behind' | 'at_risk' | 'achieved';

export interface GoalDefinition {
  readonly id: string;
  readonly title: string;
  readonly metricSlug: string;
  readonly kind: GoalKind;
  readonly targetValue: number;
  readonly baselineValue: number;
  readonly startDate: LocalDate;
  readonly deadline: LocalDate;
}

export interface GoalProgress {
  readonly goal: GoalDefinition;
  readonly currentValue: number;
  readonly progressRatio: number;
  readonly currentRate: number;
  readonly requiredRate: number;
  readonly paceRatio: number;
  readonly status: PaceStatus;
  readonly projectedCompletion: LocalDate | null;
  readonly daysRemaining: number;
  readonly daysElapsed: number;
}

/**
 * Cumulative goals are judged on pace; average goals are judged on level.
 * Running a level goal through pace arithmetic produces "ahead of pace" for a
 * target you are currently missing, so the two kinds are separated here.
 */
const statusFromPace = (paceRatio: number, progress: number): PaceStatus => {
  if (progress >= 1) return 'achieved';
  if (paceRatio >= 1.1) return 'ahead';
  if (paceRatio >= 0.95) return 'on_track';
  if (paceRatio >= 0.75) return 'behind';
  return 'at_risk';
};

const statusFromLevel = (current: number, target: number): PaceStatus => {
  const ratio = target === 0 ? 0 : current / target;
  if (ratio >= 1) return 'achieved';
  if (ratio >= 0.97) return 'on_track';
  if (ratio >= 0.9) return 'behind';
  return 'at_risk';
};

/**
 * Deterministic goal evaluation — the formulas specified in docs/05 §4.
 * `seriesFor` is injected rather than imported so this stays pure.
 */
export function evaluateGoal(
  goal: GoalDefinition,
  seriesFor: SeriesFor,
  today: LocalDate = todayLocal(),
): GoalProgress {
  const series = seriesFor(goal.metricSlug, { from: goal.startDate, to: today });
  const stats = describe(series);

  const currentValue =
    goal.kind === 'cumulative_total' ? stats.total
    : goal.kind === 'daily_average' ? (stats.mean ?? 0)
    : (series.points.filter((p) => p.value !== null).at(-1)?.value ?? goal.baselineValue);

  const span = Math.max(1, goal.targetValue - goal.baselineValue);
  const progressRatio = Math.max(0, Math.min(1.5, (currentValue - goal.baselineValue) / span));

  const daysElapsed = Math.max(1, daysBetween(goal.startDate, today) + 1);
  const daysRemaining = Math.max(0, daysBetween(today, goal.deadline));

  const currentRate = (currentValue - goal.baselineValue) / daysElapsed;
  const remaining = goal.targetValue - currentValue;
  const requiredRate = daysRemaining === 0 ? remaining : remaining / daysRemaining;
  const paceRatio = requiredRate <= 0 ? 2 : currentRate / requiredRate;

  // Null rather than a fabricated date when the rate cannot reach the target.
  const projectedCompletion =
    remaining <= 0 ? today
    : currentRate > 0 ? shiftDays(today, Math.ceil(remaining / currentRate))
    : null;

  return {
    goal,
    currentValue,
    progressRatio,
    currentRate,
    requiredRate: Math.max(0, requiredRate),
    paceRatio,
    status:
      goal.kind === 'daily_average'
        ? statusFromLevel(currentValue, goal.targetValue)
        : statusFromPace(paceRatio, progressRatio),
    projectedCompletion,
    daysRemaining,
    daysElapsed,
  };
}
