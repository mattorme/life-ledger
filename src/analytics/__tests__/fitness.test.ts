import { describe, expect, it } from 'vitest';
import {
  estimateBoth, estimateOneRepMax, findPersonalRecords, muscleGroupFrequency,
  trainingVolumeG, workingSets, type WorkoutSet,
} from '../domain/fitness';

const set = (over: Partial<WorkoutSet> = {}): WorkoutSet => ({
  exerciseSlug: 'back-squat', reps: 5, loadG: 100_000, isWarmup: false,
  date: '2026-08-01', ...over,
});

describe('training volume', () => {
  it('is reps times load, summed', () => {
    expect(trainingVolumeG([set({ reps: 5, loadG: 100_000 })])).toBe(500_000);
    expect(trainingVolumeG([set(), set()])).toBe(1_000_000);
  });

  it('excludes warm-ups, which represent no work', () => {
    expect(trainingVolumeG([set(), set({ isWarmup: true, loadG: 60_000 })])).toBe(500_000);
    expect(workingSets([set({ isWarmup: true })])).toHaveLength(0);
  });

  it('ignores incomplete sets rather than counting them as zero', () => {
    expect(trainingVolumeG([set({ reps: 0 }), set({ loadG: 0 })])).toBe(0);
  });
});

describe('estimated one-rep max', () => {
  it('returns the load itself for a single', () => {
    expect(estimateOneRepMax(140_000, 1)).toBe(140_000);
  });

  it('matches the Epley formula', () => {
    // 100kg x 5 -> 100 * (1 + 5/30) = 116.67kg
    expect(estimateOneRepMax(100_000, 5, 'epley')).toBe(116_667);
  });

  it('matches the Brzycki formula', () => {
    // 100kg x 5 -> 100 / (1.0278 - 0.0278*5) = 100 / 0.8888 = 112.51kg
    expect(estimateOneRepMax(100_000, 5, 'brzycki')).toBe(112_511);
  });

  it('refuses beyond 10 reps, where the estimate measures endurance', () => {
    expect(estimateOneRepMax(60_000, 11)).toBeNull();
    expect(estimateOneRepMax(60_000, 10)).not.toBeNull();
  });

  it('refuses nonsense input rather than returning a number', () => {
    expect(estimateOneRepMax(0, 5)).toBeNull();
    expect(estimateOneRepMax(100_000, 0)).toBeNull();
    expect(estimateOneRepMax(-100, 5)).toBeNull();
  });

  it('reports a range spanning both formulas, never a single figure', () => {
    const estimate = estimateBoth(100_000, 5);
    expect(estimate?.range).toEqual([112_511, 116_667]);
    expect(estimate?.midpoint).toBe(114_589);
  });

  it('shows the widest spread at low reps and near-agreement around ten', () => {
    // The formulas cross over: they are furthest apart at 3 reps and
    // effectively identical at 10, which is why a boolean flag is the wrong
    // shape and a range is the right one.
    const atThree = estimateBoth(100_000, 3);
    const atTen = estimateBoth(100_000, 10);
    expect(atThree?.spread).toBeGreaterThan(0.03);
    expect(atTen?.spread).toBeLessThan(0.005);
  });

  it('collapses the range to the load itself for a single', () => {
    const estimate = estimateBoth(140_000, 1);
    expect(estimate?.range).toEqual([140_000, 140_000]);
    expect(estimate?.spread).toBe(0);
  });
});

describe('personal records', () => {
  const history = (entries: readonly Partial<WorkoutSet>[]) =>
    findPersonalRecords(entries.map((e) => set(e)));

  it('does not call the first ever set a record', () => {
    expect(history([{ loadG: 100_000, date: '2026-01-01' }])).toHaveLength(0);
  });

  it('reports a heavier lift as a load record', () => {
    const records = history([
      { loadG: 100_000, date: '2026-01-01' },
      { loadG: 105_000, date: '2026-02-01' },
    ]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ kind: 'load', loadG: 105_000 });
  });

  it('ignores a lighter lift', () => {
    expect(history([
      { loadG: 100_000, date: '2026-01-01' },
      { loadG: 95_000, date: '2026-02-01' },
    ])).toHaveLength(0);
  });

  it('separates a rep-max record from a load record', () => {
    // Heaviest ever is 120 at 3 reps; 105 at 8 reps is a rep-max PR only.
    const records = history([
      { loadG: 100_000, reps: 8, date: '2026-01-01' },
      { loadG: 120_000, reps: 3, date: '2026-02-01' },
      { loadG: 105_000, reps: 8, date: '2026-03-01' },
    ]);
    expect(records.map((r) => r.kind)).toEqual(['load', 'rep_max']);
  });

  it('keeps records per exercise', () => {
    const records = history([
      { exerciseSlug: 'back-squat', loadG: 100_000, date: '2026-01-01' },
      { exerciseSlug: 'deadlift', loadG: 90_000, date: '2026-01-01' },
      { exerciseSlug: 'deadlift', loadG: 95_000, date: '2026-02-01' },
    ]);
    expect(records).toHaveLength(1);
    expect(records[0]?.exerciseSlug).toBe('deadlift');
  });

  it('excludes warm-ups from records', () => {
    expect(history([
      { loadG: 100_000, date: '2026-01-01' },
      { loadG: 200_000, date: '2026-02-01', isWarmup: true },
    ])).toHaveLength(0);
  });
});

describe('muscle group frequency', () => {
  const muscleOf = (slug: string) =>
    ({ 'back-squat': 'quadriceps', deadlift: 'hamstrings' })[slug] ?? null;

  it('counts distinct sessions and total sets per muscle', () => {
    const result = muscleGroupFrequency([
      set({ exerciseSlug: 'back-squat', date: '2026-01-01' }),
      set({ exerciseSlug: 'back-squat', date: '2026-01-01' }),
      set({ exerciseSlug: 'back-squat', date: '2026-01-03' }),
      set({ exerciseSlug: 'deadlift', date: '2026-01-03' }),
    ], muscleOf);

    expect(result[0]).toMatchObject({ muscle: 'quadriceps', sessions: 2, sets: 3 });
    expect(result[1]).toMatchObject({ muscle: 'hamstrings', sessions: 1, sets: 1 });
  });

  it('skips exercises with no mapped muscle rather than inventing one', () => {
    expect(muscleGroupFrequency([set({ exerciseSlug: 'unknown' })], muscleOf)).toHaveLength(0);
  });
});
