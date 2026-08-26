import { View, useWindowDimensions } from 'react-native';
import { format } from 'date-fns';
import { Screen } from '@/components/layout/Screen';
import { DataState } from '@/features/metrics/DataState';
import { Grid } from '@/components/layout/Grid';
import { Panel } from '@/components/ui/Panel';
import { Stat } from '@/components/ui/Stat';
import { Text } from '@/components/ui/Text';
import { ProvenanceBadge } from '@/components/ui/Badge';
import { LineChart } from '@/components/charts/LineChart';
import { BarChart } from '@/components/charts/BarChart';
import { CalendarHeatmap } from '@/components/charts/CalendarHeatmap';
import { ProgressRing } from '@/components/charts/ProgressRing';
import { toChartData } from '@/components/charts/scales';
import { useDashboard } from '@/features/dashboard/useDashboard';
import { axisFormatFor, formatFor } from '@/features/dashboard/format';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { formatRangeLabel, parseLocalDate } from '@/lib/date';
import { CorrelationList } from '@/features/dashboard/CorrelationList';
import { ProjectionPanel } from '@/features/dashboard/ProjectionPanel';

export default function DashboardScreen() {
  return (
    <DataState>
      <DashboardScreenContent />
    </DataState>
  );
}

function DashboardScreenContent() {
  const d = useDashboard();
  const { theme } = useTheme();
  const { isCompact } = useBreakpoint();
  const { width } = useWindowDimensions();

  const colorFor = (domainId: string): string =>
    palette.domain[domainId as keyof typeof palette.domain]?.[theme] ?? palette.brand.primary[theme];

  // Charts need a pixel width; approximate the panel's inner width.
  const shell = isCompact ? 24 : 48 + (width >= 1024 ? 240 : 0);
  const contentWidth = Math.min(1400, width) - shell;
  const fullPanel = Math.max(240, contentWidth - 32);
  const halfPanel = Math.max(240, (isCompact ? contentWidth : contentWidth / 2 - 6) - 32);

  const deepWorkColor = colorFor('work');

  return (
    <Screen
      title="Dashboard"
      subtitle={`${format(parseLocalDate(d.today), 'EEEE d MMMM yyyy')} · ${formatRangeLabel(d.monthRange)} month to date`}
    >
      <Grid columns={3}>
        {d.headlines.map((m) => (
          <Stat key={m.slug} metric={m} format={formatFor(m.slug)} color={colorFor(m.domainId)} />
        ))}
      </Grid>

      <View className={isCompact ? '' : 'flex-row gap-3'}>
        <View className={isCompact ? 'mb-3' : 'flex-1'}>
          <Panel
            title="Deep work — 7-day rolling average"
            action={<ProvenanceBadge provenance="projection" />}
            footnote={
              d.deepWorkProjection.ok
                ? `${d.deepWorkProjection.result.basisLabel} · ${d.deepWorkProjection.result.confidence} confidence · dashed line and band are projected, not measured`
                : 'Projection unavailable — not enough logged days yet'
            }
          >
            <LineChart
              data={toChartData(d.deepWorkTrend.points)}
              projection={d.deepWorkProjection.ok ? d.deepWorkProjection.result.points : undefined}
              color={deepWorkColor}
              width={isCompact ? fullPanel : halfPanel}
              height={210}
              formatValue={axisFormatFor('work.deep_work_s')}
              formatDate={(x) => format(parseLocalDate(x), 'd MMM')}
            />
          </Panel>
        </View>

        <View className={isCompact ? 'mb-3' : 'flex-1'}>
          <Panel
            title="Hours worked by week"
            action={<ProvenanceBadge provenance="measured" />}
            footnote="Last 12 complete weeks · summed per ISO week"
          >
            <BarChart
              data={toChartData(d.weeklyWork.points)}
              color={colorFor('work')}
              width={isCompact ? fullPanel : halfPanel}
              height={210}
              formatValue={axisFormatFor('work.hours_s')}
              labels={d.weeklyWork.points.map((p) => format(parseLocalDate(p.date), 'd/M'))}
            />
          </Panel>
        </View>
      </View>

      <View className={isCompact ? '' : 'flex-row gap-3'}>
        <View className={isCompact ? 'mb-3' : 'flex-1'}>
          <Panel
            title="Training consistency"
            action={<ProvenanceBadge provenance="measured" />}
            footnote="Last 26 weeks · one cell per day · empty cells are days with no logged workout"
          >
            <CalendarHeatmap points={d.workoutHeatmap.points} color={colorFor('fitness')} />
          </Panel>
        </View>

        <View className={isCompact ? 'mb-3' : 'w-[300px]'}>
          <Panel title="Streaks" action={<ProvenanceBadge provenance="derived" />}>
            <View className="flex-row items-center justify-around">
              <ProgressRing
                ratio={d.streak.longest === 0 ? 0 : d.streak.current / d.streak.longest}
                color={colorFor('work')}
                label={String(d.streak.current)}
                caption="current"
              />
              <View>
                <Text variant="micro" className="text-text-tertiary">Longest run</Text>
                <Text variant="displaySm" numeric className="text-text-primary">
                  {d.streak.longest}
                </Text>
                <Text variant="caption" className="text-text-tertiary">
                  days with ≥1h deep work
                </Text>
              </View>
            </View>
          </Panel>
        </View>
      </View>

      <ProjectionPanel width={fullPanel} />

      <CorrelationList correlations={d.correlations} />
    </Screen>
  );
}
