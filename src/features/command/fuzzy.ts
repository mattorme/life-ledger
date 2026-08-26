/** Subsequence match, so "dpwk" finds "Deep work". */
export function fuzzyScore(haystack: string, needle: string): number | null {
  if (needle.length === 0) return 0;
  const target = haystack.toLowerCase();
  const query = needle.toLowerCase();

  let score = 0;
  let cursor = 0;
  let lastMatch = -1;

  for (const char of query) {
    const found = target.indexOf(char, cursor);
    if (found === -1) return null;
    // Consecutive characters and word-starts score better.
    if (found === lastMatch + 1) score += 3;
    if (found === 0 || target[found - 1] === ' ' || target[found - 1] === '.') score += 2;
    score += 1;
    lastMatch = found;
    cursor = found + 1;
  }
  return score;
}
