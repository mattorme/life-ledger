/**
 * Nutrition arithmetic. Macros are derived from foods and portions — never
 * entered twice, which is what keeps them internally consistent.
 */

export interface FoodMacros {
  /** All per 100 g. */
  readonly energyKcal: number;
  readonly proteinG: number;
  readonly carbohydrateG: number;
  readonly fatG: number;
}

export interface Portion {
  readonly food: FoodMacros;
  readonly quantityG: number;
}

export interface MacroTotals {
  readonly energyKcal: number;
  readonly proteinG: number;
  readonly carbohydrateG: number;
  readonly fatG: number;
}

export function totalMacros(portions: readonly Portion[]): MacroTotals {
  return portions.reduce<MacroTotals>(
    (total, p) => {
      const scale = p.quantityG / 100;
      return {
        energyKcal: total.energyKcal + p.food.energyKcal * scale,
        proteinG: total.proteinG + p.food.proteinG * scale,
        carbohydrateG: total.carbohydrateG + p.food.carbohydrateG * scale,
        fatG: total.fatG + p.food.fatG * scale,
      };
    },
    { energyKcal: 0, proteinG: 0, carbohydrateG: 0, fatG: 0 },
  );
}

/** Atwater factors: protein and carbohydrate 4 kcal/g, fat 9 kcal/g. */
export const KCAL_PER_GRAM = { protein: 4, carbohydrate: 4, fat: 9 } as const;

export interface MacroRatios {
  readonly protein: number;
  readonly carbohydrate: number;
  readonly fat: number;
}

/**
 * Share of energy from each macro — by calories, not by grams. Splitting by
 * mass makes fat look like a third of what it contributes.
 */
export function macroRatios(totals: MacroTotals): MacroRatios | null {
  const fromProtein = totals.proteinG * KCAL_PER_GRAM.protein;
  const fromCarbs = totals.carbohydrateG * KCAL_PER_GRAM.carbohydrate;
  const fromFat = totals.fatG * KCAL_PER_GRAM.fat;
  const total = fromProtein + fromCarbs + fromFat;

  if (total <= 0) return null;
  return {
    protein: fromProtein / total,
    carbohydrate: fromCarbs / total,
    fat: fromFat / total,
  };
}

/** Protein per kilogram of body mass — the figure that actually guides intake. */
export function proteinPerKg(proteinG: number, bodyMassG: number): number | null {
  if (bodyMassG <= 0) return null;
  return proteinG / (bodyMassG / 1000);
}
