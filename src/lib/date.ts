import {
  addDays, differenceInCalendarDays, eachDayOfInterval, endOfMonth, endOfQuarter,
  endOfWeek, endOfYear, format, parseISO, startOfMonth, startOfQuarter,
  startOfWeek, startOfYear, subDays,
} from 'date-fns';

/** An ISO local date, `YYYY-MM-DD`. The grain of every rollup. */
export type LocalDate = string;

export const toLocalDate = (d: Date): LocalDate => format(d, 'yyyy-MM-dd');
export const parseLocalDate = (d: LocalDate): Date => parseISO(d);
export const todayLocal = (now: Date = new Date()): LocalDate => toLocalDate(now);

export const shiftDays = (d: LocalDate, n: number): LocalDate =>
  toLocalDate(addDays(parseLocalDate(d), n));

export const daysBetween = (a: LocalDate, b: LocalDate): number =>
  differenceInCalendarDays(parseLocalDate(b), parseLocalDate(a));

export const rangeOfDays = (from: LocalDate, to: LocalDate): readonly LocalDate[] =>
  eachDayOfInterval({ start: parseLocalDate(from), end: parseLocalDate(to) }).map(toLocalDate);

export type Grain = 'day' | 'week' | 'month' | 'quarter' | 'year';

const WEEK_OPTS = { weekStartsOn: 1 } as const; // ISO: Monday

/** The bucket a date belongs to, as that bucket's start date. */
export function bucketStart(d: LocalDate, grain: Grain): LocalDate {
  const date = parseLocalDate(d);
  switch (grain) {
    case 'day': return d;
    case 'week': return toLocalDate(startOfWeek(date, WEEK_OPTS));
    case 'month': return toLocalDate(startOfMonth(date));
    case 'quarter': return toLocalDate(startOfQuarter(date));
    case 'year': return toLocalDate(startOfYear(date));
  }
}

export function bucketEnd(d: LocalDate, grain: Grain): LocalDate {
  const date = parseLocalDate(d);
  switch (grain) {
    case 'day': return d;
    case 'week': return toLocalDate(endOfWeek(date, WEEK_OPTS));
    case 'month': return toLocalDate(endOfMonth(date));
    case 'quarter': return toLocalDate(endOfQuarter(date));
    case 'year': return toLocalDate(endOfYear(date));
  }
}

export interface DateRange {
  readonly from: LocalDate;
  readonly to: LocalDate;
}

/** The period containing `anchor`, at the given grain. */
export function periodRange(anchor: LocalDate, grain: Grain): DateRange {
  return { from: bucketStart(anchor, grain), to: bucketEnd(anchor, grain) };
}

/** The equivalent period immediately before `range`, same length. */
export function previousRange(range: DateRange): DateRange {
  const length = daysBetween(range.from, range.to);
  const to = shiftDays(range.from, -1);
  return { from: shiftDays(to, -length), to };
}

/**
 * Like-for-like comparison: a period 9 days into a month compares against the
 * first 9 days of the previous one. Comparing a partial period against a
 * complete one is the most common way a dashboard lies. See docs/04 §4.
 */
export function priorPartialRange(range: DateRange, grain: Grain): DateRange {
  const elapsed = daysBetween(range.from, range.to);
  const priorStart = bucketStart(shiftDays(range.from, -1), grain);
  return { from: priorStart, to: shiftDays(priorStart, elapsed) };
}

export const lastNDays = (n: number, endingOn: LocalDate): DateRange => ({
  from: toLocalDate(subDays(parseLocalDate(endingOn), n - 1)),
  to: endingOn,
});

export const formatRangeLabel = (range: DateRange): string => {
  const a = parseLocalDate(range.from);
  const b = parseLocalDate(range.to);
  if (range.from === range.to) return format(a, 'd MMM yyyy');
  if (a.getFullYear() !== b.getFullYear()) return `${format(a, 'd MMM yy')} – ${format(b, 'd MMM yy')}`;
  if (a.getMonth() !== b.getMonth()) return `${format(a, 'd MMM')} – ${format(b, 'd MMM yyyy')}`;
  return `${format(a, 'd')} – ${format(b, 'd MMM yyyy')}`;
};
