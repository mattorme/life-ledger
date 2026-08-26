import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/services/queryKeys';
import {
  createProject, fetchProjects, logProjectSession, type ProjectSessionInput,
} from '@/services/api/work';
import { formatMoney } from '@/lib/format';
import { money } from '@/lib/money';
import { userMessageOf } from '@/lib/errors';

type Flag = 'billable' | 'deep' | 'meeting';

export function ProjectsPanel() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const [composing, setComposing] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [minutes, setMinutes] = useState('60');
  const [flags, setFlags] = useState<ReadonlySet<Flag>>(new Set<Flag>(['billable']));

  const projects = useQuery({
    queryKey: [...queryKeys.entries, 'projects'],
    queryFn: fetchProjects,
    staleTime: 60_000,
  });

  const log = useMutation({
    mutationFn: (input: ProjectSessionInput) => {
      if (!userId) throw new Error('Not signed in');
      return logProjectSession(userId, input);
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.metrics }),
  });

  const list = projects.data ?? [];
  const selected = list.find((p) => p.id === projectId) ?? list[0] ?? null;

  const toggle = (flag: Flag): void =>
    setFlags((current) => {
      const next = new Set(current);
      if (next.has(flag)) next.delete(flag);
      else next.add(flag);
      return next;
    });

  if (composing) return <ProjectComposer onDone={() => setComposing(false)} />;

  const rate = selected?.rateMinor ?? null;
  const expected =
    rate !== null && flags.has('billable')
      ? Math.round((Number(minutes) / 60) * rate)
      : null;

  return (
    <Panel
      title="Work"
      action={
        <Pressable onPress={() => setComposing(true)} accessibilityRole="button" className="p-2">
          <Text variant="caption" className="text-brand-primary">Add project</Text>
        </Pressable>
      }
      footnote="Income here is accrued from hours and rate. It is not realised money and never reaches net worth."
    >
      {list.length === 0 ? (
        <Text variant="bodySm" className="text-text-secondary">
          No projects yet. Add one to attribute your hours and accrue income against a rate.
        </Text>
      ) : (
        <>
          <View className="mb-3 flex-row flex-wrap gap-1.5">
            {list.map((p) => {
              const active = p.id === selected?.id;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => setProjectId(p.id)}
                  accessibilityRole="button"
                  className={`rounded-md border px-3 py-1.5 ${
                    active ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
                  }`}
                >
                  <Text variant="caption" className={active ? 'text-brand-primary' : 'text-text-secondary'}>
                    {p.name}
                  </Text>
                  {p.clientName && (
                    <Text variant="micro" className="text-text-tertiary">{p.clientName}</Text>
                  )}
                </Pressable>
              );
            })}
          </View>

          <View className="mb-3 flex-row gap-1.5">
            {(['billable', 'deep', 'meeting'] as const).map((flag) => (
              <Pressable
                key={flag}
                onPress={() => toggle(flag)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: flags.has(flag) }}
                className={`min-h-[44px] flex-1 items-center justify-center rounded-md border px-3 py-2 ${
                  flags.has(flag) ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
                }`}
              >
                <Text
                  variant="caption"
                  className={flags.has(flag) ? 'text-brand-primary' : 'text-text-secondary'}
                >
                  {flag === 'deep' ? 'deep work' : flag}
                </Text>
              </Pressable>
            ))}
          </View>

          <Field label="Minutes" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" />

          {expected !== null && rate !== null && (
            <Text variant="caption" className="mb-2 text-text-tertiary">
              Accrues {formatMoney(money(expected))} at {formatMoney(money(rate))}/hour
            </Text>
          )}

          {log.isError && (
            <Text variant="caption" className="mb-2 text-semantic-negative">
              {userMessageOf(log.error)}
            </Text>
          )}
          {log.isSuccess && !log.isPending && (
            <Text variant="caption" className="mb-2 text-semantic-positive">Session logged</Text>
          )}

          <Button
            label="Log session"
            loading={log.isPending}
            onPress={() => {
              const value = Number(minutes);
              if (!selected || !Number.isFinite(value) || value <= 0) return;
              log.mutate({
                projectId: selected.id,
                minutes: value,
                isBillable: flags.has('billable'),
                isDeepWork: flags.has('deep'),
                isMeeting: flags.has('meeting'),
                rateMinor: rate,
              });
            }}
          />
        </>
      )}
    </Panel>
  );
}

function ProjectComposer({ onDone }: { onDone: () => void }) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [rate, setRate] = useState('150');

  const create = useMutation({
    mutationFn: () => {
      if (!userId) throw new Error('Not signed in');
      return createProject(userId, { name, clientName, hourlyRate: Number(rate) || 0 });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.entries });
      onDone();
    },
  });

  return (
    <Panel
      title="New project"
      footnote="The rate is snapshotted onto each session, so changing it later never rewrites history."
    >
      <Field label="Client" value={clientName} onChangeText={setClientName} placeholder="Acme" />
      <Field label="Project" value={name} onChangeText={setName} placeholder="Platform rebuild" />
      <Field label="Hourly rate (dollars)" value={rate} onChangeText={setRate} keyboardType="decimal-pad" />

      {create.isError && (
        <Text variant="caption" className="mb-2 text-semantic-negative">
          {userMessageOf(create.error)}
        </Text>
      )}

      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button
            label="Add"
            loading={create.isPending}
            onPress={() => name.trim() && clientName.trim() && create.mutate()}
          />
        </View>
        <View className="flex-1">
          <Button label="Cancel" variant="ghost" onPress={onDone} />
        </View>
      </View>
    </Panel>
  );
}
