import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react-native';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/services/queryKeys';
import {
  createFood, fetchFoods, logMeal, type Food, type MealItemInput, type MealSlot,
} from '@/services/api/meals';
import { macroRatios, totalMacros } from '@/analytics/domain/nutrition';
import { formatNumber, formatPercent } from '@/lib/format';
import { userMessageOf } from '@/lib/errors';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';

interface DraftItem extends MealItemInput {
  readonly key: string;
  readonly food: Food;
}

const SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export function MealLogger() {
  const { userId } = useAuth();
  const { theme } = useTheme();
  const queryClient = useQueryClient();

  const foods = useQuery({
    queryKey: [...queryKeys.entries, 'foods'],
    queryFn: fetchFoods,
    staleTime: 60_000,
  });

  const [slot, setSlot] = useState<MealSlot>('lunch');
  const [foodId, setFoodId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState('150');
  const [draft, setDraft] = useState<readonly DraftItem[]>([]);
  const [validation, setValidation] = useState<string | null>(null);
  const [creatingFood, setCreatingFood] = useState(false);

  const save = useMutation({
    mutationFn: (items: readonly MealItemInput[]) => {
      if (!userId) throw new Error('Not signed in');
      return logMeal(userId, slot, items);
    },
    onSuccess: () => {
      setDraft([]);
      void queryClient.invalidateQueries({ queryKey: queryKeys.metrics });
    },
  });

  const list = foods.data ?? [];
  const selected = list.find((f) => f.id === foodId) ?? list[0] ?? null;

  const addItem = (): void => {
    if (!selected) return;
    const grams = Number(quantity);
    if (!Number.isFinite(grams) || grams <= 0) {
      setValidation('Enter a quantity in grams');
      return;
    }
    setValidation(null);
    setDraft((current) => [...current, {
      key: `${Date.now()}-${current.length}`,
      foodId: selected.id,
      quantityG: grams,
      food: selected,
    }]);
  };

  // Macros come from the tested analytics functions, never recomputed here.
  const totals = totalMacros(draft.map((d) => ({ food: d.food, quantityG: d.quantityG })));
  const ratios = macroRatios(totals);
  const accent = palette.domain.nutrition[theme];

  if (creatingFood) {
    return <FoodComposer onDone={() => setCreatingFood(false)} />;
  }

  return (
    <Panel
      title="Log a meal"
      footnote="Macros are computed from each food's per-100g values and your portion — never entered twice."
    >
      <View className="mb-3 flex-row gap-1.5">
        {SLOTS.map((s) => (
          <Pressable
            key={s}
            onPress={() => setSlot(s)}
            accessibilityRole="button"
            className={`flex-1 items-center rounded-md border px-2 py-2 ${
              s === slot ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
            }`}
          >
            <Text variant="caption" className={s === slot ? 'text-brand-primary' : 'text-text-secondary'}>
              {s}
            </Text>
          </Pressable>
        ))}
      </View>

      {list.length === 0 && !foods.isLoading ? (
        <View className="py-4">
          <Text variant="bodySm" className="text-text-secondary">
            No foods yet. Add one and it stays in your list for next time.
          </Text>
          <View className="mt-3">
            <Button label="Add a food" onPress={() => setCreatingFood(true)} />
          </View>
        </View>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
            <View className="flex-row gap-1.5">
              {list.map((f) => {
                const active = f.id === selected?.id;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => setFoodId(f.id)}
                    accessibilityRole="button"
                    className={`rounded-md border px-3 py-1.5 ${
                      active ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
                    }`}
                  >
                    <Text variant="caption" className={active ? 'text-brand-primary' : 'text-text-secondary'}>
                      {f.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <Field
            label="Quantity (g)"
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="decimal-pad"
            onSubmitEditing={addItem}
          />

          {validation && (
            <Text variant="caption" className="mb-2 text-semantic-negative">{validation}</Text>
          )}

          <View className="flex-row gap-2">
            <View className="flex-1">
              <Button label="Add to meal" onPress={addItem} variant="secondary" />
            </View>
            <View className="flex-1">
              <Button label="New food" onPress={() => setCreatingFood(true)} variant="ghost" />
            </View>
          </View>
        </>
      )}

      {draft.length > 0 && (
        <View className="mt-4 border-t border-border-subtle pt-3">
          {draft.map((d) => (
            <View
              key={d.key}
              className="flex-row items-center justify-between border-b border-border-subtle py-2 last:border-b-0"
            >
              <View className="flex-row items-center gap-2">
                <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent }} />
                <Text variant="bodySm" className="text-text-primary">{d.food.name}</Text>
              </View>
              <View className="flex-row items-center gap-3">
                <Text variant="bodySm" numeric className="text-text-secondary">
                  {d.quantityG} g
                </Text>
                <Pressable
                  onPress={() => setDraft((c) => c.filter((x) => x.key !== d.key))}
                  accessibilityRole="button"
                  accessibilityLabel="Remove item"
                  className="p-2"
                >
                  <Trash2 size={13} color={palette.text.tertiary[theme]} />
                </Pressable>
              </View>
            </View>
          ))}

          <View className="mt-3 flex-row items-end justify-between">
            <View>
              <Text variant="micro" className="text-text-tertiary">Total</Text>
              <Text variant="headingSm" numeric className="text-text-primary">
                {formatNumber(totals.energyKcal)} kcal
              </Text>
            </View>
            {ratios && (
              <View className="items-end">
                <Text variant="micro" className="text-text-tertiary">Share of energy</Text>
                <Text variant="bodySm" numeric className="text-text-secondary">
                  P {formatPercent(ratios.protein)} · C {formatPercent(ratios.carbohydrate)} · F{' '}
                  {formatPercent(ratios.fat)}
                </Text>
                <Text variant="micro" numeric className="text-text-tertiary">
                  {formatNumber(totals.proteinG)} g protein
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
              label={`Save ${slot} (${draft.length} item${draft.length === 1 ? '' : 's'})`}
              onPress={() => save.mutate(draft.map((d) => ({ foodId: d.foodId, quantityG: d.quantityG })))}
              loading={save.isPending}
            />
          </View>
        </View>
      )}
    </Panel>
  );
}

function FoodComposer({ onDone }: { onDone: () => void }) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [validation, setValidation] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => {
      if (!userId) throw new Error('Not signed in');
      return createFood(userId, {
        name: name.trim(),
        energyKcal: Number(kcal),
        proteinG: Number(protein) || 0,
        carbohydrateG: Number(carbs) || 0,
        fatG: Number(fat) || 0,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.entries });
      onDone();
    },
  });

  const submit = (): void => {
    if (name.trim().length === 0) {
      setValidation('Give the food a name');
      return;
    }
    if (!Number.isFinite(Number(kcal)) || Number(kcal) < 0) {
      setValidation('Enter the energy per 100 g');
      return;
    }
    setValidation(null);
    create.mutate();
  };

  return (
    <Panel title="New food" footnote="Values are per 100 g, as printed on the packet">
      <Field label="Name" value={name} onChangeText={setName} placeholder="Greek yoghurt" />
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Field label="kcal / 100g" value={kcal} onChangeText={setKcal} keyboardType="decimal-pad" />
        </View>
        <View className="flex-1">
          <Field label="Protein g" value={protein} onChangeText={setProtein} keyboardType="decimal-pad" />
        </View>
      </View>
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Field label="Carbs g" value={carbs} onChangeText={setCarbs} keyboardType="decimal-pad" />
        </View>
        <View className="flex-1">
          <Field label="Fat g" value={fat} onChangeText={setFat} keyboardType="decimal-pad" />
        </View>
      </View>

      {validation && (
        <Text variant="caption" className="mb-2 text-semantic-negative">{validation}</Text>
      )}
      {create.isError && (
        <Text variant="caption" className="mb-2 text-semantic-negative">
          {userMessageOf(create.error)}
        </Text>
      )}

      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button label="Save food" onPress={submit} loading={create.isPending} />
        </View>
        <View className="flex-1">
          <Button label="Cancel" onPress={onDone} variant="ghost" />
        </View>
      </View>
    </Panel>
  );
}
