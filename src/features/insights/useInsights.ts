import { useMemo } from 'react';
import { lastNDays, periodRange, priorPartialRange, todayLocal } from '@/lib/date';
import { evaluateRules, rankInsights, type Insight } from '@/analytics/insights/rules';
import { useMetricData } from '@/features/metrics/MetricDataProvider';
import { CORRELATABLE } from '@/analytics/registry';

/**
 * The deterministic tier. Runs across every correlatable metric and ranks by
 * effect size, never by novelty. The AI layer selects and narrates from these.
 */
export function useInsights(limit = 8): readonly Insight[] {
  const { seriesFor } = useMetricData();
  const today = todayLocal();

  return useMemo(() => {
    const month = periodRange(today, 'month');
    const prior = priorPartialRange(month, 'month');
    const long = lastNDays(180, today);

    const all = CORRELATABLE.flatMap((metric) =>
      evaluateRules({
        current: seriesFor(metric.slug, month),
        previous: seriesFor(metric.slug, prior),
        longWindow: seriesFor(metric.slug, long),
      }),
    );

    return rankInsights(all).slice(0, limit);
  }, [seriesFor, today, limit]);
}
