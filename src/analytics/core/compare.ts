import type { Direction, Series } from '../types';
import { headline } from './descriptive';

export type ComparisonBasis = 'previous' | 'average' | 'best' | 'goal';
export type Sentiment = 'positive' | 'negative' | 'neutral';

export interface Comparison {
  readonly basis: ComparisonBasis;
  readonly current: number | null;
  readonly reference: number | null;
  readonly absolute: number | null;
  /** Null when the base is zero — never Infinity. */
  readonly percent: number | null;
  readonly sentiment: Sentiment;
  /** Set when the comparison is not trustworthy enough to display plainly. */
  readonly caveat: string | null;
}

const sentimentOf = (delta: number | null, direction: Direction): Sentiment => {
  if (delta === null || delta === 0) return 'neutral';
  switch (direction) {
    case 'higher_better': return delta > 0 ? 'positive' : 'negative';
    case 'lower_better': return delta > 0 ? 'negative' : 'positive';
    case 'target_band':
    case 'neutral': return 'neutral';
  }
};

export function compare(
  current: Series,
  reference: Series | null,
  basis: ComparisonBasis,
  referenceValue?: number | null,
): Comparison {
  const cur = headline(current);
  const ref = referenceValue !== undefined ? referenceValue : reference ? headline(reference) : null;

  const absolute = cur !== null && ref !== null ? cur - ref : null;
  const percent = absolute !== null && ref !== null && ref !== 0 ? absolute / Math.abs(ref) : null;

  let caveat: string | null = null;
  if (reference && reference.coverage < 0.5) {
    caveat = `Comparison period only ${Math.round(reference.coverage * 100)}% logged`;
  } else if (ref === 0) {
    caveat = 'No activity in the comparison period';
  }

  return {
    basis,
    current: cur,
    reference: ref,
    absolute,
    percent,
    sentiment: sentimentOf(absolute, current.metric.direction),
    caveat,
  };
}
