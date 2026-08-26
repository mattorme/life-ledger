import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Play, Square, Plus, Trash2 } from 'lucide-react-native';
import { Screen } from '@/components/layout/Screen';
import { Grid } from '@/components/layout/Grid';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { useTimerStore } from '@/stores/timer';
import { useDraftStore } from '@/stores/drafts';
import { formatFor } from '@/features/dashboard/format';
import { getMetric } from '@/analytics/registry';
import { formatDuration } from '@/lib/format';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';

const TIMED: readonly { slug: string; label: string }[] = [
  { slug: 'work.deep_work_s', label: 'Deep work' },
  { slug: 'work.billable_s', label: 'Billable work' },
  { slug: 'work.meeting_s', label: 'Meeting' },
  { slug: 'learning.study_s', label: 'Study' },
];

const QUICK: readonly { slug: string; label: string; value: number; display: string }[] = [
  { slug: 'fitness.workouts', label: 'Workout', value: 1, display: '+1 workout' },
  { slug: 'nutrition.protein_g', label: 'Protein', value: 40, display: '+40 g protein' },
  { slug: 'nutrition.energy_kcal', label: 'Meal', value: 650, display: '+650 kcal' },
  { slug: 'sleep.duration_s', label: 'Sleep', value: 7.5 * 3600, display: '7h 30m sleep' },
  { slug: 'wellbeing.mood', label: 'Mood 8', value: 8, display: 'Mood 8/10' },
  { slug: 'wellbeing.focus', label: 'Focus 7', value: 7, display: 'Focus 7/10' },
];

export default function TrackScreen() {
  const { running, start, stop } = useTimerStore();
  const { entries, add, remove } = useDraftStore();
  const { theme } = useTheme();
  const [elapsed, setElapsed] = useState(0);

  // Ticks only while a timer runs. The clock is read inside the interval, not
  // during render, so the component stays pure.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(
      () => setElapsed(Math.round((Date.now() - running.startedAt) / 1000)),
      250,
    );
    return () => clearInterval(id);
  }, [running]);

  const handleStart = (slug: string, label: string): void => {
    setElapsed(0);
    start(slug, label);
  };

  const handleStop = (): void => {
    const result = stop();
    setElapsed(0);
    if (result && result.seconds > 0) add(result.metricSlug, result.seconds);
  };

  return (
    <Screen title="Track" subtitle="Log an activity in seconds">
      <View className="mb-3">
        <Panel
          title="Timer"
          footnote="Entries are held on this device. Syncing to your account arrives with the Supabase backend."
        >
          {running ? (
            <View className="items-center gap-3 py-2">
              <Text variant="micro" className="text-text-tertiary">{running.label}</Text>
              <Text variant="displayLg" numeric className="text-text-primary">
                {formatDuration(running ? elapsed : 0, { style: 'clock' })}
              </Text>
              <Pressable
                onPress={handleStop}
                className="min-h-[44px] flex-row items-center gap-2 rounded-md bg-semantic-negative px-5 py-3"
              >
                <Square size={15} color="#fff" fill="#fff" />
                <Text variant="label" className="text-white">Stop and log</Text>
              </Pressable>
            </View>
          ) : (
            <Grid columns={4} gap={8}>
              {TIMED.map((t) => (
                <Pressable
                  key={t.slug}
                  onPress={() => handleStart(t.slug, t.label)}
                  className="min-h-[44px] flex-row items-center justify-center gap-2 rounded-md border border-border-default bg-bg-raised px-3 py-3"
                >
                  <Play
                    size={13}
                    color={palette.domain[getMetric(t.slug).domainId][theme]}
                    fill={palette.domain[getMetric(t.slug).domainId][theme]}
                  />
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
                key={q.slug + q.value}
                onPress={() => add(q.slug, q.value)}
                className="min-h-[44px] flex-row items-center gap-2 rounded-md border border-border-default bg-bg-raised px-3 py-3"
              >
                <Plus size={14} color={palette.domain[getMetric(q.slug).domainId][theme]} />
                <Text variant="bodySm" className="text-text-primary">{q.display}</Text>
              </Pressable>
            ))}
          </Grid>
        </Panel>
      </View>

      <Panel
        title={`Logged this session (${entries.length})`}
        footnote="Held locally on this device until the backend lands"
      >
        {entries.length === 0 ? (
          <View className="py-6 items-center">
            <Text variant="body" className="text-text-secondary">Nothing logged yet.</Text>
            <Text variant="caption" className="mt-1 text-text-tertiary">
              Start a timer above, or use a quick add.
            </Text>
          </View>
        ) : (
          entries.map((e) => (
            <View
              key={e.id}
              className="flex-row items-center justify-between border-b border-border-subtle py-2.5 last:border-b-0"
            >
              <View>
                <Text variant="bodySm" className="text-text-primary">
                  {getMetric(e.metricSlug).displayName}
                </Text>
                <Text variant="micro" className="text-text-tertiary">{e.date}</Text>
              </View>
              <View className="flex-row items-center gap-3">
                <Text variant="bodySm" numeric className="text-text-primary">
                  {formatFor(e.metricSlug)(e.value)}
                </Text>
                <Pressable onPress={() => remove(e.id)} className="p-2">
                  <Trash2 size={14} color={palette.text.tertiary[theme]} />
                </Pressable>
              </View>
            </View>
          ))
        )}
      </Panel>
    </Screen>
  );
}
