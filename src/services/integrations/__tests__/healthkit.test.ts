import { describe, expect, it } from 'vitest';
import {
  aggregateSamples, healthKitProvider, type HealthSample,
} from '../healthkit';
import type { ImportContext } from '../types';

const ctx: ImportContext = {
  userId: 'u1',
  timeZone: 'Australia/Melbourne',
  knownMetricSlugs: new Set(['wellbeing.steps', 'sleep.duration_s', 'fitness.body_mass_g']),
};

const sample = (over: Partial<HealthSample> = {}): HealthSample => ({
  uuid: 'a', startDate: '2026-08-01T08:00:00Z', endDate: '2026-08-01T08:10:00Z',
  quantity: 500, ...over,
});

describe('aggregateSamples', () => {
  it('sums flow metrics across a day, since a phone records steps in chunks', () => {
    const day = aggregateSamples('steps', [
      sample({ quantity: 500 }),
      sample({ uuid: 'b', quantity: 1200, startDate: '2026-08-01T12:00:00Z' }),
    ]);
    expect(day[0]).toMatchObject({ date: '2026-08-01', value: 1700 });
  });

  it('takes the last reading for body weight, which is a stock not a flow', () => {
    // Summing three weigh-ins would report 240kg.
    const day = aggregateSamples('bodyMass', [
      sample({ quantity: 80_000, startDate: '2026-08-01T07:00:00Z' }),
      sample({ uuid: 'b', quantity: 79_500, startDate: '2026-08-01T20:00:00Z' }),
      sample({ uuid: 'c', quantity: 80_200, startDate: '2026-08-01T12:00:00Z' }),
    ]);
    expect(day[0]?.value).toBe(79_500);
  });

  it('derives sleep from the interval, not a quantity', () => {
    const night = aggregateSamples('sleep', [
      { uuid: 's', startDate: '2026-08-01T22:00:00Z', endDate: '2026-08-02T06:00:00Z' },
    ]);
    expect(night[0]?.value).toBe(8 * 3600);
  });

  it('sums fragmented sleep across one night', () => {
    const night = aggregateSamples('sleep', [
      { uuid: 'a', startDate: '2026-08-01T22:00:00Z', endDate: '2026-08-02T02:00:00Z' },
      { uuid: 'b', startDate: '2026-08-01T02:30:00Z', endDate: '2026-08-01T06:00:00Z' },
    ]);
    // Both start on 1 Aug, so they land on the same day: 4h + 3.5h.
    expect(night[0]?.value).toBe(7.5 * 3600);
  });

  it('produces a day-keyed external id, so a re-sync corrects rather than adds', () => {
    expect(aggregateSamples('steps', [sample()])[0]?.externalId)
      .toBe('healthkit:steps:2026-08-01');
  });

  it('drops zero and malformed samples rather than storing them', () => {
    expect(aggregateSamples('steps', [sample({ quantity: 0 })])).toEqual([]);
    expect(aggregateSamples('steps', [sample({ quantity: -5 })])).toEqual([]);
    expect(aggregateSamples('steps', [sample({ startDate: 'nope' })])).toEqual([]);
  });

  it('returns days in order', () => {
    const days = aggregateSamples('steps', [
      sample({ uuid: 'c', startDate: '2026-08-05T08:00:00Z' }),
      sample({ uuid: 'a', startDate: '2026-08-01T08:00:00Z' }),
    ]);
    expect(days.map((d) => d.date)).toEqual(['2026-08-01', '2026-08-05']);
  });
});

describe('healthkit provider', () => {
  it('defaults to unavailable, which is correct for web, Android and Expo Go', () => {
    expect(healthKitProvider.isAvailable).toBe(false);
    expect(healthKitProvider.authKind).toBe('device-native');
  });

  it('maps a sample onto its metric', () => {
    const [steps] = aggregateSamples('steps', [sample()]);
    expect(healthKitProvider.normalise(steps!, ctx)).toMatchObject({
      metricSlug: 'wellbeing.steps',
      value: 500,
    });
  });

  it('skips a metric the app does not track rather than inventing one', () => {
    const [energy] = aggregateSamples('activeEnergy', [sample()]);
    expect(healthKitProvider.normalise(energy!, ctx))
      .toMatchObject({ skipped: expect.stringContaining('not a tracked metric') });
  });
});
