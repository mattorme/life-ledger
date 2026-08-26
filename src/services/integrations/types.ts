import type { LocalDate } from '@/lib/date';

export type ProviderId = 'csv' | 'apple-health' | 'health-connect' | 'strava' | 'github';
export type AuthKind = 'none' | 'oauth2' | 'device-native' | 'api-key';

/** One normalised observation, ready to become a measurement. */
export interface NormalisedEntry {
  readonly metricSlug: string;
  readonly localDate: LocalDate;
  readonly occurredAt: string;
  readonly value: number;
  /** Stable per provider. Makes a re-sync an upsert rather than a duplicate. */
  readonly externalId: string;
}

export interface SyncResult {
  readonly fetched: number;
  readonly applied: number;
  readonly skipped: number;
  readonly errors: readonly string[];
}

export interface ImportContext {
  readonly userId: string;
  readonly timeZone: string;
  /** Slugs the app knows about; anything else is skipped, not invented. */
  readonly knownMetricSlugs: ReadonlySet<string>;
}

/**
 * Every provider implements this. Device-native providers run on device;
 * OAuth providers run in Edge Functions with tokens in Vault, never on the
 * client. See docs/02-architecture.md §8.
 */
export interface IntegrationProvider<TRaw> {
  readonly id: ProviderId;
  readonly displayName: string;
  readonly description: string;
  readonly authKind: AuthKind;
  /** Metric slugs this provider can supply. */
  readonly capabilities: readonly string[];
  /** False until implemented — the UI lists these as not yet available. */
  readonly isAvailable: boolean;

  parse(input: string, ctx: ImportContext): readonly TRaw[];
  normalise(raw: TRaw, ctx: ImportContext): NormalisedEntry | { readonly skipped: string };
}
