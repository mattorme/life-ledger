import { describe, expect, it } from 'vitest';
import { formatRate, showsProjection } from '../display';
import { evaluateGoal } from '../goals';
import { normalise } from '@/analytics/core/series';
import { getMetric } from '@/analytics/registry';
import { rangeOfDays } from '@/lib/date';
import type { SeriesFor } from '@/features/metrics/MetricDataProvider';

describe('formatRate', () => {
  it('switches to a weekly rate when a daily one would round away', () => {
    // 0.567 workouts/day displays as "1/day" at zero precision — misleading.
    expect(formatRate('fitness.workouts', 135 / 238)).toEqual({ text: '4/wk', period: 'week' });
    expect(formatRate('fitness.workouts', 15 / 127)).toEqual({ text: '1/wk', period: 'week' });
  });

  it('keeps a daily rate when it survives rounding', () => {
    expect(formatRate('fitness.workouts', 3).text).toBe('3/day');
  });

  it('keeps durations daily — they never round to zero', () => {
    expect(formatRate('work.deep_work_s', 1.73 * 3600).period).toBe('day');
  });

  it('handles a zero rate without dividing or flipping units', () => {
    expect(formatRate('fitness.workouts', 0)).toEqual({ text: '0/day', period: 'day' });
  });
});

describe('goal status', () => {
  const sleepGoal = {
    id: 'sleep', title: 'Average 7.5 hours of sleep',
    metricSlug: 'sleep.duration_s', kind: 'daily_average' as const,
    targetValue: 7.5 * 3600, baselineValue: 6 * 3600,
    startDate: '2026-08-01', deadline: '2026-12-31',
  };

  /** A fixed series, so the assertion does not depend on sample data. */
  const constantSleep = (hoursPerNight: number): SeriesFor => (slug, range) =>
    normalise(
      getMetric(slug),
      rangeOfDays(range.from, range.to).map((date) => {
        const v = hoursPerNight * 3600;
        return { metricSlug: slug, date, total: v, n: 1, mean: v, min: v, max: v, last: v };
      }),
      range,
    );

  it('does not report "ahead" while under target — pace arithmetic does not apply', () => {
    const result = evaluateGoal(sleepGoal, constantSleep(7.4), '2026-08-26');
    expect(result.currentValue).toBeLessThan(sleepGoal.targetValue);
    expect(result.status).toBe('on_track');   // 7.4/7.5 = 98.7%
  });

  it('reports at_risk when well under target', () => {
    expect(evaluateGoal(sleepGoal, constantSleep(6.2), '2026-08-26').status).toBe('at_risk');
  });

  it('reports achieved once the level is met', () => {
    expect(evaluateGoal(sleepGoal, constantSleep(7.8), '2026-08-26').status).toBe('achieved');
  });

  it('gives average goals no projected completion date', () => {
    const result = evaluateGoal(sleepGoal, constantSleep(7.4), '2026-08-26');
    expect(showsProjection(result)).toBe(false);
  });
});
