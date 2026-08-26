import { csvProvider } from './csv';
import type { IntegrationProvider, ProviderId } from './types';

interface PlannedProvider {
  readonly id: ProviderId;
  readonly displayName: string;
  readonly description: string;
  readonly authKind: 'oauth2' | 'device-native' | 'api-key';
}

/**
 * Providers that are designed but not implemented. Listed honestly in the UI
 * as unavailable rather than shown as buttons that do nothing.
 */
export const PLANNED_PROVIDERS: readonly PlannedProvider[] = [
  { id: 'apple-health', displayName: 'Apple Health', authKind: 'device-native',
    description: 'Sleep, steps and workouts from HealthKit. Runs on device.' },
  { id: 'health-connect', displayName: 'Health Connect', authKind: 'device-native',
    description: 'The Android equivalent of Apple Health.' },
  { id: 'strava', displayName: 'Strava', authKind: 'oauth2',
    description: 'Runs and rides with distance and duration.' },
  { id: 'github', displayName: 'GitHub', authKind: 'oauth2',
    description: 'Commits and pull requests as a proxy for coding time.' },
];

 
export const AVAILABLE_PROVIDERS: readonly IntegrationProvider<any>[] = [csvProvider];

export const providerById = (id: ProviderId) =>
  AVAILABLE_PROVIDERS.find((p) => p.id === id) ?? null;
