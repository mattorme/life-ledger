import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { ProvenanceBadge } from '@/components/ui/Badge';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';
import { useInsights } from './useInsights';
import type { DomainId } from '@/analytics/types';

/**
 * Every card carries its provenance and can be expanded into the exact
 * numbers behind it. Nothing here is generated text — these come from the
 * deterministic rule engine. See docs/04 §8.
 */
export function InsightList() {
  const { theme } = useTheme();
  const insights = useInsights();
  const [expanded, setExpanded] = useState<string | null>(null);

  if (insights.length === 0) {
    return (
      <Panel title="What changed">
        <Text variant="bodySm" className="text-text-secondary">
          Nothing stands out yet.
        </Text>
        <Text variant="caption" className="mt-1 text-text-tertiary">
          Findings appear once a metric departs meaningfully from your usual level, or a trend
          becomes distinguishable from noise.
        </Text>
      </Panel>
    );
  }

  return (
    <Panel
      title="What changed"
      footnote="Computed from your logged history by fixed rules — not generated text. Tap any card for the numbers behind it."
    >
      <View className="gap-2">
        {insights.map((insight) => {
          const isOpen = expanded === insight.id;
          const accent = palette.domain[insight.domainId as DomainId]?.[theme]
            ?? palette.brand.primary[theme];

          return (
            <Pressable
              key={insight.id}
              onPress={() => setExpanded(isOpen ? null : insight.id)}
              accessibilityRole="button"
              className="rounded-md border border-border-subtle bg-bg-raised p-3"
            >
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-1 flex-row items-start gap-2.5">
                  <View
                    className="mt-1 h-full w-0.5 rounded-full"
                    style={{ backgroundColor: accent, minHeight: 26 }}
                  />
                  <View className="flex-1">
                    <Text variant="bodySm" className="text-text-primary">{insight.title}</Text>
                    <Text variant="caption" className="mt-0.5 text-text-secondary">
                      {insight.body}
                    </Text>
                  </View>
                </View>
                <ProvenanceBadge provenance={insight.provenance} />
              </View>

              {isOpen && (
                <View className="mt-2.5 border-t border-border-subtle pt-2.5">
                  {Object.entries(insight.supporting).map(([key, value]) => (
                    <View key={key} className="flex-row justify-between py-0.5">
                      <Text variant="micro" className="text-text-tertiary">{key}</Text>
                      <Text variant="micro" numeric className="text-text-secondary">
                        {String(value)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </Panel>
  );
}
