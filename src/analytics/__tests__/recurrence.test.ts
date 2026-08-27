import { describe, expect, it } from 'vitest';
import {
  describeRule, expandRecurrence, nextOccurrence, type RecurrenceRule,
} from '../domain/recurrence';

const rule = (over: Partial<RecurrenceRule> = {}): RecurrenceRule => ({
  frequency: 'monthly', interval: 1, startDate: '2026-01-15', endDate: null, count: null, ...over,
});

const year = { from: '2026-01-01', to: '2026-12-31' };

describe('expandRecurrence', () => {
  it('produces one occurrence per period', () => {
    expect(expandRecurrence(rule(), year)).toHaveLength(12);
    expect(expandRecurrence(rule({ frequency: 'weekly' }), year)).toHaveLength(51);
    expect(expandRecurrence(rule({ frequency: 'quarterly' }), year)).toHaveLength(4);
    expect(expandRecurrence(rule({ frequency: 'yearly' }), year)).toHaveLength(1);
  });

  it('honours an interval', () => {
    expect(expandRecurrence(rule({ interval: 2 }), year)).toHaveLength(6);
    expect(expandRecurrence(rule({ frequency: 'daily', interval: 7 }), year)).toHaveLength(51);
  });

  it('clamps the day rather than rolling into the next month', () => {
    // The 31st: April has 30 days and February 28. A naive +1 month would
    // roll to 1 May and shift every later occurrence with it.
    const dates = expandRecurrence(rule({ startDate: '2026-01-31' }), year);
    expect(dates.slice(0, 5)).toEqual([
      '2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31',
    ]);
  });

  it('returns to the anchor day after a short month', () => {
    const dates = expandRecurrence(rule({ startDate: '2026-01-31' }), year);
    // March is back to the 31st, not stuck on the 28th.
    expect(dates[2]).toBe('2026-03-31');
  });

  it('handles 29 February in a leap year', () => {
    const dates = expandRecurrence(
      rule({ frequency: 'yearly', startDate: '2024-02-29' }),
      { from: '2024-01-01', to: '2028-12-31' },
    );
    expect(dates).toEqual(['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
  });

  it('stops at the end date', () => {
    expect(expandRecurrence(rule({ endDate: '2026-04-30' }), year))
      .toEqual(['2026-01-15', '2026-02-15', '2026-03-15', '2026-04-15']);
  });

  it('stops after a count', () => {
    expect(expandRecurrence(rule({ count: 3 }), year)).toHaveLength(3);
  });

  it('computes from the rule start, not the window start', () => {
    // A monthly rule anchored on the 15th must stay on the 15th even when the
    // window opens mid-month.
    const dates = expandRecurrence(rule(), { from: '2026-06-20', to: '2026-09-30' });
    expect(dates).toEqual(['2026-07-15', '2026-08-15', '2026-09-15']);
  });

  it('returns nothing for a window before the rule starts', () => {
    expect(expandRecurrence(rule(), { from: '2025-01-01', to: '2025-12-31' })).toEqual([]);
  });

  it('rejects a nonsensical interval rather than looping', () => {
    expect(expandRecurrence(rule({ interval: 0 }), year)).toEqual([]);
    expect(expandRecurrence(rule({ interval: -1 }), year)).toEqual([]);
    expect(expandRecurrence(rule({ interval: 1.5 }), year)).toEqual([]);
  });

  it('is bounded even with no end date and a huge window', () => {
    const dates = expandRecurrence(
      rule({ frequency: 'daily' }),
      { from: '2026-01-01', to: '2200-01-01' },
    );
    expect(dates.length).toBeLessThanOrEqual(2000);
  });
});

describe('nextOccurrence', () => {
  it('finds the next date on or after a day', () => {
    expect(nextOccurrence(rule(), '2026-03-01')).toBe('2026-03-15');
    expect(nextOccurrence(rule(), '2026-03-15')).toBe('2026-03-15');
  });

  it('returns null once the rule has finished', () => {
    expect(nextOccurrence(rule({ endDate: '2026-02-28' }), '2026-06-01')).toBeNull();
  });
});

describe('describeRule', () => {
  it('reads naturally', () => {
    expect(describeRule(rule())).toBe('Every month');
    expect(describeRule(rule({ interval: 3 }))).toBe('Every 3 months');
    expect(describeRule(rule({ count: 6 }))).toBe('Every month, 6 times');
    expect(describeRule(rule({ endDate: '2026-12-31' }))).toBe('Every month until 2026-12-31');
  });
});
