import { View, useWindowDimensions } from 'react-native';
import { Screen } from '@/components/layout/Screen';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Delta } from '@/components/ui/Delta';
import { ProvenanceBadge, type Provenance } from '@/components/ui/Badge';
import { LineChart } from '@/components/charts/LineChart';
import { BarChart } from '@/components/charts/BarChart';
import { CalendarHeatmap } from '@/components/charts/CalendarHeatmap';
import { ProgressRing } from '@/components/charts/ProgressRing';
import { Sparkline } from '@/components/charts/Sparkline';
import { ScatterPlot } from '@/components/charts/ScatterPlot';
import { typography, palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';
import { useBreakpoint } from '@/hooks/useBreakpoint';

const PROVENANCES: readonly Provenance[] = [
  'measured', 'derived', 'trend', 'correlation', 'projection', 'goal', 'ai_interpretation',
];

/** Deterministic sample data, so the gallery renders identically every time. */
const sample = (n: number, f: (i: number) => number | null) =>
  Array.from({ length: n }, (_, i) => ({
    date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
    value: f(i),
  }));

/**
 * Every primitive and chart in one place, in the active theme.
 * The Phase 4 exit criterion: if something looks wrong in light mode or on a
 * phone, it shows up here before it reaches a feature screen.
 */
export default function GalleryScreen() {
  const { theme } = useTheme();
  const { isCompact } = useBreakpoint();
  const { width } = useWindowDimensions();

  const shell = isCompact ? 24 : 48 + (width >= 1024 ? 240 : 0);
  const chartWidth = Math.max(240, Math.min(1400, width) - shell - 32);

  const line = sample(120, (i) => (i % 17 === 0 ? null : 40 + Math.sin(i / 9) * 18 + i / 12));
  const projection = sample(20, (i) => 60 + i).map((p, i) => ({
    date: new Date(Date.UTC(2026, 4, 1 + i)).toISOString().slice(0, 10),
    value: p.value as number,
    lower: (p.value as number) - 6 - i,
    upper: (p.value as number) + 6 + i,
  }));

  return (
    <Screen title="Component gallery" subtitle={`Rendered in the ${theme} theme`}>
      <View className="mb-3">
        <Panel title="Typography" footnote="Minor Third scale, tabular figures on every number">
          {(Object.keys(typography) as (keyof typeof typography)[]).map((variant) => (
            <View key={variant} className="border-b border-border-subtle py-1.5 last:border-b-0">
              <Text variant="micro" className="text-text-tertiary">{variant}</Text>
              <Text variant={variant} numeric className="text-text-primary">
                1,234.56 The quick brown fox
              </Text>
            </View>
          ))}
        </Panel>
      </View>

      <View className="mb-3">
        <Panel title="Surfaces and text">
          <View className="flex-row flex-wrap gap-2">
            {(['bg-sunken', 'bg-canvas', 'bg-surface', 'bg-raised', 'bg-overlay'] as const).map((token) => (
              <View
                key={token}
                className={`min-w-[120px] rounded-md border border-border-default ${token} p-3`}
              >
                <Text variant="micro" className="text-text-primary">{token}</Text>
              </View>
            ))}
          </View>
          <View className="mt-3 gap-1">
            {(['primary', 'secondary', 'tertiary', 'disabled'] as const).map((tone) => (
              <Text key={tone} variant="bodySm" className={`text-text-${tone}`}>
                text-{tone} — the quick brown fox jumps over the lazy dog
              </Text>
            ))}
          </View>
        </Panel>
      </View>

      <View className="mb-3">
        <Panel title="Domain accents" footnote="Checked for AA contrast in both themes">
          <View className="flex-row flex-wrap gap-2">
            {(Object.keys(palette.domain) as (keyof typeof palette.domain)[]).map((domain) => (
              <View key={domain} className="flex-row items-center gap-2 rounded-md border border-border-subtle px-3 py-2">
                <View
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: palette.domain[domain][theme] }}
                />
                <Text variant="caption" className="text-text-secondary">{domain}</Text>
              </View>
            ))}
          </View>
        </Panel>
      </View>

      <View className="mb-3">
        <Panel title="Controls">
          <View className={isCompact ? 'gap-2' : 'flex-row gap-2'}>
            <View className="flex-1"><Button label="Primary" onPress={() => undefined} /></View>
            <View className="flex-1"><Button label="Secondary" variant="secondary" onPress={() => undefined} /></View>
            <View className="flex-1"><Button label="Ghost" variant="ghost" onPress={() => undefined} /></View>
            <View className="flex-1"><Button label="Loading" loading onPress={() => undefined} /></View>
          </View>
          <View className="mt-3">
            <Field label="Field" value="" onChangeText={() => undefined} placeholder="Placeholder" />
            <Field label="With error" value="oops" onChangeText={() => undefined} error="That is not valid" />
          </View>
        </Panel>
      </View>

      <View className="mb-3">
        <Panel title="Provenance and deltas" footnote="Colour is never the only channel — sign and arrow carry it too">
          <View className="mb-3 flex-row flex-wrap gap-2">
            {PROVENANCES.map((p) => <ProvenanceBadge key={p} provenance={p} />)}
          </View>
          <View className="flex-row flex-wrap gap-4">
            <Delta percent={0.124} sentiment="positive" label="up" />
            <Delta percent={-0.087} sentiment="negative" label="down" />
            <Delta percent={0} sentiment="neutral" label="flat" />
            <Delta percent={null} sentiment="neutral" label="no base" />
          </View>
        </Panel>
      </View>

      <View className="mb-3">
        <Panel title="Line chart with projection" footnote="Gaps break the line; projected data is dashed and banded">
          <LineChart
            data={line}
            projection={projection}
            color={palette.domain.work[theme]}
            width={chartWidth}
            height={220}
          />
        </Panel>
      </View>

      <View className={isCompact ? '' : 'flex-row gap-3'}>
        <View className={isCompact ? 'mb-3' : 'mb-3 flex-1'}>
          <Panel title="Bar chart">
            <BarChart
              data={sample(12, (i) => 20 + ((i * 7) % 30))}
              color={palette.domain.finance[theme]}
              width={isCompact ? chartWidth : chartWidth / 2 - 24}
              height={180}
            />
          </Panel>
        </View>
        <View className={isCompact ? 'mb-3' : 'mb-3 flex-1'}>
          <Panel title="Scatter with fit">
            <ScatterPlot
              points={Array.from({ length: 60 }, (_, i) => ({ x: i, y: i * 0.8 + ((i * 13) % 17) }))}
              color={palette.brand.accent[theme]}
              width={isCompact ? chartWidth : chartWidth / 2 - 24}
              height={180}
              xLabel="x"
              yLabel="y"
            />
          </Panel>
        </View>
      </View>

      <View className="mb-3">
        <Panel title="Heatmap, rings and sparklines">
          <CalendarHeatmap
            points={sample(182, (i) => (i % 4 === 0 ? null : (i * 17) % 60)).map((p) => ({
              date: p.date, value: p.value, n: p.value === null ? 0 : 1,
            }))}
            color={palette.domain.fitness[theme]}
          />
          <View className="mt-4 flex-row flex-wrap items-center gap-6">
            <ProgressRing ratio={0.28} color={palette.domain.learning[theme]} label="28%" caption="behind" />
            <ProgressRing ratio={0.82} color={palette.domain.work[theme]} label="82%" caption="on track" />
            <ProgressRing ratio={1} color={palette.semantic.positive[theme]} label="100%" caption="done" />
            <Sparkline data={sample(30, (i) => 10 + ((i * 11) % 20))} color={palette.domain.sleep[theme]} />
          </View>
        </Panel>
      </View>

      <Panel title="States">
        <Text variant="bodySm" className="text-text-secondary">
          Loading, empty and error states are rendered by DataState on every screen that reads
          metric data. A new user sees only empty states, so they are designed rather than blank.
        </Text>
      </Panel>
    </Screen>
  );
}
