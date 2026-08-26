import { View } from 'react-native';
import { Text } from './Text';
import type { Sentiment } from '@/analytics/core/compare';

export interface DeltaProps {
  readonly percent: number | null;
  readonly sentiment: Sentiment;
  readonly label?: string;
}

const CLASS: Record<Sentiment, string> = {
  positive: 'text-semantic-positive',
  negative: 'text-semantic-negative',
  neutral: 'text-text-tertiary',
};

/**
 * Colour is never the only channel — the arrow and sign carry the same
 * information, so this reads correctly in greyscale and for colour-blind users.
 */
export function Delta({ percent, sentiment, label }: DeltaProps) {
  if (percent === null) {
    return (
      <Text variant="caption" className="text-text-tertiary">
        {label ? `— ${label}` : '—'}
      </Text>
    );
  }

  const arrow = percent > 0 ? '▲' : percent < 0 ? '▼' : '■';
  const pct = `${Math.abs(percent * 100).toFixed(percent === 0 ? 0 : 1)}%`;

  return (
    <View className="flex-row items-center gap-1">
      <Text variant="caption" className={CLASS[sentiment]}>
        {arrow}
      </Text>
      <Text variant="caption" numeric className={CLASS[sentiment]}>
        {pct}
      </Text>
      {label && (
        <Text variant="caption" className="text-text-tertiary">
          {label}
        </Text>
      )}
    </View>
  );
}
