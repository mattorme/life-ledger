import type { LocalDate } from '@/lib/date';
import type { Series } from '../types';

export interface StreakRule {
  /** A day counts when its value meets this threshold. */
  readonly threshold: number;
  readonly comparison: 'gte' | 'lte';
  /** Days that break nothing — a planned rest day should not punish a streak. */
  readonly neutralDays?: readonly LocalDate[];
}

export interface Streaks {
  readonly current: number;
  readonly longest: number;
  readonly currentStart: LocalDate | null;
  readonly longestStart: LocalDate | null;
  readonly longestEnd: LocalDate | null;
}

const counts = (value: number | null, rule: StreakRule): boolean => {
  if (value === null) return false;
  return rule.comparison === 'gte' ? value >= rule.threshold : value <= rule.threshold;
};

/**
 * Runs on local dates, so streaks are timezone-safe by construction.
 * Neutral days extend a streak without counting toward it.
 */
export function computeStreaks(series: Series, rule: StreakRule): Streaks {
  const neutral = new Set(rule.neutralDays ?? []);

  let current = 0;
  let currentStart: LocalDate | null = null;
  let longest = 0;
  let longestStart: LocalDate | null = null;
  let longestEnd: LocalDate | null = null;
  let runStart: LocalDate | null = null;

  for (const p of series.points) {
    if (neutral.has(p.date)) continue;

    if (counts(p.value, rule)) {
      if (current === 0) runStart = p.date;
      current += 1;
      if (current > longest) {
        longest = current;
        longestStart = runStart;
        longestEnd = p.date;
      }
    } else {
      current = 0;
      runStart = null;
    }
  }

  currentStart = current > 0 ? runStart : null;
  return { current, longest, currentStart, longestStart, longestEnd };
}
