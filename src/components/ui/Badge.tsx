import { View } from 'react-native';
import { Text } from './Text';

export type Provenance =
  | 'measured' | 'derived' | 'trend' | 'correlation'
  | 'projection' | 'goal' | 'ai_interpretation';

const LABEL: Record<Provenance, string> = {
  measured: 'Measured',
  derived: 'Derived',
  trend: 'Trend',
  correlation: 'Correlation',
  projection: 'Projected',
  goal: 'Goal',
  ai_interpretation: 'AI',
};

const STYLE: Record<Provenance, string> = {
  measured: 'bg-bg-raised border-border-default',
  derived: 'bg-bg-raised border-border-default',
  trend: 'bg-brand-muted border-brand-primary/40',
  correlation: 'bg-brand-muted border-brand-accent/40',
  projection: 'bg-brand-muted border-brand-primary/40',
  goal: 'bg-bg-raised border-border-strong',
  ai_interpretation: 'bg-domain-learning/15 border-domain-learning/40',
};

/**
 * Load-bearing, not decorative: it is what stops an AI sentence or a
 * projection from carrying the same visual authority as a measured total.
 * See docs/06-design-system.md §9.
 */
export function ProvenanceBadge({ provenance }: { provenance: Provenance }) {
  return (
    <View className={`self-start rounded-sm border px-1.5 py-0.5 ${STYLE[provenance]}`}>
      <Text variant="micro" className="text-text-secondary">
        {LABEL[provenance]}
      </Text>
    </View>
  );
}
