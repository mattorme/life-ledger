import { supabase } from '@/services/supabase/client';
import { fromPostgrest } from '@/lib/errors';
import type { Reminder } from '@/features/reminders/schedule';

const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

export async function fetchReminders(): Promise<readonly Reminder[]> {
  const { data, error } = await supabase
    .from('reminders')
    .select('id, label, hour, minute, weekdays, is_enabled')
    .order('hour');
  if (error) throw fromPostgrest(error);

  return (data ?? []).map((r) => ({
    id: r.id,
    label: r.label,
    hour: r.hour,
    minute: r.minute,
    weekdays: r.weekdays ?? [],
    isEnabled: r.is_enabled,
  }));
}

export async function createReminder(
  userId: string,
  input: { label: string; hour: number; minute: number; weekdays: readonly number[] },
): Promise<string> {
  const id = newId();
  const { error } = await supabase.from('reminders').insert({
    id,
    user_id: userId,
    label: input.label,
    hour: input.hour,
    minute: input.minute,
    weekdays: [...input.weekdays],
  });
  if (error) throw fromPostgrest(error);
  return id;
}

export async function setReminderEnabled(id: string, isEnabled: boolean): Promise<void> {
  const { error } = await supabase.from('reminders').update({ is_enabled: isEnabled }).eq('id', id);
  if (error) throw fromPostgrest(error);
}

export async function deleteReminder(id: string): Promise<void> {
  const { error } = await supabase.from('reminders').delete().eq('id', id);
  if (error) throw fromPostgrest(error);
}
