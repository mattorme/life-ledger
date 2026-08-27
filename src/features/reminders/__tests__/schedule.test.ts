import { describe, expect, it } from 'vitest';
import {
  buildTriggers, describeReminder, isoToNotificationWeekday, nextFiring, type Reminder,
} from '../schedule';

const reminder = (over: Partial<Reminder> = {}): Reminder => ({
  id: 'r1', label: 'Log your day', hour: 21, minute: 0, weekdays: [], isEnabled: true, ...over,
});

describe('weekday conversion', () => {
  it('maps ISO days to the notification API convention', () => {
    // ISO: 1 = Monday … 7 = Sunday. Notifications: 1 = Sunday … 7 = Saturday.
    expect(isoToNotificationWeekday(1)).toBe(2);  // Monday
    expect(isoToNotificationWeekday(6)).toBe(7);  // Saturday
    expect(isoToNotificationWeekday(7)).toBe(1);  // Sunday wraps to 1
  });
});

describe('buildTriggers', () => {
  it('makes one repeating trigger for a daily reminder', () => {
    expect(buildTriggers(reminder())).toEqual([{ hour: 21, minute: 0, repeats: true }]);
  });

  it('makes one trigger per day, since the API takes no day set', () => {
    const triggers = buildTriggers(reminder({ weekdays: [1, 3, 5] }));
    expect(triggers).toHaveLength(3);
    expect(triggers.map((t) => t.weekday)).toEqual([2, 4, 6]);
  });

  it('schedules nothing when disabled', () => {
    expect(buildTriggers(reminder({ isEnabled: false }))).toEqual([]);
  });

  it('rejects an impossible time rather than scheduling it', () => {
    expect(buildTriggers(reminder({ hour: 24 }))).toEqual([]);
    expect(buildTriggers(reminder({ minute: 60 }))).toEqual([]);
    expect(buildTriggers(reminder({ hour: -1 }))).toEqual([]);
  });

  it('deduplicates and drops invalid days', () => {
    const triggers = buildTriggers(reminder({ weekdays: [1, 1, 9, 0, 3] }));
    expect(triggers.map((t) => t.weekday)).toEqual([2, 4]);
  });
});

describe('nextFiring', () => {
  // Wednesday 26 August 2026, 10:00 local.
  const wednesdayMorning = new Date(2026, 7, 26, 10, 0, 0);

  it('finds later today when the time has not passed', () => {
    const next = nextFiring(reminder({ hour: 21 }), wednesdayMorning);
    expect(next?.getDate()).toBe(26);
    expect(next?.getHours()).toBe(21);
  });

  it('rolls to tomorrow when today has passed', () => {
    const next = nextFiring(reminder({ hour: 9 }), wednesdayMorning);
    expect(next?.getDate()).toBe(27);
  });

  it('skips to the next allowed weekday', () => {
    // Only Mondays; from Wednesday that is five days away.
    const next = nextFiring(reminder({ weekdays: [1] }), wednesdayMorning);
    expect(next?.getDate()).toBe(31);
    expect(next?.getDay()).toBe(1);
  });

  it('handles a Sunday-only reminder, where ISO and JS disagree', () => {
    const next = nextFiring(reminder({ weekdays: [7] }), wednesdayMorning);
    expect(next?.getDay()).toBe(0);   // JS Sunday
    expect(next?.getDate()).toBe(30);
  });

  it('returns null when disabled or when no day is valid', () => {
    expect(nextFiring(reminder({ isEnabled: false }), wednesdayMorning)).toBeNull();
    expect(nextFiring(reminder({ weekdays: [0, 8] }), wednesdayMorning)).toBeNull();
  });
});

describe('describeReminder', () => {
  it('reads naturally', () => {
    expect(describeReminder(reminder())).toBe('Every day at 21:00');
    expect(describeReminder(reminder({ weekdays: [1, 2, 3, 4, 5] }))).toBe('Weekdays at 21:00');
    expect(describeReminder(reminder({ weekdays: [6, 7], minute: 30 }))).toBe('Sat, Sun at 21:30');
  });
});
