import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/services/queryKeys';
import { fetchCorrelations, fetchPairedSeries } from '@/services/api/correlations';

/** Reads the nightly cache; the matrix is never computed on the client. */
export function useCorrelations() {
  return useQuery({
    queryKey: queryKeys.correlations,
    queryFn: fetchCorrelations,
    staleTime: 12 * 60 * 60_000,
  });
}

export function usePairedSeries(
  metricA: string | null,
  metricB: string | null,
  from: string,
  to: string,
) {
  return useQuery({
    queryKey: [...queryKeys.correlations, 'pair', metricA, metricB, from, to],
    queryFn: () => fetchPairedSeries(metricA as string, metricB as string, from, to),
    enabled: metricA !== null && metricB !== null,
    staleTime: 60 * 60_000,
  });
}
