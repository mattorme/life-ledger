import type { ImportContext, IntegrationProvider, NormalisedEntry } from './types';

/** A HealthKit sample, narrowed to what we store. */
export interface HealthSample {
  readonly uuid: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly quantity?: number;
}

export type HealthMetric = 'steps' | 'sleep' | 'bodyMass' | 'activeEnergy';

export interface NormalisedHealthSample {
  readonly metric: HealthMetric;
  readonly date: string;
  readonly value: number;
  readonly externalId: string;
}

const METRIC_SLUGS: Readonly<Record<HealthMetric, string>> = {
  steps: 'wellbeing.steps',
  sleep: 'sleep.duration_s',
  bodyMass: 'fitness.body_mass_g',
  activeEnergy: 'fitness.active_energy_kcal',
};

/**
 * Apple Health.
 *
 * HealthKit is a native framework with no JavaScript equivalent, so this
 * needs a development build — it cannot run in Expo Go. The provider reports
 * itself unavailable there rather than failing at the point of use.
 *
 * Data is read on device and written straight to the user's own rows. Nothing
 * health-related passes through a third party.
 */
export const healthKitProvider: IntegrationProvider<NormalisedHealthSample> = {
  id: 'apple-health',
  displayName: 'Apple Health',
  description: 'Steps, sleep, body weight and active energy. Reads on device; needs a development build.',
  authKind: 'device-native',
  capabilities: Object.values(METRIC_SLUGS),
  // Resolved at runtime by isHealthKitAvailable(); false is the safe default
  // for web, Android and Expo Go.
  isAvailable: false,

  parse(input: string): readonly NormalisedHealthSample[] {
    try {
      const parsed: unknown = JSON.parse(input);
      return Array.isArray(parsed) ? (parsed as NormalisedHealthSample[]) : [];
    } catch {
      return [];
    }
  },

  normalise(raw: NormalisedHealthSample, ctx: ImportContext): NormalisedEntry | { skipped: string } {
    const slug = METRIC_SLUGS[raw.metric];
    if (!slug || !ctx.knownMetricSlugs.has(slug)) {
      return { skipped: `${raw.metric} is not a tracked metric` };
    }
    if (!Number.isFinite(raw.value) || raw.value < 0) {
      return { skipped: `${raw.externalId}: no usable value` };
    }

    return {
      metricSlug: slug,
      localDate: raw.date,
      occurredAt: `${raw.date}T12:00:00Z`,
      value: raw.value,
      externalId: raw.externalId,
    };
  },
};

/**
 * Daily totals from raw samples.
 *
 * HealthKit returns many samples per day — a phone records steps in dozens of
 * chunks. Body weight is the exception: it is a stock, so the LAST reading of
 * a day is the value, and summing it would be nonsense.
 */
export function aggregateSamples(
  metric: HealthMetric,
  samples: readonly HealthSample[],
): readonly NormalisedHealthSample[] {
  const byDate = new Map<string, { value: number; last: number; lastAt: string }>();

  for (const sample of samples) {
    const date = sample.startDate?.slice(0, 10);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

    const raw = metric === 'sleep'
      // Sleep comes as intervals, not quantities.
      ? Math.max(0, (Date.parse(sample.endDate) - Date.parse(sample.startDate)) / 1000)
      : (sample.quantity ?? 0);

    if (!Number.isFinite(raw) || raw < 0) continue;

    const entry = byDate.get(date) ?? { value: 0, last: 0, lastAt: '' };
    entry.value += raw;
    if (sample.startDate > entry.lastAt) {
      entry.last = raw;
      entry.lastAt = sample.startDate;
    }
    byDate.set(date, entry);
  }

  const isStock = metric === 'bodyMass';

  return [...byDate.entries()]
    .map(([date, v]) => ({
      metric,
      date,
      value: isStock ? v.last : v.value,
      externalId: `healthkit:${metric}:${date}`,
    }))
    .filter((s) => s.value > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}
