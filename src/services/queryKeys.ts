import type { DateRange } from '@/lib/date';

/**
 * Structural keys, so a mutation invalidates exactly the affected subtree
 * rather than the whole cache. See docs/09-engineering-conventions.md §7.
 */
export const queryKeys = {
  metrics: ['metrics'] as const,
  catalogue: () => [...queryKeys.metrics, 'catalogue'] as const,
  series: (slugs: readonly string[], range: DateRange) =>
    [...queryKeys.metrics, 'series', [...slugs].sort().join(','), range.from, range.to] as const,
  goals: ['goals'] as const,
  goalList: () => [...queryKeys.goals, 'list'] as const,
  correlations: ['correlations'] as const,
  insights: ['insights'] as const,
  finance: ['finance'] as const,
  entries: ['entries'] as const,
};
