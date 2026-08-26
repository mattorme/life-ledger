export interface Regression {
  readonly slope: number;
  readonly intercept: number;
  readonly r2: number;
  readonly residualStdError: number;
  readonly slopeStdError: number;
  readonly n: number;
  readonly meanX: number;
  readonly sumSqDevX: number;
}

/** Ordinary least squares. Returns null below 3 points or with no x-variance. */
export function linearRegression(
  xs: readonly number[],
  ys: readonly number[],
): Regression | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return null;

  let sx = 0, sy = 0;
  for (let i = 0; i < n; i++) { sx += xs[i] as number; sy += ys[i] as number; }
  const meanX = sx / n;
  const meanY = sy / n;

  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = (xs[i] as number) - meanX;
    sxx += dx * dx;
    sxy += dx * ((ys[i] as number) - meanY);
  }
  if (sxx === 0) return null;

  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;

  let ssRes = 0, ssTot = 0;
  for (let i = 0; i < n; i++) {
    const predicted = intercept + slope * (xs[i] as number);
    ssRes += ((ys[i] as number) - predicted) ** 2;
    ssTot += ((ys[i] as number) - meanY) ** 2;
  }

  const residualStdError = n > 2 ? Math.sqrt(ssRes / (n - 2)) : 0;

  return {
    slope,
    intercept,
    r2: ssTot === 0 ? (ssRes === 0 ? 1 : 0) : 1 - ssRes / ssTot,
    residualStdError,
    slopeStdError: residualStdError / Math.sqrt(sxx),
    n,
    meanX,
    sumSqDevX: sxx,
  };
}

/** Two-sided p-value for slope = 0, via a t approximation. */
export function slopePValue(r: Regression): number {
  if (r.slopeStdError === 0) return 0;
  return tTestPValue(Math.abs(r.slope / r.slopeStdError), r.n - 2);
}

/**
 * Two-sided p-value for a t statistic. Uses the incomplete beta function;
 * accurate enough for the display thresholds we gate on.
 */
export function tTestPValue(t: number, df: number): number {
  if (df <= 0) return 1;
  const x = df / (df + t * t);
  return clamp01(incompleteBeta(x, df / 2, 0.5));
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

function logGamma(z: number): number {
  const g = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  const zz = z - 1;
  let x = 0.99999999999980993;
  for (let i = 0; i < g.length; i++) x += (g[i] as number) / (zz + i + 1);
  const t = zz + g.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zz + 0.5) * Math.log(t) - t + Math.log(x);
}

function incompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
  );
  const useComplement = x > (a + 1) / (a + b + 2);
  if (useComplement) return 1 - incompleteBeta(1 - x, b, a);

  // Lentz's algorithm for the continued fraction.
  let f = 1, c = 1, d = 0;
  for (let i = 0; i <= 200; i++) {
    const m = Math.floor(i / 2);
    let numerator: number;
    if (i === 0) numerator = 1;
    else if (i % 2 === 0) numerator = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m));
    else numerator = -((a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));

    d = 1 + numerator * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    d = 1 / d;

    c = 1 + numerator / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;

    const cd = c * d;
    f *= cd;
    if (Math.abs(1 - cd) < 1e-10) break;
  }
  return (front * (f - 1)) / a;
}
