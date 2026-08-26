/**
 * Guard against the model stating a figure that is not in the evidence.
 *
 * This is a heuristic, not a proof. It catches the failure that matters —
 * a confident number nobody computed — while tolerating the arithmetic a
 * narrator legitimately does: rounding, converting seconds to hours, turning
 * a ratio into a percentage. See docs/08 §2.4.
 */

export interface VerificationResult {
  readonly ok: boolean;
  /** Figures in the text with no support in the evidence. */
  readonly unsupported: readonly number[];
  readonly checked: number;
}

/**
 * Small integers, years and ordinals are excluded. They appear constantly in
 * ordinary prose ("the last 7 days", "3 of your goals", "2026") and checking
 * them would produce noise without catching fabrication.
 */
const isTrivial = (value: number): boolean =>
  Number.isInteger(value) && (Math.abs(value) <= 31 || (value >= 1900 && value <= 2100));

/** Every number anywhere in the tool results, however nested. */
export function collectNumbers(value: unknown, into: Set<number> = new Set()): Set<number> {
  if (typeof value === 'number' && Number.isFinite(value)) {
    into.add(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectNumbers(item, into);
  } else if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value)) collectNumbers(item, into);
  } else if (typeof value === 'string') {
    // Numbers embedded in strings (dates, window labels) still count as evidence.
    for (const match of value.matchAll(/-?\d+(?:\.\d+)?/g)) {
      const parsed = Number(match[0]);
      if (Number.isFinite(parsed)) into.add(parsed);
    }
  }
  return into;
}

/** Figures a narrator may legitimately derive from one evidence value. */
function derivations(source: number): readonly number[] {
  return [
    source,
    source / 60,        // seconds to minutes
    source / 3600,      // seconds to hours
    source / 1000,      // grams to kilograms
    source / 100,       // minor units to major
    source * 100,       // ratio to percentage
  ];
}

const RELATIVE_TOLERANCE = 0.015;

function isSupported(claim: number, evidence: ReadonlySet<number>): boolean {
  const magnitude = Math.max(Math.abs(claim), 1);
  const tolerance = magnitude * RELATIVE_TOLERANCE;

  for (const source of evidence) {
    for (const candidate of derivations(source)) {
      if (Math.abs(candidate - claim) <= tolerance) return true;
      // Also accept the claim as a rounded form of the candidate.
      if (Math.round(candidate) === claim) return true;
      if (Number(candidate.toFixed(1)) === claim) return true;
    }
  }
  return false;
}

export function extractFigures(text: string): readonly number[] {
  // Strip thousands separators so "1,234" reads as one figure, not two.
  const normalised = text.replace(/(\d),(?=\d{3}\b)/g, '$1');
  const figures: number[] = [];

  for (const match of normalised.matchAll(/-?\d+(?:\.\d+)?/g)) {
    const value = Number(match[0]);
    if (Number.isFinite(value) && !isTrivial(value)) figures.push(value);
  }
  return figures;
}

export function verifyFigures(text: string, evidence: readonly unknown[]): VerificationResult {
  const claims = extractFigures(text);
  const available = collectNumbers(evidence);

  const unsupported = claims.filter((claim) => !isSupported(claim, available));

  return { ok: unsupported.length === 0, unsupported, checked: claims.length };
}
