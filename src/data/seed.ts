import { rangeOfDays, shiftDays, todayLocal, type LocalDate } from '@/lib/date';
import type { DailyRollup } from '@/analytics/types';

/**
 * Deterministic sample history, standing in for Supabase until the backend
 * lands. The analytics computed over it are real — only the source is seeded.
 *
 * Patterns are deliberate so the correlation engine has genuine structure to
 * find (and so its FDR gate has genuine noise to reject):
 *   sleep → next-day focus, deep work and mood
 *   weekday/weekend rhythm across work and training
 *   a slow upward trend in training volume and net worth
 *   realistic gaps — nutrition and wellbeing are not logged every day
 */

/** Mulberry32 — small, fast, and reproducible across platforms. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HISTORY_DAYS = 540;

const row = (slug: string, date: LocalDate, value: number): DailyRollup => ({
  metricSlug: slug, date, total: value, n: 1,
  mean: value, min: value, max: value, last: value,
});

export interface SeedData {
  readonly rollups: Readonly<Record<string, readonly DailyRollup[]>>;
  readonly from: LocalDate;
  readonly to: LocalDate;
}

interface DayContext {
  readonly date: LocalDate;
  readonly isWeekend: boolean;
  readonly dow: number;
  readonly progress: number;
  readonly sleepEffect: number;
  readonly trains: boolean;
  readonly noise: () => number;
  readonly random: () => number;
}

type Push = (slug: string, date: LocalDate, value: number) => void;

const seedWork = (c: DayContext, push: Push): void => {
  if (c.isWeekend || c.random() <= 0.05) return;

  const hours = Math.max(2, Math.min(12, 7.6 + c.sleepEffect * 1.1 + c.noise() * 1.6 + c.progress * 0.5));
  push('work.hours_s', c.date, Math.round(hours * 3600));

  const billableRatio = Math.max(0.35, Math.min(0.92, 0.68 + c.noise() * 0.22 + c.progress * 0.08));
  push('work.billable_s', c.date, Math.round(hours * billableRatio * 3600));

  const deepRatio = Math.max(0.1, Math.min(0.62, 0.3 + c.sleepEffect * 0.16 + c.noise() * 0.16));
  push('work.deep_work_s', c.date, Math.round(hours * deepRatio * 3600));
  push('work.meeting_s', c.date, Math.round(hours * Math.max(0.05, 0.22 + c.noise() * 0.18) * 3600));

  const rateMinor = 14_500 + Math.round(c.progress * 2_500);
  push('work.income_accrued_minor', c.date, Math.round(hours * billableRatio * rateMinor));
};

const seedFitness = (c: DayContext, push: Push): void => {
  if (!c.trains) return;
  push('fitness.workouts', c.date, 1);
  const volume = (9_200 + c.progress * 4_400 + c.noise() * 2_600) * (c.isWeekend ? 1.12 : 1);
  push('fitness.training_volume_g', c.date, Math.round(Math.max(2_000, volume) * 1000));
};

const seedNutrition = (c: DayContext, push: Push): void => {
  if (c.random() <= 0.19) return;
  push('nutrition.energy_kcal', c.date, Math.round(2_380 + (c.trains ? 260 : 0) + c.noise() * 620));
  push('nutrition.protein_g', c.date, Math.round(Math.max(70, 158 + c.noise() * 54)));
};

const seedLearning = (c: DayContext, push: Push): void => {
  if (c.random() <= (c.isWeekend ? 0.5 : 0.38)) return;
  push('learning.study_s', c.date, Math.round(Math.max(0.25, 1.05 + c.noise() * 1.1) * 3600));
};

const seedWellbeing = (c: DayContext, push: Push): void => {
  if (c.random() <= 0.22) return;
  const focus = Math.max(1, Math.min(10, 6.4 + c.sleepEffect * 2.3 + c.noise() * 1.7));
  push('wellbeing.focus', c.date, Math.round(focus * 10) / 10);
  const mood = Math.max(1, Math.min(10, 6.8 + c.sleepEffect * 1.5 + (c.trains ? 0.5 : -0.1) + c.noise() * 1.5));
  push('wellbeing.mood', c.date, Math.round(mood * 10) / 10);
};

export function generateSeed(today: LocalDate = todayLocal()): SeedData {
  const from = shiftDays(today, -(HISTORY_DAYS - 1));
  const days = rangeOfDays(from, today);
  const random = rng(20260826);
  const noise = () => random() - 0.5;

  const out: Record<string, DailyRollup[]> = {};
  const push: Push = (slug, date, value) => {
    (out[slug] ??= []).push(row(slug, date, value));
  };

  // Carried state, so metrics evolve rather than jitter independently.
  let bodyMassG = 78_400;
  let netWorthMinor = 4_120_000; // $41,200
  let prevSleepH = 7.4;

  days.forEach((date, i) => {
    const dow = new Date(`${date}T00:00:00`).getDay();
    const isWeekend = dow === 0 || dow === 6;
    const progress = i / HISTORY_DAYS;

    // Sleep is the upstream driver; yesterday's sleep shapes today's output,
    // which is the lagged relationship the correlation view looks for.
    const sleepH = Math.max(
      4.2,
      Math.min(9.6, (isWeekend ? 8.1 : 7.2) + noise() * 1.9 - (dow === 1 ? 0.4 : 0)),
    );
    if (random() > 0.06) push('sleep.duration_s', date, Math.round(sleepH * 3600));

    const trains = dow !== 0 && random() > (isWeekend ? 0.45 : 0.32);
    const context: DayContext = {
      date, isWeekend, dow, progress,
      sleepEffect: (prevSleepH - 7.2) / 2,
      trains, noise, random,
    };

    seedWork(context, push);
    seedFitness(context, push);
    seedNutrition(context, push);
    seedLearning(context, push);
    seedWellbeing(context, push);

    bodyMassG = Math.max(
      72_000,
      Math.min(85_000, bodyMassG + Math.round(noise() * 220) - 8 + (trains ? -14 : 6)),
    );
    if (random() > 0.28) push('fitness.body_mass_g', date, bodyMassG);

    netWorthMinor += Math.round(9_800 + progress * 5_200 + noise() * 26_000);
    if (dow === 1 || i === days.length - 1) push('finance.net_worth_minor', date, netWorthMinor);

    prevSleepH = sleepH;
  });

  return { rollups: out, from, to: today };
}

let cached: SeedData | null = null;
export const seed = (): SeedData => (cached ??= generateSeed());
