import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, Plus } from 'lucide-react-native';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/services/queryKeys';
import { fetchExercises, logWorkoutWithSets, type SetInput } from '@/services/api/workouts';
import { estimateBoth, trainingVolumeG } from '@/analytics/domain/fitness';
import { formatNumber } from '@/lib/format';
import { userMessageOf } from '@/lib/errors';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';

interface DraftSet extends SetInput {
  readonly key: string;
  readonly exerciseName: string;
}

const kgToGrams = (kg: number): number => Math.round(kg * 1000);
const gramsToKg = (g: number): number => g / 1000;

export function WorkoutLogger() {
  const { userId } = useAuth();
  const { theme } = useTheme();
  const queryClient = useQueryClient();

  const exercises = useQuery({
    queryKey: [...queryKeys.entries, 'exercises'],
    queryFn: fetchExercises,
    staleTime: Infinity,
  });

  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [reps, setReps] = useState('5');
  const [load, setLoad] = useState('');
  const [isWarmup, setIsWarmup] = useState(false);
  const [draft, setDraft] = useState<readonly DraftSet[]>([]);
  const [validation, setValidation] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (sets: readonly SetInput[]) => {
      if (!userId) throw new Error('Not signed in');
      return logWorkoutWithSets(userId, sets);
    },
    onSuccess: () => {
      setDraft([]);
      void queryClient.invalidateQueries({ queryKey: queryKeys.metrics });
    },
  });

  const list = exercises.data ?? [];
  const selected = list.find((e) => e.id === exerciseId) ?? list[0] ?? null;

  const addSet = (): void => {
    if (!selected) return;
    const repCount = Number(reps);
    const loadKg = Number(load);

    if (!Number.isInteger(repCount) || repCount <= 0) {
      setValidation('Reps must be a whole number above zero');
      return;
    }
    if (!Number.isFinite(loadKg) || loadKg <= 0) {
      setValidation('Enter a weight in kilograms');
      return;
    }
    setValidation(null);

    setDraft((current) => [...current, {
      key: `${Date.now()}-${current.length}`,
      exerciseId: selected.id,
      exerciseName: selected.displayName,
      reps: repCount,
      loadG: kgToGrams(loadKg),
      isWarmup,
    }]);
  };

  const repeatLast = (): void => {
    const last = draft[draft.length - 1];
    if (!last) return;
    setDraft((current) => [...current, { ...last, key: `${Date.now()}-${current.length}` }]);
  };

  const remove = (key: string): void =>
    setDraft((current) => current.filter((s) => s.key !== key));

  // Volume and 1RM are computed by the tested analytics functions, not here.
  const volume = trainingVolumeG(
    draft.map((s) => ({ exerciseSlug: s.exerciseId, reps: s.reps, loadG: s.loadG, isWarmup: s.isWarmup, date: '' })),
  );

  const heaviest = draft
    .filter((s) => !s.isWarmup)
    .reduce<DraftSet | null>((best, s) => (best === null || s.loadG > best.loadG ? s : best), null);
  const oneRepMax = heaviest ? estimateBoth(heaviest.loadG, heaviest.reps) : null;

  const accent = palette.domain.fitness[theme];

  return (
    <Panel
      title="Log a workout"
      footnote="Warm-ups are recorded but excluded from volume — they represent no work."
    >
      {exercises.isLoading && (
        <Text variant="bodySm" className="text-text-tertiary">Loading exercises…</Text>
      )}

      {list.length > 0 && (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
            <View className="flex-row gap-1.5">
              {list.map((e) => {
                const active = e.id === selected?.id;
                return (
                  <Pressable
                    key={e.id}
                    onPress={() => setExerciseId(e.id)}
                    accessibilityRole="button"
                    className={`rounded-md border px-3 py-1.5 ${
                      active ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
                    }`}
                  >
                    <Text
                      variant="caption"
                      className={active ? 'text-brand-primary' : 'text-text-secondary'}
                    >
                      {e.displayName}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View className="flex-row gap-2">
            <View className="flex-1">
              <Field label="Reps" value={reps} onChangeText={setReps} keyboardType="number-pad" />
            </View>
            <View className="flex-1">
              <Field
                label="Weight (kg)"
                value={load}
                onChangeText={setLoad}
                keyboardType="decimal-pad"
                placeholder="100"
                onSubmitEditing={addSet}
              />
            </View>
          </View>

          <Pressable
            onPress={() => setIsWarmup((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isWarmup }}
            className="mb-3 min-h-[44px] flex-row items-center gap-2"
          >
            <View
              className={`h-4 w-4 rounded-sm border ${
                isWarmup ? 'border-brand-primary bg-brand-primary' : 'border-border-strong'
              }`}
            />
            <Text variant="bodySm" className="text-text-secondary">Warm-up set</Text>
          </Pressable>

          {validation && (
            <Text variant="caption" className="mb-2 text-semantic-negative">{validation}</Text>
          )}

          <View className="flex-row gap-2">
            <View className="flex-1">
              <Button label="Add set" onPress={addSet} variant="secondary" />
            </View>
            {draft.length > 0 && (
              <View className="flex-1">
                <Button label="Repeat last" onPress={repeatLast} variant="ghost" />
              </View>
            )}
          </View>
        </>
      )}

      {draft.length > 0 && (
        <View className="mt-4 border-t border-border-subtle pt-3">
          {draft.map((s) => (
            <View
              key={s.key}
              className="flex-row items-center justify-between border-b border-border-subtle py-2 last:border-b-0"
            >
              <View className="flex-row items-center gap-2">
                <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent }} />
                <Text variant="bodySm" className="text-text-primary">{s.exerciseName}</Text>
                {s.isWarmup && (
                  <Text variant="micro" className="text-text-tertiary">warm-up</Text>
                )}
              </View>
              <View className="flex-row items-center gap-3">
                <Text variant="bodySm" numeric className="text-text-secondary">
                  {s.reps} × {gramsToKg(s.loadG)} kg
                </Text>
                <Pressable
                  onPress={() => remove(s.key)}
                  accessibilityRole="button"
                  accessibilityLabel="Remove set"
                  className="p-2"
                >
                  <Trash2 size={13} color={palette.text.tertiary[theme]} />
                </Pressable>
              </View>
            </View>
          ))}

          <View className="mt-3 flex-row items-center justify-between">
            <View>
              <Text variant="micro" className="text-text-tertiary">Working volume</Text>
              <Text variant="headingSm" numeric className="text-text-primary">
                {formatNumber(gramsToKg(volume))} kg
              </Text>
            </View>
            {oneRepMax && (
              <View className="items-end">
                <Text variant="micro" className="text-text-tertiary">Estimated 1RM</Text>
                <Text variant="headingSm" numeric className="text-text-primary">
                  {gramsToKg(oneRepMax.range[0]).toFixed(0)}–
                  {gramsToKg(oneRepMax.range[1]).toFixed(0)} kg
                </Text>
                <Text variant="micro" className="text-text-tertiary">
                  Epley and Brzycki — a model, not a measurement
                </Text>
              </View>
            )}
          </View>

          {save.isError && (
            <Text variant="caption" className="mt-2 text-semantic-negative">
              {userMessageOf(save.error)}
            </Text>
          )}

          <View className="mt-3">
            <Button
              label={`Save workout (${draft.length} set${draft.length === 1 ? '' : 's'})`}
              onPress={() => save.mutate(draft.map(({ exerciseId: id, reps: r, loadG, isWarmup: w }) =>
                ({ exerciseId: id, reps: r, loadG, isWarmup: w }))) }
              loading={save.isPending}
            />
          </View>
        </View>
      )}

      {draft.length === 0 && !exercises.isLoading && (
        <View className="mt-3 flex-row items-center gap-2">
          <Plus size={13} color={palette.text.tertiary[theme]} />
          <Text variant="caption" className="text-text-tertiary">
            Add sets one at a time. Volume and estimated 1RM update as you go.
          </Text>
        </View>
      )}
    </Panel>
  );
}
