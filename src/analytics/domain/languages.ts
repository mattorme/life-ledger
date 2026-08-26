/**
 * Language progress. The one place in this product where a naive projection
 * would be most motivating and most wrong: hours studied does not map
 * linearly to proficiency. See docs/05-projections-engine.md §2.
 */

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export const CEFR_ORDER: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/**
 * Published guideline hour bands for a English-speaking learner of a
 * "category I" language (Spanish, French, Italian). These are reference
 * ranges from institutional curricula, not a formula — a learner's method,
 * prior languages and immersion dominate the outcome.
 */
const GUIDELINE_HOURS: Readonly<Record<CefrLevel, readonly [number, number]>> = {
  A1: [70, 100],
  A2: [160, 220],
  B1: [350, 450],
  B2: [520, 700],
  C1: [750, 1000],
  C2: [1000, 1300],
};

export interface LevelEstimate {
  readonly level: CefrLevel;
  readonly hoursRequired: readonly [number, number];
  readonly hoursDone: number;
  readonly hoursRemaining: readonly [number, number];
  /** Range of dates, never a single day. */
  readonly projectedRange: { readonly earliest: string; readonly latest: string } | null;
  readonly confidence: 'insufficient' | 'low';
  readonly caveats: readonly string[];
}

const addDays = (from: string, days: number): string =>
  new Date(Date.parse(from) + days * 86_400_000).toISOString().slice(0, 10);

/** Minimum recent study before any horizon is offered at all. */
const MIN_HOURS_FOR_ESTIMATE = 20;
const MIN_WEEKS_OF_DATA = 4;

/**
 * A range of dates for reaching a target level, or a refusal.
 *
 * Confidence is capped at 'low' by construction. There is no amount of
 * personal data that makes an institutional hour band a prediction about one
 * individual, so the engine never claims more than that.
 */
export function estimateLevelHorizon(input: {
  readonly target: CefrLevel;
  readonly startingLevel: CefrLevel | null;
  readonly hoursDone: number;
  readonly hoursPerWeek: number;
  readonly weeksObserved: number;
  readonly today: string;
}): LevelEstimate {
  const band = GUIDELINE_HOURS[input.target];
  const caveats = [
    'Based on published guideline hours for a typical learner, not on your results.',
    'Method, prior languages and immersion affect this more than hours do.',
  ];

  // Credit for prior knowledge, so a B1 starter is not treated as a beginner.
  const creditedHours = input.startingLevel
    ? input.hoursDone + GUIDELINE_HOURS[input.startingLevel][0]
    : input.hoursDone;

  const remaining: readonly [number, number] = [
    Math.max(0, band[0] - creditedHours),
    Math.max(0, band[1] - creditedHours),
  ];

  const tooLittleData =
    input.hoursDone < MIN_HOURS_FOR_ESTIMATE ||
    input.weeksObserved < MIN_WEEKS_OF_DATA ||
    input.hoursPerWeek <= 0;

  if (tooLittleData) {
    return {
      level: input.target,
      hoursRequired: band,
      hoursDone: creditedHours,
      hoursRemaining: remaining,
      projectedRange: null,
      confidence: 'insufficient',
      caveats: [
        `Needs at least ${MIN_HOURS_FOR_ESTIMATE} hours logged over ${MIN_WEEKS_OF_DATA} weeks before a horizon is worth showing.`,
        ...caveats,
      ],
    };
  }

  if (remaining[1] === 0) {
    return {
      level: input.target,
      hoursRequired: band,
      hoursDone: creditedHours,
      hoursRemaining: remaining,
      projectedRange: null,
      confidence: 'low',
      caveats: ['You have passed the guideline hours for this level.', ...caveats],
    };
  }

  return {
    level: input.target,
    hoursRequired: band,
    hoursDone: creditedHours,
    hoursRemaining: remaining,
    projectedRange: {
      earliest: addDays(input.today, Math.ceil((remaining[0] / input.hoursPerWeek) * 7)),
      latest: addDays(input.today, Math.ceil((remaining[1] / input.hoursPerWeek) * 7)),
    },
    // Never higher. An institutional band is not a prediction about a person.
    confidence: 'low',
    caveats,
  };
}

export interface SkillSplit {
  readonly skill: string;
  readonly seconds: number;
  readonly share: number;
}

/** Where the time actually went, which is usually not where the learner thinks. */
export function skillBalance(
  sessions: readonly { skill: string; durationS: number }[],
): readonly SkillSplit[] {
  const total = sessions.reduce((sum, s) => sum + s.durationS, 0);
  if (total === 0) return [];

  const bySkill = new Map<string, number>();
  for (const s of sessions) {
    bySkill.set(s.skill, (bySkill.get(s.skill) ?? 0) + s.durationS);
  }

  return [...bySkill.entries()]
    .map(([skill, seconds]) => ({ skill, seconds, share: seconds / total }))
    .sort((a, b) => b.seconds - a.seconds);
}
