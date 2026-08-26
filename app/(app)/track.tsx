import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Play, Square, Plus, Dumbbell, Utensils, Zap, Languages, Briefcase } from 'lucide-react-native';
import { Screen } from '@/components/layout/Screen';
import { WorkoutLogger } from '@/features/fitness/WorkoutLogger';
import { MealLogger } from '@/features/nutrition/MealLogger';
import { LanguagesPanel } from '@/features/languages/LanguagesPanel';
import { ProjectsPanel } from '@/features/work/ProjectsPanel';
import { Grid } from '@/components/layout/Grid';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { useTimerStore } from '@/stores/timer';
import { useLogEntry, type QuickAction } from '@/features/track/useLogEntry';
import { formatDuration } from '@/lib/format';
import { userMessageOf } from '@/lib/errors';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';
import type { DomainId } from '@/analytics/types';

interface TimerOption {
  readonly key: string;
  readonly label: string;
  readonly domain: DomainId;
  readonly toAction: (seconds: number) => QuickAction;
}

const TIMERS: readonly TimerOption[] = [
  { key: 'deep', label: 'Deep work', domain: 'work',
    toAction: (s) => ({ kind: 'work', seconds: s, flavour: 'deep' }) },
  { key: 'billable', label: 'Billable work', domain: 'work',
    toAction: (s) => ({ kind: 'work', seconds: s, flavour: 'billable' }) },
  { key: 'meeting', label: 'Meeting', domain: 'work',
    toAction: (s) => ({ kind: 'work', seconds: s, flavour: 'meeting' }) },
  { key: 'study', label: 'Study', domain: 'learning',
    toAction: (s) => ({ kind: 'study', seconds: s }) },
];

const QUICK: readonly { key: string; label: string; domain: DomainId; action: QuickAction }[] = [
  { key: 'workout', label: 'Workout', domain: 'fitness', action: { kind: 'workout' } },
  { key: 'sleep', label: '7h 30m sleep', domain: 'sleep', action: { kind: 'sleep', hours: 7.5 } },
  { key: 'mood', label: 'Mood 8/10', domain: 'wellbeing', action: { kind: 'wellbeing', mood: 8 } },
  { key: 'focus', label: 'Focus 7/10', domain: 'wellbeing', action: { kind: 'wellbeing', focus: 7 } },
  { key: 'work30', label: '30m deep work', domain: 'work',
    action: { kind: 'work', seconds: 1800, flavour: 'deep' } },
  { key: 'study30', label: '30m study', domain: 'learning', action: { kind: 'study', seconds: 1800 } },
];

type TrackMode = 'quick' | 'work' | 'workout' | 'meal' | 'language';

const MODES: readonly { key: TrackMode; label: string; Icon: typeof Zap }[] = [
  { key: 'quick', label: 'Quick', Icon: Zap },
  { key: 'work', label: 'Work', Icon: Briefcase },
  { key: 'workout', label: 'Workout', Icon: Dumbbell },
  { key: 'meal', label: 'Meal', Icon: Utensils },
  { key: 'language', label: 'Language', Icon: Languages },
];

export default function TrackScreen() {
  const [mode, setMode] = useState<TrackMode>('quick');
  const { running, start, stop } = useTimerStore();
  const { theme } = useTheme();
  const log = useLogEntry();
  const [elapsed, setElapsed] = useState(0);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(
      () => setElapsed(Math.round((Date.now() - running.startedAt) / 1000)),
      250,
    );
    return () => clearInterval(id);
  }, [running]);

  const submit = (action: QuickAction, description: string): void => {
    setConfirmation(null);
    log.mutate(action, {
      onSuccess: () => setConfirmation(`${description} logged`),
    });
  };

  const handleStart = (option: TimerOption): void => {
    setElapsed(0);
    setConfirmation(null);
    start(option.key, option.label);
  };

  const handleStop = (): void => {
    const result = stop();
    setElapsed(0);
    if (!result || result.seconds < 1) return;
    const option = TIMERS.find((t) => t.key === result.metricSlug);
    if (!option) return;
    submit(option.toAction(result.seconds), `${option.label} · ${formatDuration(result.seconds)}`);
  };

  const colour = (domain: DomainId): string => palette.domain[domain][theme];

  return (
    <Screen title="Track" subtitle="Log an activity in seconds">
      <View className="mb-3 flex-row gap-1.5">
        {MODES.map(({ key, label, Icon }) => {
          const active = key === mode;
          return (
            <Pressable
              key={key}
              onPress={() => setMode(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              className={`min-h-[44px] flex-1 flex-row items-center justify-center gap-2 rounded-md border px-3 py-2.5 ${
                active ? 'border-brand-primary bg-brand-muted' : 'border-border-default bg-bg-surface'
              }`}
            >
              <Icon
                size={15}
                color={active ? palette.brand.primary[theme] : palette.text.tertiary[theme]}
              />
              <Text variant="label" className={active ? 'text-brand-primary' : 'text-text-secondary'}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {mode === 'work' && <ProjectsPanel />}
      {mode === 'workout' && <WorkoutLogger />}
      {mode === 'meal' && <MealLogger />}
      {mode === 'language' && <LanguagesPanel />}

      {mode === 'quick' && (
      <>
      <View className="mb-3">
        <Panel
          title="Timer"
          footnote="Saved to your ledger. Statistics update as soon as it lands."
        >
          {running ? (
            <View className="items-center gap-3 py-2">
              <Text variant="micro" className="text-text-tertiary">{running.label}</Text>
              <Text variant="displayLg" numeric className="text-text-primary">
                {formatDuration(elapsed, { style: 'clock' })}
              </Text>
              <Pressable
                onPress={handleStop}
                accessibilityRole="button"
                className="min-h-[44px] flex-row items-center gap-2 rounded-md bg-semantic-negative px-5 py-3"
              >
                <Square size={15} color="#fff" fill="#fff" />
                <Text variant="label" className="text-white">Stop and log</Text>
              </Pressable>
            </View>
          ) : (
            <Grid columns={4} gap={8}>
              {TIMERS.map((t) => (
                <Pressable
                  key={t.key}
                  onPress={() => handleStart(t)}
                  accessibilityRole="button"
                  className="min-h-[44px] flex-row items-center justify-center gap-2 rounded-md border border-border-default bg-bg-raised px-3 py-3"
                >
                  <Play size={13} color={colour(t.domain)} fill={colour(t.domain)} />
                  <Text variant="label" className="text-text-primary">{t.label}</Text>
                </Pressable>
              ))}
            </Grid>
          )}
        </Panel>
      </View>

      <View className="mb-3">
        <Panel title="Quick add" footnote="Sensible defaults — tap once, adjust later">
          <Grid columns={3} gap={8}>
            {QUICK.map((q) => (
              <Pressable
                key={q.key}
                onPress={() => submit(q.action, q.label)}
                disabled={log.isPending}
                accessibilityRole="button"
                className="min-h-[44px] flex-row items-center gap-2 rounded-md border border-border-default bg-bg-raised px-3 py-3"
                style={{ opacity: log.isPending ? 0.6 : 1 }}
              >
                <Plus size={14} color={colour(q.domain)} />
                <Text variant="bodySm" className="text-text-primary">{q.label}</Text>
              </Pressable>
            ))}
          </Grid>
        </Panel>
      </View>

      <Panel title="Status">
        {log.isPending && (
          <Text variant="bodySm" className="text-text-secondary">Saving…</Text>
        )}
        {log.isError && (
          <Text variant="bodySm" className="text-semantic-negative">
            {userMessageOf(log.error)}
          </Text>
        )}
        {confirmation && !log.isPending && !log.isError && (
          <Text variant="bodySm" className="text-semantic-positive">{confirmation}</Text>
        )}
        {!log.isPending && !log.isError && !confirmation && (
          <Text variant="bodySm" className="text-text-tertiary">
            Nothing logged this session yet. Everything you log here is written to your ledger
            and feeds the statistics immediately.
          </Text>
        )}
      </Panel>
      </>
      )}
    </Screen>
  );
}
