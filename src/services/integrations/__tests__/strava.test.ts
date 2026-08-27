import { describe, expect, it } from 'vitest';
import { normaliseActivities, stravaProvider, type StravaActivity } from '../strava';
import type { ImportContext } from '../types';

const ctx: ImportContext = {
  userId: 'u1',
  timeZone: 'Australia/Melbourne',
  knownMetricSlugs: new Set(['fitness.cardio_distance_m']),
};

const activity = (over: Partial<StravaActivity> = {}): StravaActivity => ({
  id: 1, type: 'Run', start_date_local: '2026-08-01T18:30:00Z',
  moving_time: 1800, distance: 5000, ...over,
});

describe('normaliseActivities', () => {
  it('uses the athlete local date, not UTC', () => {
    // An 18:30 run in Melbourne is 08:30 UTC the same day, but a 23:00 run
    // would be the NEXT day in UTC. start_date_local is already correct.
    const late = activity({ start_date_local: '2026-08-01T23:30:00Z' });
    expect(normaliseActivities([late])[0]?.date).toBe('2026-08-01');
  });

  it('prefers sport_type over the legacy type field', () => {
    const ride = activity({ type: 'Ride', sport_type: 'GravelRide' });
    expect(normaliseActivities([ride])[0]?.isCardio).toBe(true);
  });

  it('marks a gym session as not cardio', () => {
    expect(normaliseActivities([activity({ type: 'WeightTraining' })])[0]?.isCardio).toBe(false);
  });

  it('deduplicates by activity id', () => {
    expect(normaliseActivities([activity(), activity()])).toHaveLength(1);
  });

  it('rounds distance and duration to whole units', () => {
    const messy = activity({ distance: 5000.7, moving_time: 1800.4 });
    expect(normaliseActivities([messy])[0]).toMatchObject({
      distanceMetres: 5001, movingSeconds: 1800,
    });
  });

  it('never produces a negative value', () => {
    const bad = activity({ distance: -100, moving_time: -5 });
    expect(normaliseActivities([bad])[0]).toMatchObject({ distanceMetres: 0, movingSeconds: 0 });
  });

  it('skips malformed entries rather than throwing', () => {
    const bad = [{ id: 'x', start_date_local: 'nope' }] as unknown as StravaActivity[];
    expect(normaliseActivities(bad)).toEqual([]);
  });

  it('returns activities in date order', () => {
    const dates = normaliseActivities([
      activity({ id: 3, start_date_local: '2026-08-05T08:00:00Z' }),
      activity({ id: 1, start_date_local: '2026-08-01T08:00:00Z' }),
    ]).map((a) => a.date);
    expect(dates).toEqual(['2026-08-01', '2026-08-05']);
  });
});

describe('strava provider', () => {
  it('reports itself unavailable until credentials are configured', () => {
    // The settings screen reads this rather than offering a dead button.
    expect(stravaProvider.isAvailable).toBe(false);
    expect(stravaProvider.authKind).toBe('oauth2');
  });

  it('produces a stable external id so a re-sync corrects rather than adds', () => {
    const [normalised] = normaliseActivities([activity({ id: 42 })]);
    expect(stravaProvider.normalise(normalised!, ctx)).toMatchObject({
      metricSlug: 'fitness.cardio_distance_m',
      value: 5000,
      externalId: 'strava:42',
    });
  });

  it('skips non-cardio and distance-less activities', () => {
    const [gym] = normaliseActivities([activity({ id: 7, type: 'WeightTraining' })]);
    expect(stravaProvider.normalise(gym!, ctx)).toMatchObject({ skipped: expect.any(String) });

    const [noDistance] = normaliseActivities([activity({ id: 8, distance: 0 })]);
    expect(stravaProvider.normalise(noDistance!, ctx)).toMatchObject({ skipped: expect.any(String) });
  });

  it('parses a raw activity feed', () => {
    expect(stravaProvider.parse(JSON.stringify([activity()]), ctx)).toHaveLength(1);
    expect(stravaProvider.parse('not json', ctx)).toEqual([]);
  });
});
