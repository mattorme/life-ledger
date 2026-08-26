import { View } from 'react-native';
import { Text } from './Text';
import { Delta } from './Delta';
import { Sparkline } from '@/components/charts/Sparkline';
import { toChartData } from '@/components/charts/scales';
import type { HeadlineMetric } from '@/features/dashboard/useDashboard';

export interface StatProps {
  readonly metric: HeadlineMetric;
  readonly format: (v: number) => string;
  readonly color: string;
}

export function Stat({ metric, format, color }: StatProps) {
  return (
    <View className="flex-1 rounded-lg border border-border-subtle bg-bg-surface p-4">
      <View className="flex-row items-start justify-between">
        <Text variant="micro" className="text-text-tertiary">
          {metric.title}
        </Text>
        <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      </View>

      <Text variant="display" numeric className="mt-2 text-text-primary">
        {metric.value === null ? '—' : format(metric.value)}
      </Text>

      <View className="mt-2 flex-row items-center justify-between">
        <Delta
          percent={metric.comparison.percent}
          sentiment={metric.comparison.sentiment}
          label="vs last month"
        />
        <Sparkline data={toChartData(metric.spark.points)} color={color} />
      </View>

      {metric.comparison.caveat && (
        <Text variant="micro" className="mt-1 text-text-tertiary">
          {metric.comparison.caveat}
        </Text>
      )}
    </View>
  );
}
