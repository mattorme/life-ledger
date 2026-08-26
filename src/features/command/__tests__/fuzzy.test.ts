import { describe, expect, it } from 'vitest';
import { fuzzyScore } from '../fuzzy';

describe('fuzzyScore', () => {
  it('matches a subsequence, so "dpwk" finds "Deep work"', () => {
    expect(fuzzyScore('Deep work', 'dpwk')).not.toBeNull();
  });

  it('rejects characters that are not present in order', () => {
    expect(fuzzyScore('Deep work', 'zzz')).toBeNull();
    expect(fuzzyScore('Deep work', 'krow')).toBeNull();
  });

  it('scores a contiguous prefix above a scattered match', () => {
    const prefix = fuzzyScore('Deep work', 'deep') as number;
    const scattered = fuzzyScore('Deep work', 'dwk') as number;
    expect(prefix).toBeGreaterThan(scattered);
  });

  it('rewards word starts', () => {
    const wordStarts = fuzzyScore('Training volume', 'tv') as number;
    const midWord = fuzzyScore('Training volume', 'ra') as number;
    expect(wordStarts).toBeGreaterThan(midWord);
  });

  it('is case-insensitive', () => {
    expect(fuzzyScore('Deep work', 'DEEP')).toEqual(fuzzyScore('Deep work', 'deep'));
  });

  it('treats an empty query as a match with no score', () => {
    expect(fuzzyScore('anything', '')).toBe(0);
  });
});
