import { supabase } from '@/services/supabase/client';
import { fromPostgrest } from '@/lib/errors';
import { deviceTimeZone } from '@/lib/timezone';
import { toLocalDate, todayLocal } from '@/lib/date';
import type { CefrLevel } from '@/analytics/domain/languages';

const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

export type LanguageSkill =
  | 'listening' | 'speaking' | 'reading' | 'writing' | 'vocabulary' | 'grammar';

export interface Language {
  readonly id: string;
  readonly name: string;
  readonly startingLevel: CefrLevel | null;
  readonly targetLevel: CefrLevel | null;
  readonly startedOn: string;
}

export async function fetchLanguages(): Promise<readonly Language[]> {
  const { data, error } = await supabase
    .from('languages')
    .select('id, name, starting_level, target_level, started_on')
    .eq('is_active', true)
    .order('created_at');
  if (error) throw fromPostgrest(error);

  return (data ?? []).map((l) => ({
    id: l.id,
    name: l.name,
    startingLevel: l.starting_level as CefrLevel | null,
    targetLevel: l.target_level as CefrLevel | null,
    startedOn: l.started_on,
  }));
}

export async function createLanguage(
  userId: string,
  input: { name: string; startingLevel: CefrLevel | null; targetLevel: CefrLevel },
): Promise<string> {
  const id = newId();
  const { error } = await supabase.from('languages').insert({
    id,
    user_id: userId,
    name: input.name,
    starting_level: input.startingLevel,
    target_level: input.targetLevel,
  });
  if (error) throw fromPostgrest(error);
  return id;
}

export async function logLanguageSession(
  userId: string,
  input: { languageId: string; skill: LanguageSkill; minutes: number },
): Promise<void> {
  const endedAt = new Date();
  const startedAt = new Date(endedAt.getTime() - input.minutes * 60_000);

  const { error } = await supabase.from('language_sessions').insert({
    id: newId(),
    user_id: userId,
    language_id: input.languageId,
    skill: input.skill,
    started_at: startedAt.toISOString(),
    ended_at: endedAt.toISOString(),
    tz: deviceTimeZone(),
    local_date: toLocalDate(startedAt),
  });
  if (error) throw fromPostgrest(error);
}

export interface SessionSummary {
  readonly skill: string;
  readonly durationS: number;
}

export async function fetchLanguageSessions(languageId: string): Promise<readonly SessionSummary[]> {
  const { data, error } = await supabase
    .from('language_sessions')
    .select('skill, duration_s')
    .eq('language_id', languageId)
    .is('deleted_at', null)
    .limit(1000);
  if (error) throw fromPostgrest(error);

  return (data ?? []).map((s) => ({ skill: s.skill, durationS: s.duration_s }));
}

export async function recordVocabulary(
  userId: string,
  languageId: string,
  knownWords: number,
): Promise<void> {
  const { error } = await supabase.from('vocabulary_snapshots').upsert(
    {
      id: newId(),
      user_id: userId,
      language_id: languageId,
      as_of_date: todayLocal(),
      known_words: knownWords,
    },
    { onConflict: 'language_id,as_of_date' },
  );
  if (error) throw fromPostgrest(error);
}
