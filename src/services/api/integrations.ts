import { supabase } from '@/services/supabase/client';
import { AppError } from '@/lib/errors';

export interface GitHubSyncResult {
  readonly username: string;
  readonly eventsRead: number;
  readonly daysWithPushes: number;
  readonly totalPushes: number;
  readonly note: string;
}

/**
 * Runs the GitHub sync. The Edge Function uses the caller's JWT, so it can
 * only write to their own rows. See docs/02-architecture.md §8.
 */
export async function syncGitHub(username: string): Promise<GitHubSyncResult> {
  const { data, error } = await supabase.functions.invoke('sync-github', {
    body: { username },
  });

  if (error) throw new AppError('unexpected', 'Could not reach GitHub.', error);
  if (!data?.ok) {
    throw new AppError(
      data?.error?.code === 'not_found' ? 'not_found' : 'validation',
      data?.error?.message ?? 'Sync failed.',
      data?.error,
    );
  }
  return data.data as GitHubSyncResult;
}

export interface StravaStatus {
  readonly configured: boolean;
  readonly clientId: string | null;
}

/** Whether a Strava app is configured on the server, so the UI can say why not. */
export async function stravaStatus(): Promise<StravaStatus> {
  const { data, error } = await supabase.functions.invoke('strava-oauth', {
    body: { action: 'status' },
  });
  if (error || !data?.ok) return { configured: false, clientId: null };
  return data.data as StravaStatus;
}

/** Exchanges an authorisation code. The secret stays server-side. */
export async function exchangeStravaCode(code: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke('strava-oauth', {
    body: { action: 'exchange', code },
  });
  if (error) throw new AppError('unexpected', 'Could not reach Strava.', error);
  if (!data?.ok) {
    throw new AppError('validation', data?.error?.message ?? 'Strava rejected that.', data?.error);
  }
}

export interface StravaSyncResult {
  readonly activitiesRead: number;
  readonly stored: number;
}

export async function syncStrava(): Promise<StravaSyncResult> {
  const { data, error } = await supabase.functions.invoke('strava-oauth', {
    body: { action: 'sync' },
  });
  if (error) throw new AppError('unexpected', 'Could not reach Strava.', error);
  if (!data?.ok) {
    throw new AppError('validation', data?.error?.message ?? 'Sync failed.', data?.error);
  }
  return data.data as StravaSyncResult;
}
