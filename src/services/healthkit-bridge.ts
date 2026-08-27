import { Platform } from 'react-native';
import type { HealthMetric, HealthSample } from '@/services/integrations/healthkit';

/**
 * The native side of Apple Health.
 *
 * HealthKit has no JavaScript equivalent, so this needs a development build —
 * it cannot work in Expo Go. The module is imported dynamically and every
 * failure is caught, so the app degrades to "unavailable" rather than
 * crashing on a platform that does not have it.
 */

export type HealthAvailability =
  | { readonly available: true }
  | { readonly available: false; readonly reason: string };

// deno-lint-ignore-file
type HealthKitModule = {
  isHealthDataAvailable: () => Promise<boolean>;
  requestAuthorization: (read: readonly string[]) => Promise<boolean>;
  queryQuantitySamples: (
    identifier: string,
    options: { from: Date; to: Date },
  ) => Promise<readonly { uuid: string; startDate: Date; endDate: Date; quantity: number }[]>;
  queryCategorySamples: (
    identifier: string,
    options: { from: Date; to: Date },
  ) => Promise<readonly { uuid: string; startDate: Date; endDate: Date }[]>;
};

const IDENTIFIERS: Readonly<Record<HealthMetric, string>> = {
  steps: 'HKQuantityTypeIdentifierStepCount',
  bodyMass: 'HKQuantityTypeIdentifierBodyMass',
  activeEnergy: 'HKQuantityTypeIdentifierActiveEnergyBurned',
  sleep: 'HKCategoryTypeIdentifierSleepAnalysis',
};

let cached: HealthKitModule | null | undefined;

async function loadModule(): Promise<HealthKitModule | null> {
  if (cached !== undefined) return cached;

  if (Platform.OS !== 'ios') {
    cached = null;
    return null;
  }

  try {
    // Dynamic so Metro does not resolve it on web or Android, and so a
    // missing native module is a caught error rather than a boot crash.
    const module = (await import('@kingstinct/react-native-healthkit')) as unknown as
      { default?: HealthKitModule } & HealthKitModule;
    cached = module.default ?? module;
    return cached;
  } catch {
    cached = null;
    return null;
  }
}

export async function checkAvailability(): Promise<HealthAvailability> {
  if (Platform.OS === 'web') {
    return { available: false, reason: 'Apple Health is an iOS feature.' };
  }
  if (Platform.OS === 'android') {
    return { available: false, reason: 'Use Health Connect on Android.' };
  }

  const module = await loadModule();
  if (!module) {
    return {
      available: false,
      reason: 'Needs a development build — HealthKit cannot run in Expo Go.',
    };
  }

  try {
    const supported = await module.isHealthDataAvailable();
    return supported
      ? { available: true }
      : { available: false, reason: 'This device has no Health data.' };
  } catch {
    return { available: false, reason: 'Health data could not be reached.' };
  }
}

export async function requestHealthPermission(metrics: readonly HealthMetric[]): Promise<boolean> {
  const module = await loadModule();
  if (!module) return false;
  try {
    return await module.requestAuthorization(metrics.map((m) => IDENTIFIERS[m]));
  } catch {
    return false;
  }
}

/** Raw samples for one metric. Aggregation happens in the tested provider. */
export async function readSamples(
  metric: HealthMetric,
  since: Date,
): Promise<readonly HealthSample[]> {
  const module = await loadModule();
  if (!module) return [];

  const options = { from: since, to: new Date() };

  try {
    if (metric === 'sleep') {
      const samples = await module.queryCategorySamples(IDENTIFIERS[metric], options);
      return samples.map((s) => ({
        uuid: s.uuid,
        startDate: s.startDate.toISOString(),
        endDate: s.endDate.toISOString(),
      }));
    }

    const samples = await module.queryQuantitySamples(IDENTIFIERS[metric], options);
    return samples.map((s) => ({
      uuid: s.uuid,
      startDate: s.startDate.toISOString(),
      endDate: s.endDate.toISOString(),
      // Body mass arrives in kilograms; the app stores grams.
      quantity: metric === 'bodyMass' ? Math.round(s.quantity * 1000) : s.quantity,
    }));
  } catch {
    return [];
  }
}
