import { formatDuration, formatMoney, formatNumber } from '@/lib/format';
import { money } from '@/lib/money';

/** Canonical SI in, display units out. Storage never holds a converted value. */
export const FORMATTERS: Readonly<Record<string, (v: number) => string>> = {
  'work.hours_s': (v) => formatDuration(v),
  'work.billable_s': (v) => formatDuration(v),
  'work.deep_work_s': (v) => formatDuration(v),
  'work.meeting_s': (v) => formatDuration(v),
  'sleep.duration_s': (v) => formatDuration(v),
  'learning.study_s': (v) => formatDuration(v),
  'work.income_accrued_minor': (v) => formatMoney(money(Math.round(v)), { compact: true }),
  'finance.net_worth_minor': (v) => formatMoney(money(Math.round(v)), { compact: true }),
  'fitness.training_volume_g': (v) => `${formatNumber(v / 1000, { compact: true })} kg`,
  'fitness.body_mass_g': (v) => `${(v / 1000).toFixed(1)} kg`,
  'nutrition.protein_g': (v) => `${formatNumber(v)} g`,
  'nutrition.energy_kcal': (v) => `${formatNumber(v)} kcal`,
  'fitness.workouts': (v) => formatNumber(v),
  'wellbeing.focus': (v) => v.toFixed(1),
  'wellbeing.mood': (v) => v.toFixed(1),
};

export const formatFor = (slug: string): ((v: number) => string) =>
  FORMATTERS[slug] ?? ((v: number) => formatNumber(v, { decimals: 1 }));

/** Compact axis labels — full precision belongs in the tooltip. */
export const axisFormatFor = (slug: string): ((v: number) => string) => {
  if (slug.endsWith('_s')) return (v) => `${(v / 3600).toFixed(1)}h`;
  if (slug.endsWith('_minor')) return (v) => formatNumber(v / 100, { compact: true });
  if (slug === 'fitness.training_volume_g') return (v) => formatNumber(v / 1000, { compact: true });
  if (slug === 'fitness.body_mass_g') return (v) => (v / 1000).toFixed(0);
  return (v) => formatNumber(v, { compact: true });
};
