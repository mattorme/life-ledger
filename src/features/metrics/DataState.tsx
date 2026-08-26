import { ActivityIndicator, View } from 'react-native';
import { Link } from 'expo-router';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { useThemeTokens } from '@/design/theme';
import { userMessageOf } from '@/lib/errors';
import { useMetricData } from './MetricDataProvider';

/**
 * Loading, error and empty are all designed states, not blanks — a new user's
 * app is entirely empty states. See docs/02-architecture.md §10.
 */
export function DataState({ children }: { children: React.ReactNode }) {
  const { isLoading, isError, error, isEmpty, refetch } = useMetricData();
  const tokens = useThemeTokens();

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-bg-canvas p-6">
        <ActivityIndicator color={tokens['brand-primary'] as string} />
        <Text variant="caption" className="mt-3 text-text-tertiary">
          Loading your history
        </Text>
      </View>
    );
  }

  if (isError) {
    return (
      <View className="flex-1 items-center justify-center bg-bg-canvas p-6">
        <View className="w-full max-w-[360px] items-center">
          <Text variant="headingSm" className="text-text-primary">Could not load your data</Text>
          <Text variant="bodySm" className="mb-4 mt-1 text-center text-text-secondary">
            {userMessageOf(error)}
          </Text>
          <View className="w-full">
            <Button label="Try again" onPress={refetch} />
          </View>
        </View>
      </View>
    );
  }

  if (isEmpty) {
    return (
      <View className="flex-1 items-center justify-center bg-bg-canvas p-6">
        <View className="w-full max-w-[360px] items-center">
          <Text variant="heading" className="text-text-primary">Nothing tracked yet</Text>
          <Text variant="bodySm" className="mb-5 mt-2 text-center text-text-secondary">
            Log your first activity and the statistics start building. Trends need about
            two weeks, and relationships between metrics need about three.
          </Text>
          <Link href="/track" asChild>
            <View className="w-full">
              <Button label="Log something" onPress={() => undefined} />
            </View>
          </Link>
        </View>
      </View>
    );
  }

  return <>{children}</>;
}
