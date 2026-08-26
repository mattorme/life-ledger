import { supabase } from '@/services/supabase/client';
import { fromPostgrest } from '@/lib/errors';
import { deviceTimeZone } from '@/lib/timezone';
import { toLocalDate } from '@/lib/date';
import type { WorkoutSet } from '@/analytics/domain/fitness';

const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

export interface Exercise {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly modality: string;
  readonly primaryMuscle: string | null;
}

export async function fetchExercises(): Promise<readonly Exercise[]> {
  const { data, error } = await supabase
    .from('exercises')
    .select('id, slug, display_name, modality, primary_muscle')
    .order('display_name');
  if (error) throw fromPostgrest(error);

  return (data ?? []).map((e) => ({
    id: e.id,
    slug: e.slug,
    displayName: e.display_name,
    modality: e.modality,
    primaryMuscle: e.primary_muscle,
  }));
}

export interface SetInput {
  readonly exerciseId: string;
  readonly reps: number;
  readonly loadG: number;
  readonly isWarmup: boolean;
}

/**
 * One workout with its sets. Written to the normalised tables; the projection
 * trigger derives volume and session count into the measurement spine.
 */
export async function logWorkoutWithSets(
  userId: string,
  sets: readonly SetInput[],
  note?: string,
): Promise<string> {
  if (sets.length === 0) throw new Error('A workout needs at least one set');

  const workoutId = newId();
  const now = new Date();

  const { error: workoutError } = await supabase.from('workouts').insert({
    id: workoutId,
    user_id: userId,
    started_at: now.toISOString(),
    ended_at: now.toISOString(),
    tz: deviceTimeZone(),
    local_date: toLocalDate(now),
    modality: 'strength',
    note: note ?? null,
  });
  if (workoutError) throw fromPostgrest(workoutError);

  // set_index is per exercise, so two exercises can both start at zero.
  const indexByExercise = new Map<string, number>();
  const rows = sets.map((s) => {
    const index = indexByExercise.get(s.exerciseId) ?? 0;
    indexByExercise.set(s.exerciseId, index + 1);
    return {
      id: newId(),
      user_id: userId,
      workout_id: workoutId,
      exercise_id: s.exerciseId,
      set_index: index,
      reps: s.reps,
      load_g: s.loadG,
      is_warmup: s.isWarmup,
    };
  });

  const { error: setsError } = await supabase.from('workout_sets').insert(rows);
  if (setsError) throw fromPostgrest(setsError);

  return workoutId;
}

/** Recent sets, flattened for the analytics functions. */
export async function fetchRecentSets(sinceDate: string): Promise<readonly WorkoutSet[]> {
  const { data, error } = await supabase
    .from('workout_sets')
    .select('reps, load_g, is_warmup, exercises!inner(slug), workouts!inner(local_date, deleted_at)')
    .gte('workouts.local_date', sinceDate)
    .is('workouts.deleted_at', null)
    .limit(1000);
  if (error) throw fromPostgrest(error);

  return (data ?? []).flatMap((row) => {
    const exercise = row.exercises as unknown as { slug: string } | null;
    const workout = row.workouts as unknown as { local_date: string } | null;
    if (!exercise || !workout || row.reps === null || row.load_g === null) return [];
    return [{
      exerciseSlug: exercise.slug,
      reps: row.reps,
      loadG: Number(row.load_g),
      isWarmup: row.is_warmup,
      date: workout.local_date,
    }];
  });
}
