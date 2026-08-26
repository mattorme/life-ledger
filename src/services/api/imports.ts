import { supabase } from '@/services/supabase/client';
import { fromPostgrest } from '@/lib/errors';
import { deviceTimeZone } from '@/lib/timezone';
import type { NormalisedEntry } from '@/services/integrations/types';

const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

export interface ImportOutcome {
  readonly applied: number;
  readonly skipped: number;
}

/**
 * Writes imported observations straight to the measurement spine.
 *
 * Imports carry a stable external id and are upserted on it, so re-importing
 * the same file corrects rows rather than duplicating them. `source` is
 * 'imported', which keeps them visually and statistically distinguishable
 * from manual entry. See docs/02-architecture.md §8.
 */
export async function applyImport(
  userId: string,
  entries: readonly NormalisedEntry[],
): Promise<ImportOutcome> {
  if (entries.length === 0) return { applied: 0, skipped: 0 };

  const { data: metrics, error: metricError } = await supabase
    .from('metric_definitions')
    .select('id, slug')
    .is('user_id', null);
  if (metricError) throw fromPostgrest(metricError);

  const idBySlug = new Map((metrics ?? []).map((m) => [m.slug, m.id]));
  const tz = deviceTimeZone();

  const rows = entries.flatMap((entry) => {
    const metricId = idBySlug.get(entry.metricSlug);
    if (!metricId) return [];
    return [{
      id: newId(),
      user_id: userId,
      metric_id: metricId,
      local_date: entry.localDate,
      occurred_at: entry.occurredAt,
      tz,
      value: entry.value,
      source: 'imported' as const,
      external_id: entry.externalId,
    }];
  });

  const { error } = await supabase
    .from('measurements')
    .upsert(rows, { onConflict: 'user_id,metric_id,external_id' });
  if (error) throw fromPostgrest(error);

  return { applied: rows.length, skipped: entries.length - rows.length };
}
