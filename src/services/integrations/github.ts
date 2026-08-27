import type { ImportContext, IntegrationProvider, NormalisedEntry } from './types';

/** One public event as GitHub returns it, narrowed to what we use. */
export interface GitHubEvent {
  readonly id: string;
  readonly type: string;
  readonly created_at: string;
  readonly payload?: { readonly size?: number; readonly commits?: readonly unknown[] };
}

export interface DailyPushes {
  readonly date: string;
  readonly pushes: number;
  /** Ids that contributed, so the external id is stable across syncs. */
  readonly eventIds: readonly string[];
}

/**
 * GitHub, from public activity only.
 *
 * No OAuth: the public events endpoint needs no credentials, which is what
 * lets this ship and be verified today. Private-repo activity would need a
 * token in Vault and is not implemented — the UI says so rather than
 * pretending the number is complete.
 *
 * GitHub keeps roughly 90 days and 300 events of public activity, so this is
 * recent history, not a full archive.
 */
export const githubProvider: IntegrationProvider<DailyPushes> = {
  id: 'github',
  displayName: 'GitHub',
  description: 'Pushes from your public activity. No sign-in needed; public repositories only.',
  authKind: 'none',
  capabilities: ['learning.pushes'],
  isAvailable: true,

  parse(input: string): readonly DailyPushes[] {
    let events: readonly GitHubEvent[];
    try {
      const parsed: unknown = JSON.parse(input);
      events = Array.isArray(parsed) ? (parsed as GitHubEvent[]) : [];
    } catch {
      return [];
    }
    return aggregatePushes(events);
  },

  normalise(raw: DailyPushes, ctx: ImportContext): NormalisedEntry | { skipped: string } {
    if (!ctx.knownMetricSlugs.has('learning.pushes')) {
      return { skipped: 'learning.pushes is not a known metric' };
    }
    if (raw.pushes <= 0) return { skipped: `No pushes on ${raw.date}` };

    return {
      metricSlug: 'learning.pushes',
      localDate: raw.date,
      occurredAt: `${raw.date}T12:00:00Z`,
      value: raw.pushes,
      // Keyed by day, so a re-sync corrects the count rather than adding to it.
      externalId: `github:pushes:${raw.date}`,
    };
  },
};

/**
 * Pushes per day from a public event feed.
 *
 * Pushes, not commits. The public events API returns only refs on a PushEvent
 * — no payload.size, no commits array — so a commit count cannot be derived
 * from it, and treating each push as one commit would invent precision.
 * Deduplicated by event id, since paged requests can overlap.
 */
export function aggregatePushes(events: readonly GitHubEvent[]): readonly DailyPushes[] {
  const byDate = new Map<string, { pushes: number; eventIds: string[] }>();
  const seen = new Set<string>();

  for (const event of events) {
    if (event.type !== 'PushEvent') continue;
    if (seen.has(event.id)) continue;

    const date = event.created_at?.slice(0, 10);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

    seen.add(event.id);
    const entry = byDate.get(date) ?? { pushes: 0, eventIds: [] };
    entry.pushes += 1;
    entry.eventIds.push(event.id);
    byDate.set(date, entry);
  }

  return [...byDate.entries()]
    .map(([date, v]) => ({ date, pushes: v.pushes, eventIds: v.eventIds }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
