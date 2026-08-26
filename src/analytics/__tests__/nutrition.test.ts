import { describe, expect, it } from 'vitest';
import { macroRatios, proteinPerKg, totalMacros, type Portion } from '../domain/nutrition';

const chicken = { energyKcal: 165, proteinG: 31, carbohydrateG: 0, fatG: 3.6 };
const rice = { energyKcal: 130, proteinG: 2.7, carbohydrateG: 28, fatG: 0.3 };

describe('totalMacros', () => {
  it('scales a food by portion size', () => {
    const totals = totalMacros([{ food: chicken, quantityG: 200 }]);
    expect(totals.energyKcal).toBeCloseTo(330);
    expect(totals.proteinG).toBeCloseTo(62);
  });

  it('sums across a plate', () => {
    const portions: Portion[] = [
      { food: chicken, quantityG: 150 },
      { food: rice, quantityG: 200 },
    ];
    const totals = totalMacros(portions);
    expect(totals.energyKcal).toBeCloseTo(247.5 + 260);
    expect(totals.carbohydrateG).toBeCloseTo(56);
  });

  it('returns zeroes for an empty plate rather than NaN', () => {
    expect(totalMacros([])).toEqual({ energyKcal: 0, proteinG: 0, carbohydrateG: 0, fatG: 0 });
  });

  it('handles a partial portion', () => {
    expect(totalMacros([{ food: chicken, quantityG: 50 }]).proteinG).toBeCloseTo(15.5);
  });
});

describe('macroRatios', () => {
  it('splits by energy, not by mass', () => {
    // 25g protein (100 kcal), 25g carbs (100 kcal), 25g fat (225 kcal)
    const ratios = macroRatios({ energyKcal: 425, proteinG: 25, carbohydrateG: 25, fatG: 25 });
    expect(ratios?.fat).toBeCloseTo(225 / 425);
    // By mass all three would be a third; by energy fat is over half.
    expect(ratios?.fat).toBeGreaterThan(0.5);
  });

  it('sums to one', () => {
    const ratios = macroRatios({ energyKcal: 2000, proteinG: 150, carbohydrateG: 200, fatG: 70 });
    const sum = (ratios?.protein ?? 0) + (ratios?.carbohydrate ?? 0) + (ratios?.fat ?? 0);
    expect(sum).toBeCloseTo(1);
  });

  it('returns null rather than dividing by zero', () => {
    expect(macroRatios({ energyKcal: 0, proteinG: 0, carbohydrateG: 0, fatG: 0 })).toBeNull();
  });
});

describe('proteinPerKg', () => {
  it('divides by body mass in kilograms', () => {
    expect(proteinPerKg(160, 80_000)).toBeCloseTo(2);
  });

  it('returns null when body mass is unknown', () => {
    expect(proteinPerKg(160, 0)).toBeNull();
  });
});
