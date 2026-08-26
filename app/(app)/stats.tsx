import { useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { format } from 'date-fns';
import { Screen } from '@/components/layout/Screen';
import { DataState } from '@/features/metrics/DataState';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Delta } from '@/components/ui/Delta';
import { ProvenanceBadge } from '@/components/ui/Badge';
import { LineChart } from '@/components/charts/LineChart';
import { toChartData } from '@/components/charts/scales';
import { useMetricData } from '@/features/metrics/MetricDataProvider';
import { axisFormatFor, formatFor } from '@/features/dashboard/format';
import { METRICS, getMetric } from '@/analytics/registry';
import { describe, headline } from '@/analytics/core/descriptive';
import { elapsedLabel, historicalBaselines } from '@/features/stats/comparisons';
import { compare } from '@/analytics/core/compare';
import { rollingMean } from '@/analytics/core/rolling';
import {
  lastNDays, parseLocalDate, periodRange, previousRange, priorPartialRange,
  todayLocal, type Grain,
} from '@/lib/date';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';
import { useBreakpoint } from '@/hooks/useBreakpoint';

const PERIODS: readonly { key: Grain | 'all'; label: string; days: number }[] = [
  { key: 'week', label: 'Week', days: 7 },
  { key: 'month', label: 'Month', days: 30 },
  { key: 'quarter', label: 'Quarter', days: 90 },
  { key: 'year', label: 'Year', days: 365 },
  { key: 'all', label: 'All time', days: 540 },
];

const SLUGS = Object.keys(METRICS);

export default function StatsScreen() {
  return (
    <DataState>
      <StatsScreenContent />
    </DataState>
  );
}

function StatsScreenContent() {
  const { seriesFor } = useMetricData();
  const [slug, setSlug] = useState<string>('work.deep_work_s');
  const [periodIndex, setPeriodIndex] = useState(2);
  const { theme } = useTheme();
  const { isCompact } = useBreakpoint();
  const { width } = useWindowDimensions();

  const today = todayLocal();
  const period = PERIODS[periodIndex]!;
  const metric = getMetric(slug);
  const range = lastNDays(period.days, today);

  const series = seriesFor(slug, range);
  const stats = describe(series);
  const smoothed = period.days > 60 ? rollingMean(series, 7) : series;
  const loggedDays = Math.round(stats.coverage * series.points.length);

  // Four comparison bases, all measured over the SAME period type — comparing a
  // quarter total against a weekly average is the classic apples-to-oranges bug.
  // See docs/04-analytics-engine.md §4.
  const grain: Grain = period.key === 'all' ? 'year' : period.key;
  const calendarRange = period.key === 'all' ? range : periodRange(today, grain);
  const currentPeriod = seriesFor(slug, calendarRange);

  const vsPrevious = compare(
    currentPeriod,
    seriesFor(slug, period.key === 'all'
      ? previousRange(range)
      : priorPartialRange(calendarRange, grain)),
    'previous',
  );

  // Baselines measured over the same elapsed span as the current period, so an
  // in-progress quarter is not compared against completed ones.
  const baselines = historicalBaselines({
    metric, seriesFor, grain, currentStart: calendarRange.from, today,
  });
  const vsAverage = compare(currentPeriod, null, 'average', baselines.average);
  const vsBest = compare(currentPeriod, null, 'best', baselines.best);

  const color = palette.domain[metric.domainId][theme];
  const shell = isCompact ? 24 : 48 + (width >= 1024 ? 240 : 0);
  const chartWidth = Math.max(240, Math.min(1400, width) - shell - 32);
  const fmt = formatFor(slug);

  return (
    <Screen title="Statistics" subtitle={`${metric.displayName} · ${period.label.toLowerCase()}`}>
      <View className="mb-3">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-2">
          <View className="flex-row gap-1.5">
            {SLUGS.map((s) => {
              const active = s === slug;
              const m = getMetric(s);
              return (
                <Pressable
                  key={s}
                  onPress={() => setSlug(s)}
                  className={`rounded-md border px-3 py-1.5 ${
                    active ? 'border-brand-primary bg-brand-muted' : 'border-border-default bg-bg-surface'
                  }`}
                >
                  <Text
                    variant="caption"
                    className={active ? 'text-brand-primary' : 'text-text-secondary'}
                  >
                    {m.displayName}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        <View className="flex-row gap-1.5">
          {PERIODS.map((p, i) => {
            const active = i === periodIndex;
            return (
              <Pressable
                key={p.key}
                onPress={() => setPeriodIndex(i)}
                className={`rounded-md border px-3 py-1.5 ${
                  active ? 'border-brand-primary bg-brand-muted' : 'border-border-default bg-bg-surface'
                }`}
              >
                <Text
                  variant="caption"
                  className={active ? 'text-brand-primary' : 'text-text-secondary'}
                >
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="mb-3">
        <Panel
          title={metric.displayName}
          action={<ProvenanceBadge provenance="measured" />}
          footnote={`${loggedDays} of ${series.points.length} days logged (${Math.round(stats.coverage * 100)}% coverage)${period.days > 60 ? ' · 7-day rolling average' : ''}`}
        >
          <LineChart
            data={toChartData(smoothed.points)}
            color={color}
            width={chartWidth}
            height={260}
            zeroBased={metric.direction !== 'target_band'}
            formatValue={axisFormatFor(slug)}
            formatDate={(x) => format(parseLocalDate(x), 'd MMM yyyy')}
          />
        </Panel>
      </View>

      <View className={isCompact ? '' : 'flex-row gap-3'}>
        <View className={isCompact ? 'mb-3' : 'flex-1'}>
          <Panel
            title="This period vs"
            action={<ProvenanceBadge provenance="derived" />}
            footnote={`Like-for-like — each baseline uses the ${elapsedLabel(calendarRange.from, today)} of its period, across ${baselines.count} comparable ${period.label.toLowerCase()}s`}
          >
            {[
              { label: `Previous ${period.label.toLowerCase()}`, c: vsPrevious },
              { label: `Average ${period.label.toLowerCase()}`, c: vsAverage },
              { label: `Best ${period.label.toLowerCase()}`, c: vsBest },
            ].map(({ label, c }) => (
              <View
                key={label}
                className="flex-row items-center justify-between border-b border-border-subtle py-2.5 last:border-b-0"
              >
                <Text variant="bodySm" className="text-text-secondary">{label}</Text>
                <View className="flex-row items-center gap-3">
                  <Text variant="bodySm" numeric className="text-text-tertiary">
                    {c.reference === null
                      ? `needs ${3 - baselines.count} more`
                      : fmt(c.reference)}
                  </Text>
                  <Delta percent={c.percent} sentiment={c.sentiment} />
                </View>
              </View>
            ))}
          </Panel>
        </View>

        <View className={isCompact ? '' : 'flex-1'}>
          <Panel
            title="Distribution"
            action={<ProvenanceBadge provenance="derived" />}
            footnote={`Trailing ${period.days} days · ${loggedDays} logged`}
          >
            {[
              ['Total', stats.total],
              ['Mean', stats.mean],
              ['Median', stats.median],
              ['25th percentile', stats.p25],
              ['75th percentile', stats.p75],
              ['Best day', stats.max],
            ].map(([label, value]) => (
              <View
                key={label as string}
                className="flex-row items-center justify-between border-b border-border-subtle py-2.5 last:border-b-0"
              >
                <Text variant="bodySm" className="text-text-secondary">{label as string}</Text>
                <Text variant="bodySm" numeric className="text-text-primary">
                  {value === null ? '—' : fmt(value as number)}
                </Text>
              </View>
            ))}
          </Panel>
        </View>
      </View>

      <View className="mt-3">
        <Panel title="Headline" padded>
          <Text variant="displayLg" numeric className="text-text-primary">
            {headline(currentPeriod) === null ? '—' : fmt(headline(currentPeriod) as number)}
          </Text>
          <Text variant="caption" className="text-text-tertiary">
            {metric.periodAggregation === 'sum' ? 'Summed' : 'Averaged'} across the current{' '}
            {period.key === 'all' ? 'history' : period.key}
          </Text>
        </Panel>
      </View>
    </Screen>
  );
}
