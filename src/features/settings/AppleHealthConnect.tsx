import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/services/queryKeys';
import { applyImport } from '@/services/api/imports';
import {
  checkAvailability, readSamples, requestHealthPermission, type HealthAvailability,
} from '@/services/healthkit-bridge';
import { aggregateSamples, healthKitProvider, type HealthMetric } from '@/services/integrations/healthkit';
import { METRICS } from '@/analytics/registry';
import { deviceTimeZone } from '@/lib/timezone';
import { userMessageOf } from '@/lib/errors';
import type { NormalisedEntry } from '@/services/integrations/types';

const METRICS_TO_READ: readonly HealthMetric[] = ['steps', 'sleep', 'bodyMass', 'activeEnergy'];
const LOOKBACK_DAYS = 90;

export function AppleHealthConnect() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const [availability, setAvailability] = useState<HealthAvailability | null>(null);

  useEffect(() => {
    void checkAvailability().then(setAvailability);
  }, []);

  const sync = useMutation({
    mutationFn: async (): Promise<{ stored: number; skipped: number }> => {
      if (!userId) throw new Error('Not signed in');

      const granted = await requestHealthPermission(METRICS_TO_READ);
      if (!granted) throw new Error('Health access was not granted.');

      const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000);
      const context = {
        userId,
        timeZone: deviceTimeZone(),
        knownMetricSlugs: new Set(Object.keys(METRICS)),
      };

      const entries: NormalisedEntry[] = [];
      let skipped = 0;

      for (const metric of METRICS_TO_READ) {
        // Aggregation runs through the tested provider, not here.
        for (const day of aggregateSamples(metric, await readSamples(metric, since))) {
          const result = healthKitProvider.normalise(day, context);
          if ('skipped' in result) skipped += 1;
          else entries.push(result);
        }
      }

      const outcome = await applyImport(userId, entries);
      return { stored: outcome.applied, skipped: skipped + outcome.skipped };
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.metrics }),
  });

  const footnote =
    'Read on device and written straight to your own rows. No health data passes through a ' +
    'third party. HealthKit is a native framework, so this needs a development build.';

  if (availability && !availability.available) {
    return (
      <Panel title="Apple Health" footnote={footnote}>
        <Text variant="bodySm" className="text-text-secondary">{availability.reason}</Text>
        <Text variant="micro" className="mt-2 font-mono text-text-tertiary">
          npx expo prebuild --platform ios &amp;&amp; npx expo run:ios
        </Text>
      </Panel>
    );
  }

  return (
    <Panel title="Apple Health" footnote={footnote}>
      <Text variant="bodySm" className="mb-3 text-text-secondary">
        Import steps, sleep, body weight and active energy from the last {LOOKBACK_DAYS} days.
      </Text>

      {sync.isError && (
        <Text variant="caption" className="mb-2 text-semantic-negative">
          {userMessageOf(sync.error)}
        </Text>
      )}

      {sync.isSuccess && sync.data && (
        <View className="mb-2">
          <Text variant="caption" className="text-semantic-positive">
            Imported {sync.data.stored} days.
          </Text>
          {sync.data.skipped > 0 && (
            <Text variant="micro" className="text-text-tertiary">
              {sync.data.skipped} skipped — metrics this app does not track.
            </Text>
          )}
        </View>
      )}

      <Button label="Import from Health" onPress={() => sync.mutate()} loading={sync.isPending} />
    </Panel>
  );
}
