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
