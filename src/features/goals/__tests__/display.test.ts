import { describe, expect, it } from 'vitest';
import { formatRate } from '../display';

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
  it('judges average goals on level, not pace', async () => {
    const { evaluateGoal } = await import('../goals');
    const goal = {
      id: 'sleep', title: 'Average 7.5 hours of sleep',
      metricSlug: 'sleep.duration_s', kind: 'daily_average' as const,
      targetValue: 7.5 * 3600, baselineValue: 6 * 3600,
      startDate: '2026-01-01', deadline: '2026-12-31',
    };
    const result = evaluateGoal(goal, '2026-08-26');
    // Under target must never read as ahead — the bug this test exists for.
    if (result.currentValue < goal.targetValue) {
      expect(result.status).not.toBe('ahead');
      expect(result.status).not.toBe('achieved');
    }
  });
});
