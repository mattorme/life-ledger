import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { ProvenanceBadge } from '@/components/ui/Badge';
import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/services/queryKeys';
import {
  createLanguage, fetchLanguages, fetchLanguageSessions, logLanguageSession,
  type LanguageSkill,
} from '@/services/api/languages';
import {
  CEFR_ORDER, estimateLevelHorizon, skillBalance, type CefrLevel,
} from '@/analytics/domain/languages';
import { formatDuration, formatPercent } from '@/lib/format';
import { todayLocal, daysBetween, parseLocalDate } from '@/lib/date';
import { userMessageOf } from '@/lib/errors';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';
import { format } from 'date-fns';

const SKILLS: readonly LanguageSkill[] = [
  'listening', 'speaking', 'reading', 'writing', 'vocabulary', 'grammar',
];

export function LanguagesPanel() {
  const { userId } = useAuth();
  const { theme } = useTheme();
  const queryClient = useQueryClient();
  const [composing, setComposing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [skill, setSkill] = useState<LanguageSkill>('listening');
  const [minutes, setMinutes] = useState('30');

  const languages = useQuery({
    queryKey: [...queryKeys.entries, 'languages'],
    queryFn: fetchLanguages,
    staleTime: 60_000,
  });

  const list = languages.data ?? [];
  const selected = list.find((l) => l.id === selectedId) ?? list[0] ?? null;

  const sessions = useQuery({
    queryKey: [...queryKeys.entries, 'language-sessions', selected?.id],
    queryFn: () => fetchLanguageSessions(selected?.id as string),
    enabled: selected !== null,
    staleTime: 60_000,
  });

  const logSession = useMutation({
    mutationFn: (input: { languageId: string; skill: LanguageSkill; minutes: number }) => {
      if (!userId) throw new Error('Not signed in');
      return logLanguageSession(userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.entries });
      void queryClient.invalidateQueries({ queryKey: queryKeys.metrics });
    },
  });

  if (composing) return <LanguageComposer onDone={() => setComposing(false)} />;

  const accent = palette.domain.languages[theme];
  const rows = sessions.data ?? [];
  const totalSeconds = rows.reduce((sum, s) => sum + s.durationS, 0);
  const balance = skillBalance(rows);

  const weeksObserved = selected
    ? Math.max(1, Math.round(daysBetween(selected.startedOn, todayLocal()) / 7))
    : 0;

  const estimate = selected?.targetLevel
    ? estimateLevelHorizon({
        target: selected.targetLevel,
        startingLevel: selected.startingLevel,
        hoursDone: totalSeconds / 3600,
        hoursPerWeek: weeksObserved === 0 ? 0 : totalSeconds / 3600 / weeksObserved,
        weeksObserved,
        today: todayLocal(),
      })
    : null;

  return (
    <View className="gap-3">
      <Panel
        title="Languages"
        action={
          <Pressable onPress={() => setComposing(true)} accessibilityRole="button" className="p-2">
            <Text variant="caption" className="text-brand-primary">Add language</Text>
          </Pressable>
        }
        footnote="Study time is logged by skill, because where the hours go is usually not where a learner thinks."
      >
        {list.length === 0 ? (
          <Text variant="bodySm" className="text-text-secondary">
            No languages yet. Add one to start tracking study time by skill.
          </Text>
        ) : (
          <>
            <View className="mb-3 flex-row flex-wrap gap-1.5">
              {list.map((l) => {
                const active = l.id === selected?.id;
                return (
                  <Pressable
                    key={l.id}
                    onPress={() => setSelectedId(l.id)}
                    accessibilityRole="button"
                    className={`rounded-md border px-3 py-1.5 ${
                      active ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
                    }`}
                  >
                    <Text variant="caption" className={active ? 'text-brand-primary' : 'text-text-secondary'}>
                      {l.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View className="mb-2 flex-row flex-wrap gap-1.5">
              {SKILLS.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setSkill(s)}
                  accessibilityRole="button"
                  className={`rounded-md border px-2.5 py-1.5 ${
                    s === skill ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
                  }`}
                >
                  <Text variant="micro" className={s === skill ? 'text-brand-primary' : 'text-text-tertiary'}>
                    {s}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Field
              label="Minutes"
              value={minutes}
              onChangeText={setMinutes}
              keyboardType="number-pad"
            />

            {logSession.isError && (
              <Text variant="caption" className="mb-2 text-semantic-negative">
                {userMessageOf(logSession.error)}
              </Text>
            )}

            <Button
              label="Log session"
              loading={logSession.isPending}
              onPress={() => {
                const value = Number(minutes);
                if (!selected || !Number.isFinite(value) || value <= 0) return;
                logSession.mutate({ languageId: selected.id, skill, minutes: value });
              }}
            />
          </>
        )}
      </Panel>

      {selected && rows.length > 0 && (
        <Panel
          title={`${selected.name} — where the time goes`}
          action={<ProvenanceBadge provenance="derived" />}
          footnote={`${formatDuration(totalSeconds)} logged across ${rows.length} sessions`}
        >
          {balance.map((b) => (
            <View key={b.skill} className="mb-2">
              <View className="mb-1 flex-row justify-between">
                <Text variant="bodySm" className="text-text-primary">{b.skill}</Text>
                <Text variant="bodySm" numeric className="text-text-secondary">
                  {formatDuration(b.seconds)} · {formatPercent(b.share)}
                </Text>
              </View>
              <View className="h-1.5 overflow-hidden rounded-full bg-bg-raised">
                <View
                  className="h-full rounded-full"
                  style={{ width: `${Math.round(b.share * 100)}%`, backgroundColor: accent }}
                />
              </View>
            </View>
          ))}
        </Panel>
      )}

      {estimate && (
        <Panel
          title={`Reaching ${estimate.level}`}
          action={<ProvenanceBadge provenance="projection" />}
          footnote={estimate.caveats.join(' ')}
        >
          {estimate.projectedRange === null ? (
            <Text variant="bodySm" className="text-text-secondary">
              No horizon yet — {estimate.caveats[0]}
            </Text>
          ) : (
            <>
              <Text variant="displaySm" className="text-text-primary">
                {format(parseLocalDate(estimate.projectedRange.earliest), 'MMMM yyyy')} –{' '}
                {format(parseLocalDate(estimate.projectedRange.latest), 'MMMM yyyy')}
              </Text>
              <Text variant="caption" className="mt-1 text-text-tertiary">
                {Math.round(estimate.hoursDone)} of {estimate.hoursRequired[0]}–
                {estimate.hoursRequired[1]} guideline hours · {estimate.confidence} confidence
              </Text>
            </>
          )}
        </Panel>
      )}
    </View>
  );
}

function LanguageComposer({ onDone }: { onDone: () => void }) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [startingLevel, setStartingLevel] = useState<CefrLevel | null>(null);
  const [targetLevel, setTargetLevel] = useState<CefrLevel>('B2');

  const create = useMutation({
    mutationFn: () => {
      if (!userId) throw new Error('Not signed in');
      return createLanguage(userId, { name: name.trim(), startingLevel, targetLevel });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.entries });
      onDone();
    },
  });

  const levelRow = (
    current: CefrLevel | null,
    onPick: (level: CefrLevel | null) => void,
    allowNone: boolean,
  ) => (
    <View className="mb-3 flex-row flex-wrap gap-1.5">
      {allowNone && (
        <Pressable
          onPress={() => onPick(null)}
          accessibilityRole="button"
          className={`rounded-md border px-3 py-1.5 ${
            current === null ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
          }`}
        >
          <Text variant="caption" className={current === null ? 'text-brand-primary' : 'text-text-secondary'}>
            Beginner
          </Text>
        </Pressable>
      )}
      {CEFR_ORDER.map((level) => (
        <Pressable
          key={level}
          onPress={() => onPick(level)}
          accessibilityRole="button"
          className={`rounded-md border px-3 py-1.5 ${
            current === level ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
          }`}
        >
          <Text variant="caption" className={current === level ? 'text-brand-primary' : 'text-text-secondary'}>
            {level}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <Panel title="Add a language" footnote="Your starting level is credited, so prior knowledge counts.">
      <Field label="Language" value={name} onChangeText={setName} placeholder="Spanish" />

      <Text variant="micro" className="mb-1.5 text-text-tertiary">Starting level</Text>
      {levelRow(startingLevel, setStartingLevel, true)}

      <Text variant="micro" className="mb-1.5 text-text-tertiary">Target level</Text>
      {levelRow(targetLevel, (l) => l && setTargetLevel(l), false)}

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
            onPress={() => name.trim().length > 0 && create.mutate()}
          />
        </View>
        <View className="flex-1">
          <Button label="Cancel" variant="ghost" onPress={onDone} />
        </View>
      </View>
    </Panel>
  );
}
