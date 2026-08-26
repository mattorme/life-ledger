import { supabase } from '@/services/supabase/client';
import { fromPostgrest } from '@/lib/errors';
import { deviceTimeZone } from '@/lib/timezone';
import { toLocalDate } from '@/lib/date';

const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

export interface Food {
  readonly id: string;
  readonly name: string;
  /** Per 100 g. A portion scales these; macros are never entered twice. */
  readonly energyKcal: number;
  readonly proteinG: number;
  readonly carbohydrateG: number;
  readonly fatG: number;
}

export async function fetchFoods(): Promise<readonly Food[]> {
  const { data, error } = await supabase
    .from('foods')
    .select('id, name, energy_kcal, protein_g, carbohydrate_g, fat_g')
    .order('name');
  if (error) throw fromPostgrest(error);

  return (data ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    energyKcal: Number(f.energy_kcal),
    proteinG: Number(f.protein_g),
    carbohydrateG: Number(f.carbohydrate_g),
    fatG: Number(f.fat_g),
  }));
}

export interface CreateFoodInput {
  readonly name: string;
  readonly energyKcal: number;
  readonly proteinG: number;
  readonly carbohydrateG: number;
  readonly fatG: number;
}

export async function createFood(userId: string, input: CreateFoodInput): Promise<string> {
  const id = newId();
  const { error } = await supabase.from('foods').insert({
    id,
    user_id: userId,
    name: input.name,
    energy_kcal: input.energyKcal,
    protein_g: input.proteinG,
    carbohydrate_g: input.carbohydrateG,
    fat_g: input.fatG,
  });
  if (error) throw fromPostgrest(error);
  return id;
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'other';

export interface MealItemInput {
  readonly foodId: string;
  readonly quantityG: number;
}

export async function logMeal(
  userId: string,
  slot: MealSlot,
  items: readonly MealItemInput[],
): Promise<string> {
  if (items.length === 0) throw new Error('A meal needs at least one item');

  const mealId = newId();
  const now = new Date();

  const { error: mealError } = await supabase.from('meals').insert({
    id: mealId,
    user_id: userId,
    eaten_at: now.toISOString(),
    tz: deviceTimeZone(),
    local_date: toLocalDate(now),
    slot,
  });
  if (mealError) throw fromPostgrest(mealError);

  const { error: itemsError } = await supabase.from('meal_items').insert(
    items.map((i) => ({
      id: newId(),
      user_id: userId,
      meal_id: mealId,
      food_id: i.foodId,
      quantity_g: i.quantityG,
    })),
  );
  if (itemsError) throw fromPostgrest(itemsError);

  return mealId;
}
