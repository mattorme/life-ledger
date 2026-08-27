import type { LocalDate } from '@/lib/date';

/**
 * Recurrence expansion.
 *
 * Rules are stored; analytics only ever sees concrete instances. No analytics
 * code evaluates a recurrence rule, which is what keeps rollups, correlations
 * and projections free of calendar logic. See docs/03-data-model.md §6.
 */

export type Frequency = 'daily' | 'weekly' | 'fortnightly' | 'monthly' | 'quarterly' | 'yearly';

export interface RecurrenceRule {
  readonly frequency: Frequency;
  /** Every N periods. 1 is every period, 2 is every other, and so on. */
  readonly interval: number;
  readonly startDate: LocalDate;
  readonly endDate: LocalDate | null;
  /** Stop after this many occurrences, if set. */
  readonly count: number | null;
}

const parse = (date: LocalDate): Date => new Date(`${date}T00:00:00Z`);
const format = (date: Date): LocalDate => date.toISOString().slice(0, 10);

const daysInMonth = (year: number, monthIndex: number): number =>
  new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

/**
 * Adds months while clamping the day.
 *
 * The 31st plus one month is not "the 1st" — a rule anchored on the 31st
 * should fire on the 30th in April and the 28th in February, then return to
 * the 31st. Naive date arithmetic silently rolls into the next month and
 * shifts every later occurrence.
 */
function addMonthsClamped(anchor: Date, months: number): Date {
  const year = anchor.getUTCFullYear();
  const month = anchor.getUTCMonth() + months;
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = ((month % 12) + 12) % 12;
  const day = Math.min(anchor.getUTCDate(), daysInMonth(targetYear, targetMonth));
  return new Date(Date.UTC(targetYear, targetMonth, day));
}

function advance(anchor: Date, rule: RecurrenceRule, step: number): Date {
  switch (rule.frequency) {
    case 'daily':
      return new Date(anchor.getTime() + step * rule.interval * 86_400_000);
    case 'weekly':
      return new Date(anchor.getTime() + step * rule.interval * 7 * 86_400_000);
    case 'fortnightly':
      return new Date(anchor.getTime() + step * rule.interval * 14 * 86_400_000);
    case 'monthly':
      return addMonthsClamped(anchor, step * rule.interval);
    case 'quarterly':
      return addMonthsClamped(anchor, step * rule.interval * 3);
    case 'yearly':
      return addMonthsClamped(anchor, step * rule.interval * 12);
  }
}

/** Guards against a malformed rule generating forever. */
const MAX_OCCURRENCES = 2000;

/**
 * Concrete dates a rule produces within a window.
 *
 * Occurrences are always computed from the rule's own start, never from the
 * window start — otherwise a monthly rule would drift to whatever day the
 * window happened to begin on.
 */
export function expandRecurrence(
  rule: RecurrenceRule,
  window: { readonly from: LocalDate; readonly to: LocalDate },
): readonly LocalDate[] {
  if (rule.interval < 1 || !Number.isInteger(rule.interval)) return [];

  const anchor = parse(rule.startDate);
  const windowStart = parse(window.from).getTime();
  const windowEnd = parse(window.to).getTime();
  const ruleEnd = rule.endDate ? parse(rule.endDate).getTime() : Infinity;
  const limit = rule.count ?? MAX_OCCURRENCES;

  const dates: LocalDate[] = [];

  for (let step = 0; step < Math.min(limit, MAX_OCCURRENCES); step++) {
    const occurrence = advance(anchor, rule, step);
    const time = occurrence.getTime();

    if (time > ruleEnd || time > windowEnd) break;
    if (time >= windowStart) dates.push(format(occurrence));
  }

  return dates;
}

/** The next occurrence on or after a date, or null if the rule has finished. */
export function nextOccurrence(rule: RecurrenceRule, onOrAfter: LocalDate): LocalDate | null {
  // A year is enough to catch every supported frequency.
  const horizon = format(new Date(parse(onOrAfter).getTime() + 400 * 86_400_000));
  return expandRecurrence(rule, { from: onOrAfter, to: horizon })[0] ?? null;
}

export function describeRule(rule: RecurrenceRule): string {
  const every =
    rule.interval === 1
      ? { daily: 'Every day', weekly: 'Every week', fortnightly: 'Every fortnight',
          monthly: 'Every month', quarterly: 'Every quarter', yearly: 'Every year' }[rule.frequency]
      : `Every ${rule.interval} ${
          { daily: 'days', weekly: 'weeks', fortnightly: 'fortnights',
            monthly: 'months', quarterly: 'quarters', yearly: 'years' }[rule.frequency]
        }`;

  if (rule.count !== null) return `${every}, ${rule.count} times`;
  if (rule.endDate !== null) return `${every} until ${rule.endDate}`;
  return every;
}
