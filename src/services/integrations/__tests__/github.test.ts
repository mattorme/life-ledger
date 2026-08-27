import { describe, expect, it } from 'vitest';
import { aggregatePushes, githubProvider, type GitHubEvent } from '../github';
import type { ImportContext } from '../types';

const ctx: ImportContext = {
  userId: 'u1',
  timeZone: 'Australia/Melbourne',
  knownMetricSlugs: new Set(['learning.pushes']),
};

/**
 * Shaped like the real payload: refs only, no size and no commits array.
 * That is why this measures pushes rather than commits.
 */
const push = (date: string, id: string): GitHubEvent => ({
  id,
  type: 'PushEvent',
  created_at: `${date}T09:12:00Z`,
  payload: { ref: 'refs/heads/master' } as never,
});

describe('aggregatePushes', () => {
  it('counts pushes per day', () => {
    expect(aggregatePushes([push('2026-08-01', 'a'), push('2026-08-01', 'b')]))
      .toEqual([{ date: '2026-08-01', pushes: 2, eventIds: ['a', 'b'] }]);
  });

  it('works on the real payload shape, which carries no commit count', () => {
    // The bug this exists for: the old code read payload.size, which GitHub
    // no longer sends, and silently produced zero for every push.
    const real: GitHubEvent = {
      id: 'real', type: 'PushEvent', created_at: '2026-08-26T22:08:39Z',
      payload: { ref: 'refs/heads/master', head: 'abc', before: 'def' } as never,
    };
    expect(aggregatePushes([real])).toEqual([
      { date: '2026-08-26', pushes: 1, eventIds: ['real'] },
    ]);
  });

  it('deduplicates by event id, since paged requests overlap', () => {
    expect(aggregatePushes([push('2026-08-01', 'a'), push('2026-08-01', 'a')])[0]?.pushes).toBe(1);
  });

  it('ignores events that are not pushes', () => {
    const events: GitHubEvent[] = [
      push('2026-08-01', 'a'),
      { id: 'x', type: 'WatchEvent', created_at: '2026-08-01T10:00:00Z' },
      { id: 'y', type: 'IssuesEvent', created_at: '2026-08-01T11:00:00Z' },
    ];
    expect(aggregatePushes(events)[0]?.pushes).toBe(1);
  });

  it('returns days in order', () => {
    const days = aggregatePushes([
      push('2026-08-05', 'c'), push('2026-08-01', 'a'), push('2026-08-03', 'b'),
    ]);
    expect(days.map((d) => d.date)).toEqual(['2026-08-01', '2026-08-03', '2026-08-05']);
  });

  it('ignores malformed events rather than throwing', () => {
    const bad = [{ id: 'a', type: 'PushEvent', created_at: 'not-a-date' }] as GitHubEvent[];
    expect(aggregatePushes(bad)).toEqual([]);
  });
});

describe('github provider', () => {
  it('parses a raw event feed', () => {
    expect(githubProvider.parse(JSON.stringify([push('2026-08-01', 'a')]), ctx))
      .toEqual([{ date: '2026-08-01', pushes: 1, eventIds: ['a'] }]);
  });

  it('returns nothing for malformed input rather than throwing', () => {
    expect(githubProvider.parse('not json', ctx)).toEqual([]);
    expect(githubProvider.parse('{"message":"Not Found"}', ctx)).toEqual([]);
  });

  it('produces a day-keyed external id, so a re-sync corrects rather than adds', () => {
    expect(githubProvider.normalise({ date: '2026-08-01', pushes: 4, eventIds: ['a'] }, ctx))
      .toMatchObject({
        metricSlug: 'learning.pushes',
        value: 4,
        externalId: 'github:pushes:2026-08-01',
      });
  });

  it('skips a day with nothing on it', () => {
    expect(githubProvider.normalise({ date: '2026-08-01', pushes: 0, eventIds: [] }, ctx))
      .toEqual({ skipped: 'No pushes on 2026-08-01' });
  });
});
