import { supabase } from '@/services/supabase/client';
import { fromPostgrest } from '@/lib/errors';
import type { GoalDefinition, GoalKind } from '@/features/goals/goals';

const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

export async function fetchGoals(): Promise<readonly GoalDefinition[]> {
  const { data, error } = await supabase
    .from('goals')
    .select('id, title, kind, target_value, baseline_value, start_date, deadline, metric_id, status')
    .eq('status', 'active')
    .order('created_at', { ascending: true });
  if (error) throw fromPostgrest(error);

  // Goals reference metrics by id in the database and by slug in the engine.
  const metricIds = [...new Set((data ?? []).map((g) => g.metric_id).filter(Boolean))] as string[];
  const slugById = new Map<string, string>();

  if (metricIds.length > 0) {
    const { data: metrics, error: metricError } = await supabase
      .from('metric_definitions')
      .select('id, slug')
      .in('id', metricIds);
    if (metricError) throw fromPostgrest(metricError);
    for (const m of metrics ?? []) slugById.set(m.id, m.slug);
  }

  return (data ?? []).flatMap((g) => {
    const slug = g.metric_id ? slugById.get(g.metric_id) : undefined;
    if (!slug || !g.deadline) return [];
    return [{
      id: g.id,
      title: g.title,
      metricSlug: slug,
      kind: g.kind as GoalKind,
      targetValue: Number(g.target_value),
      baselineValue: Number(g.baseline_value),
      startDate: g.start_date,
      deadline: g.deadline,
    }];
  });
}

export interface CreateGoalInput {
  readonly title: string;
  readonly metricSlug: string;
  readonly kind: GoalKind;
  readonly targetValue: number;
  readonly baselineValue: number;
  readonly startDate: string;
  readonly deadline: string;
}

export async function createGoal(userId: string, input: CreateGoalInput): Promise<string> {
  const { data: metric, error: metricError } = await supabase
    .from('metric_definitions')
    .select('id, domain_id')
    .eq('slug', input.metricSlug)
    .is('user_id', null)
    .single();
  if (metricError) throw fromPostgrest(metricError);

  const id = newId();
  const { error } = await supabase.from('goals').insert({
    id,
    user_id: userId,
    metric_id: metric.id,
    domain_id: metric.domain_id,
    kind: input.kind,
    title: input.title,
    target_value: input.targetValue,
    baseline_value: input.baselineValue,
    start_date: input.startDate,
    deadline: input.deadline,
  });
  if (error) throw fromPostgrest(error);
  return id;
}

export async function archiveGoal(id: string): Promise<void> {
  const { error } = await supabase.from('goals').update({ status: 'archived' }).eq('id', id);
  if (error) throw fromPostgrest(error);
}
