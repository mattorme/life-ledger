import { supabase } from '@/services/supabase/client';
import { fromPostgrest } from '@/lib/errors';
import { deviceTimeZone } from '@/lib/timezone';
import { toLocalDate } from '@/lib/date';

const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

export interface Project {
  readonly id: string;
  readonly name: string;
  readonly clientName: string | null;
  /** Minor units per hour. */
  readonly rateMinor: number | null;
}

export async function fetchProjects(): Promise<readonly Project[]> {
  const { data, error } = await supabase
    .from('projects')
    .select('id, name, rate_minor, clients(name, default_rate_minor)')
    .eq('status', 'active')
    .order('created_at');
  if (error) throw fromPostgrest(error);

  return (data ?? []).map((p) => {
    const client = p.clients as unknown as
      { name: string; default_rate_minor: number | null } | null;
    return {
      id: p.id,
      name: p.name,
      clientName: client?.name ?? null,
      // A project rate overrides the client default; neither is invented.
      rateMinor: p.rate_minor ?? client?.default_rate_minor ?? null,
    };
  });
}

export interface CreateProjectInput {
  readonly name: string;
  readonly clientName: string;
  readonly hourlyRate: number;
}

export async function createProject(userId: string, input: CreateProjectInput): Promise<string> {
  const clientId = newId();
  const { error: clientError } = await supabase.from('clients').insert({
    id: clientId,
    user_id: userId,
    name: input.clientName.trim(),
    default_rate_minor: Math.round(input.hourlyRate * 100),
    currency: 'AUD',
  });
  if (clientError) throw fromPostgrest(clientError);

  const projectId = newId();
  const { error } = await supabase.from('projects').insert({
    id: projectId,
    user_id: userId,
    client_id: clientId,
    name: input.name.trim(),
    rate_minor: Math.round(input.hourlyRate * 100),
    currency: 'AUD',
  });
  if (error) throw fromPostgrest(error);
  return projectId;
}

export interface ProjectSessionInput {
  readonly projectId: string;
  readonly minutes: number;
  readonly isBillable: boolean;
  readonly isDeepWork: boolean;
  readonly isMeeting: boolean;
  readonly rateMinor: number | null;
}

export async function logProjectSession(
  userId: string,
  input: ProjectSessionInput,
): Promise<void> {
  const endedAt = new Date();
  const startedAt = new Date(endedAt.getTime() - input.minutes * 60_000);

  const { error } = await supabase.from('work_sessions').insert({
    id: newId(),
    user_id: userId,
    project_id: input.projectId,
    started_at: startedAt.toISOString(),
    ended_at: endedAt.toISOString(),
    tz: deviceTimeZone(),
    local_date: toLocalDate(startedAt),
    is_billable: input.isBillable,
    is_deep_work: input.isDeepWork,
    is_meeting: input.isMeeting,
    // Snapshotted, because rates change and history must not be rewritten.
    rate_minor: input.isBillable ? input.rateMinor : null,
    currency: input.isBillable && input.rateMinor !== null ? 'AUD' : null,
  });
  if (error) throw fromPostgrest(error);
}
