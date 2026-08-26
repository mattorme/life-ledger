import { View, useWindowDimensions } from 'react-native';
import { format } from 'date-fns';
import { Screen } from '@/components/layout/Screen';
import { DataState } from '@/features/metrics/DataState';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { ProvenanceBadge } from '@/components/ui/Badge';
import { LineChart } from '@/components/charts/LineChart';
import { toChartData } from '@/components/charts/scales';
import { CorrelationExplorer } from '@/features/insights/CorrelationExplorer';
import { InsightList } from '@/features/insights/InsightList';
import { useDashboard } from '@/features/dashboard/useDashboard';
import { useMetricData } from '@/features/metrics/MetricDataProvider';
import { axisFormatFor, formatFor } from '@/features/dashboard/format';
import { linearRegression, slopePValue } from '@/analytics/stats/regression';
import { bucket } from '@/analytics/core/series';
import { CORRELATABLE } from '@/analytics/registry';
import { lastNDays, parseLocalDate, todayLocal } from '@/lib/date';
import type { DomainId } from '@/analytics/types';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';
import { useBreakpoint } from '@/hooks/useBreakpoint';

interface TrendRow {
  readonly slug: string;
  readonly name: string;
  readonly slopePerWeek: number;
  readonly r2: number;
  readonly significant: boolean;
  readonly domainId: DomainId;
}

export default function InsightsScreen() {
  return (
    <DataState>
      <InsightsScreenContent />
    </DataState>
  );
}

function InsightsScreenContent() {
  const d = useDashboard();
  const { seriesFor } = useMetricData();
  const { theme } = useTheme();
  const { isCompact } = useBreakpoint();
  const { width } = useWindowDimensions();
  const today = todayLocal();

  const shell = isCompact ? 24 : 48 + (width >= 1024 ? 240 : 0);
  const chartWidth = Math.max(240, Math.min(1400, width) - shell - 32);

  // A trend is only called a trend when the slope is significantly different
  // from zero over at least 8 buckets. See docs/04-analytics-engine.md §5.
  const trends: TrendRow[] = CORRELATABLE.map((metric): TrendRow | null => {
    const weekly = bucket(seriesFor(metric.slug, lastNDays(180, today)), 'week');
    const pts = weekly.points.filter((p) => p.value !== null);
    if (pts.length < 8) return null;
    const reg = linearRegression(pts.map((_, i) => i), pts.map((p) => p.value as number));
    if (!reg) return null;
    return {
      slug: metric.slug,
      name: metric.displayName,
      slopePerWeek: reg.slope,
      r2: reg.r2,
      significant: slopePValue(reg) < 0.05,
      domainId: metric.domainId,
    };
  })
    .filter((t): t is TrendRow => t !== null)
    .sort((a, b) => Number(b.significant) - Number(a.significant) || b.r2 - a.r2);

  return (
    <Screen
      title="Insights"
      subtitle="Trends and relationships derived from your history — not advice"
    >
      <View className="mb-3">
        <InsightList />
      </View>

      <View className="mb-3">
        <Panel
          title="Sleep — last 90 days"
          action={<ProvenanceBadge provenance="measured" />}
          footnote={`${d.sleepSeries.points.filter((p) => p.value !== null).length} nights logged of 90 · gaps are drawn as gaps, never interpolated`}
        >
          <LineChart
            data={toChartData(d.sleepSeries.points)}
            color={palette.domain.sleep[theme]}
            width={chartWidth}
            height={200}
            zeroBased={false}
            formatValue={axisFormatFor('sleep.duration_s')}
            formatDate={(x) => format(parseLocalDate(x), 'd MMM yyyy')}
          />
        </Panel>
      </View>

      <View className="mb-3">
        <Panel
          title="Direction of travel"
          action={<ProvenanceBadge provenance="trend" />}
          footnote="Ordinary least squares over 26 weekly buckets. Metrics without a statistically significant slope are shown as no clear trend, which is the honest reading of short noisy data."
        >
          {trends.map((t) => (
            <View
              key={t.slug}
              className="flex-row items-center justify-between border-b border-border-subtle py-2.5 last:border-b-0"
            >
              <View className="flex-row items-center gap-2">
                <View
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor:
                      palette.domain[t.domainId][theme],
                  }}
                />
                <Text variant="bodySm" className="text-text-primary">{t.name}</Text>
              </View>

              <View className="flex-row items-center gap-3">
                {t.significant ? (
                  <Text
                    variant="bodySm"
                    numeric
                    className={t.slopePerWeek > 0 ? 'text-semantic-positive' : 'text-semantic-negative'}
                  >
                    {t.slopePerWeek > 0 ? '▲' : '▼'} {formatFor(t.slug)(Math.abs(t.slopePerWeek))}/wk
                  </Text>
                ) : (
                  <Text variant="bodySm" className="text-text-tertiary">no clear trend</Text>
                )}
                <Text variant="micro" numeric className="w-16 text-right text-text-tertiary">
                  R² {t.r2.toFixed(2)}
                </Text>
              </View>
            </View>
          ))}
        </Panel>
      </View>

      <CorrelationExplorer width={chartWidth} />

      <View className="mt-3">
        <Panel title="What this page is not">
          <Text variant="bodySm" className="text-text-secondary">
            None of the above establishes cause. Two metrics can move together because one drives
            the other, because something else drives both, or by chance. Results are corrected for
            multiple comparisons, which reduces false positives but does not turn an association
            into an explanation. Nothing here is medical or financial advice.
          </Text>
        </Panel>
      </View>
    </Screen>
  );
}
