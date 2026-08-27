/**
 * Reminder scheduling arithmetic, kept pure so it can be tested without a
 * device. The notification API call is a thin wrapper around this.
 */

export interface Reminder {
  readonly id: string;
  readonly label: string;
  readonly hour: number;
  readonly minute: number;
  /** ISO weekdays (1 = Monday). Empty means every day. */
  readonly weekdays: readonly number[];
  readonly isEnabled: boolean;
}

export interface Trigger {
  /** expo-notifications uses 1 = Sunday, unlike ISO where 1 = Monday. */
  readonly weekday?: number;
  readonly hour: number;
  readonly minute: number;
  readonly repeats: true;
}

/** ISO weekday (1 = Mon … 7 = Sun) to the notification API's (1 = Sun … 7 = Sat). */
export const isoToNotificationWeekday = (iso: number): number => (iso % 7) + 1;

/**
 * One trigger per firing.
 *
 * A daily reminder is a single trigger; a weekday reminder is one per day,
 * because the platform APIs do not accept a set of days.
 */
export function buildTriggers(reminder: Reminder): readonly Trigger[] {
  if (!reminder.isEnabled) return [];
  if (!Number.isInteger(reminder.hour) || reminder.hour < 0 || reminder.hour > 23) return [];
  if (!Number.isInteger(reminder.minute) || reminder.minute < 0 || reminder.minute > 59) return [];

  const base = { hour: reminder.hour, minute: reminder.minute, repeats: true } as const;

  if (reminder.weekdays.length === 0) return [base];

  const valid = [...new Set(reminder.weekdays)]
    .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
    .sort((a, b) => a - b);

  return valid.map((iso) => ({ ...base, weekday: isoToNotificationWeekday(iso) }));
}

/**
 * Next firing after a given instant, in the device's local time.
 *
 * Used to tell the user when a reminder will next appear, which is the only
 * honest way to confirm a schedule they cannot otherwise see.
 */
export function nextFiring(reminder: Reminder, from: Date): Date | null {
  if (!reminder.isEnabled) return null;

  const allowed = reminder.weekdays.length === 0
    ? [1, 2, 3, 4, 5, 6, 7]
    : [...new Set(reminder.weekdays)].filter((d) => d >= 1 && d <= 7);
  if (allowed.length === 0) return null;

  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(from);
    candidate.setDate(candidate.getDate() + offset);
    candidate.setHours(reminder.hour, reminder.minute, 0, 0);

    // JS getDay is 0 = Sunday; ISO is 1 = Monday, 7 = Sunday.
    const isoDay = candidate.getDay() === 0 ? 7 : candidate.getDay();
    if (!allowed.includes(isoDay)) continue;
    if (candidate.getTime() > from.getTime()) return candidate;
  }
  return null;
}

export function describeReminder(reminder: Reminder): string {
  const time = `${String(reminder.hour).padStart(2, '0')}:${String(reminder.minute).padStart(2, '0')}`;
  if (reminder.weekdays.length === 0) return `Every day at ${time}`;

  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const days = [...new Set(reminder.weekdays)]
    .filter((d) => d >= 1 && d <= 7)
    .sort((a, b) => a - b)
    .map((d) => names[d - 1]);

  if (days.length === 5 && days.every((d) => d && ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(d))) {
    return `Weekdays at ${time}`;
  }
  return `${days.join(', ')} at ${time}`;
}
