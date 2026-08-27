import { csvProvider } from './csv';
import { githubProvider } from './github';
import { healthKitProvider } from './healthkit';
import { stravaProvider } from './strava';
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
  { id: 'health-connect', displayName: 'Health Connect', authKind: 'device-native',
    description: 'The Android equivalent of Apple Health.' },
];

 
export const AVAILABLE_PROVIDERS: readonly IntegrationProvider<any>[] = [
  csvProvider,
  githubProvider,
];

/**
 * Built, but gated on something outside the app: Strava needs a registered
 * application, Apple Health needs a development build. Each panel says which,
 * rather than showing a button that cannot work.
 */
export const CONDITIONAL_PROVIDERS: readonly IntegrationProvider<any>[] = [
  stravaProvider,
  healthKitProvider,
];

export const providerById = (id: ProviderId) =>
  AVAILABLE_PROVIDERS.find((p) => p.id === id) ?? null;
