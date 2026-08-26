/**
 * Strength analytics. Pure functions over sets — no I/O, no React.
 * See docs/04-analytics-engine.md §3.
 */

export interface WorkoutSet {
  readonly exerciseSlug: string;
  readonly reps: number;
  readonly loadG: number;
  readonly isWarmup: boolean;
  readonly date: string;
}

/** Warm-ups are excluded: they inflate volume without representing work. */
export const workingSets = (sets: readonly WorkoutSet[]): readonly WorkoutSet[] =>
  sets.filter((s) => !s.isWarmup && s.reps > 0 && s.loadG > 0);

export const trainingVolumeG = (sets: readonly WorkoutSet[]): number =>
  workingSets(sets).reduce((total, s) => total + s.reps * s.loadG, 0);

export type OneRepMaxFormula = 'epley' | 'brzycki';

/**
 * Estimated one-rep max.
 *
 * Both formulas are shown when they disagree materially, because neither is
 * authoritative — they are models fitted to populations, not measurements of
 * this person. Above about 10 reps both degrade badly, so we refuse rather
 * than return a confident number.
 */
export function estimateOneRepMax(
  loadG: number,
  reps: number,
  formula: OneRepMaxFormula = 'epley',
): number | null {
  if (loadG <= 0 || reps <= 0) return null;
  if (reps === 1) return loadG;
  // Beyond 10 reps the estimate is dominated by endurance, not strength.
  if (reps > 10) return null;

  if (formula === 'brzycki') {
    const denominator = 1.0278 - 0.0278 * reps;
    return denominator <= 0 ? null : Math.round(loadG / denominator);
  }
  return Math.round(loadG * (1 + reps / 30));
}

export interface OneRepMaxEstimate {
  readonly epley: number;
  readonly brzycki: number;
  /** [lower, upper] in grams — what to display. */
  readonly range: readonly [number, number];
  /** Midpoint, for charting a single series. */
  readonly midpoint: number;
  /** Relative gap between the formulas, 0–1. */
  readonly spread: number;
}

/**
 * Both formulas, reported as a range.
 *
 * Epley and Brzycki disagree by up to ~4% at low reps and converge near ten,
 * so neither is the answer and a single figure implies precision that does
 * not exist. Showing the interval is the honest rendering — an estimated 1RM
 * is a model output, not a measurement.
 */
export function estimateBoth(loadG: number, reps: number): OneRepMaxEstimate | null {
  const epley = estimateOneRepMax(loadG, reps, 'epley');
  const brzycki = estimateOneRepMax(loadG, reps, 'brzycki');
  if (epley === null || brzycki === null) return null;

  const lower = Math.min(epley, brzycki);
  const upper = Math.max(epley, brzycki);

  return {
    epley,
    brzycki,
    range: [lower, upper],
    midpoint: Math.round((lower + upper) / 2),
    spread: upper === 0 ? 0 : (upper - lower) / upper,
  };
}

export type PersonalRecordKind = 'load' | 'rep_max' | 'volume';

export interface PersonalRecord {
  readonly exerciseSlug: string;
  readonly kind: PersonalRecordKind;
  readonly reps: number;
  readonly loadG: number;
  readonly date: string;
}

/**
 * A true load PR (heaviest ever, any reps) is a different claim from a rep-max
 * PR (heaviest at this rep count). Conflating them means every session
 * produces a "record", which makes the word meaningless.
 */
export function findPersonalRecords(sets: readonly WorkoutSet[]): readonly PersonalRecord[] {
  const working = [...workingSets(sets)].sort((a, b) => a.date.localeCompare(b.date));

  const heaviestByExercise = new Map<string, number>();
  const heaviestByRepCount = new Map<string, number>();
  const records: PersonalRecord[] = [];

  for (const set of working) {
    const loadKey = set.exerciseSlug;
    const repKey = `${set.exerciseSlug}:${set.reps}`;

    const previousBest = heaviestByExercise.get(loadKey);
    if (previousBest === undefined || set.loadG > previousBest) {
      heaviestByExercise.set(loadKey, set.loadG);
      // Not a record on the very first attempt — there was nothing to beat.
      if (previousBest !== undefined) {
        records.push({ ...set, kind: 'load' });
      }
    }

    const previousRepBest = heaviestByRepCount.get(repKey);
    if (previousRepBest === undefined || set.loadG > previousRepBest) {
      heaviestByRepCount.set(repKey, set.loadG);
      if (previousRepBest !== undefined && set.loadG <= (heaviestByExercise.get(loadKey) ?? 0)) {
        // Only report a rep-max PR when it is not already reported as a load PR.
        const alreadyLoadPr = records.some(
          (r) => r.kind === 'load' && r.date === set.date && r.exerciseSlug === set.exerciseSlug,
        );
        if (!alreadyLoadPr) records.push({ ...set, kind: 'rep_max' });
      }
    }
  }

  return records;
}

export interface MuscleFrequency {
  readonly muscle: string;
  readonly sessions: number;
  readonly sets: number;
}

export function muscleGroupFrequency(
  sets: readonly WorkoutSet[],
  muscleOf: (exerciseSlug: string) => string | null,
): readonly MuscleFrequency[] {
  const byMuscle = new Map<string, { sessions: Set<string>; sets: number }>();

  for (const set of workingSets(sets)) {
    const muscle = muscleOf(set.exerciseSlug);
    if (!muscle) continue;
    const entry = byMuscle.get(muscle) ?? { sessions: new Set<string>(), sets: 0 };
    entry.sessions.add(set.date);
    entry.sets += 1;
    byMuscle.set(muscle, entry);
  }

  return [...byMuscle.entries()]
    .map(([muscle, v]) => ({ muscle, sessions: v.sessions.size, sets: v.sets }))
    .sort((a, b) => b.sets - a.sets);
}
