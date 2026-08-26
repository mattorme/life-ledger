import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { ProvenanceBadge } from '@/components/ui/Badge';
import { ScatterPlot } from '@/components/charts/ScatterPlot';
import { strengthOf } from '@/analytics/stats/correlation';
import { getMetric } from '@/analytics/registry';
import { axisFormatFor } from '@/features/dashboard/format';
import { useCorrelations, usePairedSeries } from './useCorrelations';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';
import { userMessageOf } from '@/lib/errors';
import type { CachedCorrelation } from '@/services/api/correlations';

const describeLag = (lag: number): string =>
  lag === 0 ? 'same day' : lag === 1 ? 'next day' : `${lag} days later`;

const nameOf = (slug: string): string => {
  try {
    return getMetric(slug).displayName;
  } catch {
    return slug;
  }
};

interface RowProps {
  readonly correlation: CachedCorrelation;
  readonly isSelected: boolean;
  readonly onPress: () => void;
}

function CorrelationRow({ correlation: c, isSelected, onPress }: RowProps) {
  const tone = !c.isNotable
    ? 'text-text-secondary'
    : (c.pearson ?? 0) > 0
      ? 'text-semantic-positive'
      : 'text-semantic-negative';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`flex-row items-center justify-between rounded-md border px-3 py-2.5 ${
        isSelected ? 'border-brand-primary bg-brand-muted' : 'border-border-subtle bg-bg-raised'
      }`}
    >
      <View className="flex-1 pr-3">
        <Text variant="bodySm" className="text-text-primary">
          {nameOf(c.metricA)} <Text className="text-text-tertiary">to</Text> {nameOf(c.metricB)}
        </Text>
        <Text variant="micro" className="mt-0.5 text-text-tertiary">
          {describeLag(c.lagDays)} · n = {c.n} paired days
          {isSelected ? '' : ' · tap to see the scatter'}
        </Text>
      </View>

      <View className="items-end">
        <Text variant="label" numeric className={tone}>
          r = {c.pearson?.toFixed(2) ?? '—'}
        </Text>
        <Text variant="micro" className="text-text-tertiary">
          {c.pearson === null ? '' : strengthOf(c.pearson)}
          {c.isNotable ? ' · notable' : ''}
        </Text>
      </View>
    </Pressable>
  );
}

interface ScatterPanelProps {
  readonly selected: CachedCorrelation;
  readonly width: number;
}

function ScatterPanel({ selected, width }: ScatterPanelProps) {
  const { theme } = useTheme();
  const paired = usePairedSeries(
    selected.metricA,
    selected.metricB,
    selected.windowStart,
    selected.windowEnd,
  );

  const points = (paired.data ?? []).flatMap((d) =>
    d.a === null || d.b === null ? [] : [{ x: d.a, y: d.b }],
  );

  return (
    <Panel
      title={`${nameOf(selected.metricA)} against ${nameOf(selected.metricB)}`}
      action={<ProvenanceBadge provenance="correlation" />}
      footnote={`Each dot is one day where both were logged (n = ${points.length}). The dashed line is the least-squares fit. A handful of outliers can produce a strong r, so the scatter is the honest view.`}
    >
      {paired.isLoading ? (
        <Text variant="bodySm" className="text-text-tertiary">Loading</Text>
      ) : points.length < 2 ? (
        <Text variant="bodySm" className="text-text-secondary">
          Not enough paired days to plot.
        </Text>
      ) : (
        <ScatterPlot
          points={points}
          color={palette.brand.accent[theme]}
          width={width}
          xLabel={nameOf(selected.metricA)}
          yLabel={nameOf(selected.metricB)}
          formatX={axisFormatFor(selected.metricA)}
          formatY={axisFormatFor(selected.metricB)}
        />
      )}
    </Panel>
  );
}

export function CorrelationExplorer({ width }: { width: number }) {
  const { data, isLoading, isError, error } = useCorrelations();
  const [selected, setSelected] = useState<CachedCorrelation | null>(null);

  if (isLoading) {
    return (
      <Panel title="Relationships between metrics">
        <Text variant="bodySm" className="text-text-tertiary">Loading</Text>
      </Panel>
    );
  }

  if (isError) {
    return (
      <Panel title="Relationships between metrics">
        <Text variant="bodySm" className="text-semantic-negative">{userMessageOf(error)}</Text>
      </Panel>
    );
  }

  const results = data ?? [];

  if (results.length === 0) {
    return (
      <Panel title="Relationships between metrics">
        <Text variant="body" className="text-text-secondary">
          No relationships computed yet.
        </Text>
        <Text variant="caption" className="mt-1 text-text-tertiary">
          Two metrics need at least 20 overlapping logged days before they can be compared.
          The analysis runs nightly.
        </Text>
      </Panel>
    );
  }

  const footnote =
    'These are associations, not causes. Something else may explain both. Tested over ' +
    `${results[0]?.windowStart ?? ''} to ${results[0]?.windowEnd ?? ''} across ` +
    `${results.length} pairs with Benjamini-Hochberg correction. Pairs that are arithmetically ` +
    'related, like billable hours and accrued income, are excluded rather than reported as findings.';

  return (
    <View className="gap-3">
      <Panel
        title="Relationships between metrics"
        action={<ProvenanceBadge provenance="correlation" />}
        footnote={footnote}
      >
        <View className="gap-2">
          {results.slice(0, 12).map((c) => {
            const isSelected =
              selected?.metricA === c.metricA &&
              selected?.metricB === c.metricB &&
              selected?.lagDays === c.lagDays;

            return (
              <CorrelationRow
                key={`${c.metricA}-${c.metricB}-${c.lagDays}`}
                correlation={c}
                isSelected={isSelected}
                onPress={() => setSelected(isSelected ? null : c)}
              />
            );
          })}
        </View>
      </Panel>

      {selected && <ScatterPanel selected={selected} width={width} />}
    </View>
  );
}
