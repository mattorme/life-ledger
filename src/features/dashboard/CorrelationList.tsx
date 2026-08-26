import { View } from 'react-native';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { ProvenanceBadge } from '@/components/ui/Badge';
import type { CorrelationCard } from './useDashboard';

const describeLag = (lag: number): string =>
  lag === 0 ? 'same day' : lag === 1 ? 'next day' : `${lag} days later`;

/**
 * Presentation rules live here rather than in copy, so no future screen can
 * accidentally imply causation. See docs/04-analytics-engine.md §6.
 */
export function CorrelationList({ correlations }: { correlations: readonly CorrelationCard[] }) {
  if (correlations.length === 0) {
    return (
      <Panel title="Relationships">
        <Text variant="body" className="text-text-secondary">
          Not enough overlapping data yet.
        </Text>
        <Text variant="caption" className="mt-1 text-text-tertiary">
          Relationships appear once two metrics share at least 20 logged days.
        </Text>
      </Panel>
    );
  }

  return (
    <Panel
      title="Relationships between metrics"
      action={<ProvenanceBadge provenance="correlation" />}
      footnote="These are associations, not causes. Something else may explain both. Tested over 180 days with Benjamini–Hochberg correction for multiple comparisons; only results marked notable clear that bar."
    >
      <View className="gap-2">
        {correlations.map((c) => (
          <View
            key={`${c.aSlug}-${c.bSlug}-${c.lagDays}`}
            className="flex-row items-center justify-between rounded-md border border-border-subtle bg-bg-raised px-3 py-2.5"
          >
            <View className="flex-1 pr-3">
              <Text variant="bodySm" className="text-text-primary">
                {c.aName} <Text className="text-text-tertiary">→</Text> {c.bName}
              </Text>
              <Text variant="micro" className="mt-0.5 text-text-tertiary">
                {describeLag(c.lagDays)} · n = {c.n} paired days
              </Text>
            </View>

            <View className="items-end">
              <Text
                variant="label"
                numeric
                className={
                  c.notable
                    ? c.r > 0 ? 'text-semantic-positive' : 'text-semantic-negative'
                    : 'text-text-secondary'
                }
              >
                r = {c.r.toFixed(2)}
              </Text>
              <Text variant="micro" className="text-text-tertiary">
                {c.strength}
                {c.notable ? ' · notable' : ''}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </Panel>
  );
}
