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
