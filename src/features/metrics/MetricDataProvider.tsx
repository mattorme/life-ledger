import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { lastNDays, todayLocal, type DateRange } from '@/lib/date';
import { normalise } from '@/analytics/core/series';
import { getMetric, METRICS } from '@/analytics/registry';
import { fetchMetricSeries } from '@/services/api/metrics';
import { queryKeys } from '@/services/queryKeys';
import type { DailyRollup, Series } from '@/analytics/types';

/** How much history the app keeps resident. ~5k rows — one round trip. */
const WINDOW_DAYS = 540;

export type SeriesFor = (slug: string, range: DateRange) => Series;

interface MetricDataValue {
  readonly seriesFor: SeriesFor;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly isEmpty: boolean;
  readonly refetch: () => void;
}

const MetricDataContext = createContext<MetricDataValue | null>(null);

/**
 * Fetches the whole analysis window once and derives every view from it in
 * memory. The alternative — a query per metric per range — would be dozens of
 * round trips for one dashboard. Analytics is pure and fast enough that
 * slicing locally is cheaper than asking the server again.
 */
export function MetricDataProvider({ children }: { children: ReactNode }) {
  const today = todayLocal();
  const range = useMemo(() => lastNDays(WINDOW_DAYS, today), [today]);
  const slugs = useMemo(() => Object.keys(METRICS), []);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.series(slugs, range),
    queryFn: () => fetchMetricSeries(slugs, range),
    staleTime: 5 * 60_000,
  });

  const value = useMemo<MetricDataValue>(() => {
    const bySlug = new Map<string, DailyRollup[]>();
    for (const row of data ?? []) {
      const list = bySlug.get(row.metricSlug);
      if (list) list.push(row);
      else bySlug.set(row.metricSlug, [row]);
    }

    const seriesFor: SeriesFor = (slug, forRange) => {
      const rows = (bySlug.get(slug) ?? []).filter(
        (r) => r.date >= forRange.from && r.date <= forRange.to,
      );
      return normalise(getMetric(slug), rows, forRange);
    };

    return {
      seriesFor,
      isLoading,
      isError,
      error,
      isEmpty: !isLoading && !isError && (data?.length ?? 0) === 0,
      refetch: () => void refetch(),
    };
  }, [data, isLoading, isError, error, refetch]);

  return <MetricDataContext.Provider value={value}>{children}</MetricDataContext.Provider>;
}

export function useMetricData(): MetricDataValue {
  const ctx = useContext(MetricDataContext);
  if (!ctx) throw new Error('useMetricData must be used inside <MetricDataProvider>');
  return ctx;
}
