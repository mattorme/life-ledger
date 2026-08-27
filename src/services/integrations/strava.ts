import type { ImportContext, IntegrationProvider, NormalisedEntry } from './types';

/** One Strava activity, narrowed to the fields we store. */
export interface StravaActivity {
  readonly id: number;
  readonly type: string;
  readonly sport_type?: string;
  readonly start_date_local: string;
  readonly moving_time: number;
  readonly distance: number;
  readonly elapsed_time?: number;
}

export interface NormalisedActivity {
  readonly externalId: string;
  readonly date: string;
  readonly movingSeconds: number;
  readonly distanceMetres: number;
  readonly isCardio: boolean;
}

/** Strava sport types that count as cardio distance rather than a gym session. */
const CARDIO_TYPES = new Set([
  'Run', 'TrailRun', 'Ride', 'GravelRide', 'MountainBikeRide', 'VirtualRide',
  'VirtualRun', 'Swim', 'Walk', 'Hike', 'Rowing', 'Elliptical',
]);

/**
 * Strava.
 *
 * OAuth2 with a confidential client, so the token exchange happens in an Edge
 * Function and the secret never reaches the device. Requires a registered
 * Strava application — without one this provider reports itself unavailable
 * rather than offering a button that cannot work.
 */
export const stravaProvider: IntegrationProvider<NormalisedActivity> = {
  id: 'strava',
  displayName: 'Strava',
  description: 'Runs, rides and swims with duration and distance.',
  authKind: 'oauth2',
  capabilities: ['fitness.workouts', 'fitness.cardio_distance_m', 'fitness.cardio_duration_s'],
  // Flipped on once STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET are configured;
  // the settings screen reads this rather than guessing.
  isAvailable: false,

  parse(input: string): readonly NormalisedActivity[] {
    let activities: readonly StravaActivity[];
    try {
      const parsed: unknown = JSON.parse(input);
      activities = Array.isArray(parsed) ? (parsed as StravaActivity[]) : [];
    } catch {
      return [];
    }
    return normaliseActivities(activities);
  },

  normalise(raw: NormalisedActivity, ctx: ImportContext): NormalisedEntry | { skipped: string } {
    if (!ctx.knownMetricSlugs.has('fitness.cardio_distance_m')) {
      return { skipped: 'fitness.cardio_distance_m is not a known metric' };
    }
    if (!raw.isCardio) return { skipped: `${raw.externalId}: not a cardio activity` };
    if (raw.distanceMetres <= 0) return { skipped: `${raw.externalId}: no distance recorded` };

    return {
      metricSlug: 'fitness.cardio_distance_m',
      localDate: raw.date,
      occurredAt: `${raw.date}T12:00:00Z`,
      value: raw.distanceMetres,
      externalId: raw.externalId,
    };
  },
};

/**
 * Activities to a normalised shape.
 *
 * `start_date_local` is already in the athlete's own timezone, which is
 * exactly the local date this app stores — using `start_date` (UTC) would put
 * an evening run on the wrong day for anyone east of Greenwich.
 */
export function normaliseActivities(
  activities: readonly StravaActivity[],
): readonly NormalisedActivity[] {
  const seen = new Set<number>();
  const out: NormalisedActivity[] = [];

  for (const activity of activities) {
    if (typeof activity.id !== 'number' || seen.has(activity.id)) continue;
    const date = activity.start_date_local?.slice(0, 10);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

    seen.add(activity.id);
    const sport = activity.sport_type ?? activity.type;

    out.push({
      externalId: `strava:${activity.id}`,
      date,
      movingSeconds: Math.max(0, Math.round(activity.moving_time ?? 0)),
      distanceMetres: Math.max(0, Math.round(activity.distance ?? 0)),
      isCardio: CARDIO_TYPES.has(sport),
    });
  }

  return out.sort((a, b) => a.date.localeCompare(b.date));
}
