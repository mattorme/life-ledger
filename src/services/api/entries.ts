import { supabase } from '@/services/supabase/client';
import { fromPostgrest } from '@/lib/errors';
import { deviceTimeZone } from '@/lib/timezone';
import { toLocalDate, type LocalDate } from '@/lib/date';

/**
 * Client-generated ids make every write an idempotent upsert, which is what
 * lets a replayed offline mutation be harmless. See docs/02-architecture.md §7.
 */
const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

interface Timing {
  readonly startedAt: Date;
  readonly endedAt: Date;
}

const timingFields = (t: Timing) => ({
  started_at: t.startedAt.toISOString(),
  ended_at: t.endedAt.toISOString(),
  tz: deviceTimeZone(),
  local_date: toLocalDate(t.startedAt),
});

export interface WorkSessionInput extends Timing {
  readonly isBillable?: boolean;
  readonly isDeepWork?: boolean;
  readonly isMeeting?: boolean;
  readonly rateMinor?: number | undefined;
  readonly note?: string | undefined;
}

export async function logWorkSession(userId: string, input: WorkSessionInput): Promise<string> {
  const id = newId();
  const { error } = await supabase.from('work_sessions').insert({
    id,
    user_id: userId,
    ...timingFields(input),
    is_billable: input.isBillable ?? false,
    is_deep_work: input.isDeepWork ?? false,
    is_meeting: input.isMeeting ?? false,
    rate_minor: input.rateMinor ?? null,
    currency: input.rateMinor === undefined ? null : 'AUD',
    note: input.note ?? null,
  });
  if (error) throw fromPostgrest(error);
  return id;
}

export async function logStudySession(userId: string, input: Timing): Promise<string> {
  const id = newId();
  const { error } = await supabase.from('study_sessions').insert({
    id,
    user_id: userId,
    ...timingFields(input),
  });
  if (error) throw fromPostgrest(error);
  return id;
}

export interface SleepInput {
  readonly bedtime: Date;
  readonly wakeTime: Date;
  readonly quality?: number | undefined;
}

export async function logSleep(userId: string, input: SleepInput): Promise<string> {
  const id = newId();
  const { error } = await supabase.from('sleep_sessions').insert({
    id,
    user_id: userId,
    bedtime: input.bedtime.toISOString(),
    wake_time: input.wakeTime.toISOString(),
    tz: deviceTimeZone(),
    // Sleep is assigned to the WAKE date, never the bedtime date.
    local_date: toLocalDate(input.wakeTime),
    quality: input.quality ?? null,
  });
  if (error) throw fromPostgrest(error);
  return id;
}

export interface WellbeingInput {
  readonly mood?: number | undefined;
  readonly focus?: number | undefined;
  readonly energy?: number | undefined;
  readonly stress?: number | undefined;
  readonly at?: Date;
}

export async function logWellbeing(userId: string, input: WellbeingInput): Promise<string> {
  const id = newId();
  const at = input.at ?? new Date();
  const { error } = await supabase.from('wellbeing_checkins').insert({
    id,
    user_id: userId,
    recorded_at: at.toISOString(),
    tz: deviceTimeZone(),
    local_date: toLocalDate(at),
    mood: input.mood ?? null,
    focus: input.focus ?? null,
    energy: input.energy ?? null,
    stress: input.stress ?? null,
  });
  if (error) throw fromPostgrest(error);
  return id;
}

export interface WorkoutInput {
  readonly startedAt: Date;
  readonly endedAt?: Date | undefined;
  readonly modality?: string;
  readonly perceivedEffort?: number | undefined;
}

export async function logWorkout(userId: string, input: WorkoutInput): Promise<string> {
  const id = newId();
  const { error } = await supabase.from('workouts').insert({
    id,
    user_id: userId,
    started_at: input.startedAt.toISOString(),
    ended_at: input.endedAt?.toISOString() ?? null,
    tz: deviceTimeZone(),
    local_date: toLocalDate(input.startedAt),
    modality: input.modality ?? 'strength',
    perceived_effort: input.perceivedEffort ?? null,
  });
  if (error) throw fromPostgrest(error);
  return id;
}

export interface RecentEntry {
  readonly id: string;
  readonly kind: string;
  readonly localDate: LocalDate;
  readonly detail: string;
  readonly createdAt: string;
}
