import { describe, expect, it } from 'vitest';
import { estimateLevelHorizon, skillBalance } from '../domain/languages';

const base = {
  target: 'B1' as const,
  startingLevel: null,
  hoursDone: 120,
  hoursPerWeek: 5,
  weeksObserved: 24,
  today: '2026-08-27',
};

describe('estimateLevelHorizon', () => {
  it('returns a range of dates, never a single day', () => {
    const estimate = estimateLevelHorizon(base);
    expect(estimate.projectedRange).not.toBeNull();
    expect(estimate.projectedRange?.earliest).not.toBe(estimate.projectedRange?.latest);
  });

  it('never claims more than low confidence, however much data there is', () => {
    const estimate = estimateLevelHorizon({ ...base, hoursDone: 300, weeksObserved: 200 });
    // An institutional hour band is not a prediction about one person, so
    // there is no amount of data that earns 'moderate' or 'high'.
    expect(estimate.confidence).toBe('low');
  });

  it('refuses a horizon below the data floor', () => {
    expect(estimateLevelHorizon({ ...base, hoursDone: 5 }).confidence).toBe('insufficient');
    expect(estimateLevelHorizon({ ...base, weeksObserved: 2 }).confidence).toBe('insufficient');
    expect(estimateLevelHorizon({ ...base, hoursDone: 5 }).projectedRange).toBeNull();
  });

  it('refuses when no study is happening rather than projecting to infinity', () => {
    const stalled = estimateLevelHorizon({ ...base, hoursPerWeek: 0 });
    expect(stalled.projectedRange).toBeNull();
    expect(stalled.confidence).toBe('insufficient');
  });

  it('credits prior knowledge instead of treating a B1 starter as a beginner', () => {
    const beginner = estimateLevelHorizon(base);
    const experienced = estimateLevelHorizon({ ...base, startingLevel: 'A2' });
    expect(experienced.hoursDone).toBeGreaterThan(beginner.hoursDone);
    expect(experienced.hoursRemaining[0]).toBeLessThan(beginner.hoursRemaining[0]);
  });

  it('says so when the guideline hours are already passed', () => {
    const past = estimateLevelHorizon({ ...base, hoursDone: 900 });
    expect(past.hoursRemaining).toEqual([0, 0]);
    expect(past.projectedRange).toBeNull();
    expect(past.caveats[0]).toMatch(/passed the guideline hours/);
  });

  it('always carries the caveat that this is not about the learner', () => {
    const estimate = estimateLevelHorizon(base);
    expect(estimate.caveats.join(' ')).toMatch(/not on your results/);
  });

  it('takes longer at a higher target', () => {
    const b1 = estimateLevelHorizon(base);
    const c1 = estimateLevelHorizon({ ...base, target: 'C1' });
    expect(c1.hoursRemaining[0]).toBeGreaterThan(b1.hoursRemaining[0]);
  });
});

describe('skillBalance', () => {
  it('reports where the time actually went', () => {
    const split = skillBalance([
      { skill: 'listening', durationS: 3600 },
      { skill: 'listening', durationS: 1800 },
      { skill: 'speaking', durationS: 1800 },
    ]);
    expect(split[0]).toMatchObject({ skill: 'listening', seconds: 5400 });
    expect(split[0]?.share).toBeCloseTo(0.75);
  });

  it('returns nothing for no sessions rather than dividing by zero', () => {
    expect(skillBalance([])).toEqual([]);
    expect(skillBalance([{ skill: 'reading', durationS: 0 }])).toEqual([]);
  });
});
