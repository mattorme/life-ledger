export interface SamplePoint {
  readonly date: string;
  readonly value: number | null;
}

/**
 * Largest-Triangle-Three-Buckets.
 *
 * Naive stride sampling drops peaks — a five-year daily series thinned to 400
 * points loses exactly the spikes a user is looking for. LTTB picks, from
 * each bucket, the point forming the largest triangle with its neighbours,
 * which preserves visual shape at a fraction of the points.
 * See docs/08-risks-security-scalability.md S3.
 */
export function lttb(data: readonly SamplePoint[], threshold: number): readonly SamplePoint[] {
  if (threshold >= data.length || threshold < 3) return [...data];

  // Gaps are meaningful and must survive: they are extracted, the real points
  // are thinned, and the gaps are put back in date order.
  const real: { point: SamplePoint; index: number }[] = [];
  const gaps: SamplePoint[] = [];
  data.forEach((point, index) => {
    if (point.value === null) gaps.push(point);
    else real.push({ point, index });
  });

  if (real.length <= threshold) return [...data];

  const sampled: SamplePoint[] = [];
  const bucketSize = (real.length - 2) / (threshold - 2);

  sampled.push(real[0]!.point);
  let previous = 0;

  for (let i = 0; i < threshold - 2; i++) {
    const nextStart = Math.floor((i + 1) * bucketSize) + 1;
    const nextEnd = Math.min(Math.floor((i + 2) * bucketSize) + 1, real.length);

    // Average of the next bucket forms the far vertex of the triangle.
    let avgX = 0;
    let avgY = 0;
    const nextCount = Math.max(1, nextEnd - nextStart);
    for (let j = nextStart; j < nextEnd; j++) {
      avgX += real[j]!.index;
      avgY += real[j]!.point.value as number;
    }
    avgX /= nextCount;
    avgY /= nextCount;

    const rangeStart = Math.floor(i * bucketSize) + 1;
    const rangeEnd = Math.floor((i + 1) * bucketSize) + 1;

    const pointAX = real[previous]!.index;
    const pointAY = real[previous]!.point.value as number;

    let maxArea = -1;
    let chosen = rangeStart;

    for (let j = rangeStart; j < Math.min(rangeEnd, real.length); j++) {
      const area = Math.abs(
        (pointAX - avgX) * ((real[j]!.point.value as number) - pointAY) -
        (pointAX - real[j]!.index) * (avgY - pointAY),
      ) / 2;

      if (area > maxArea) {
        maxArea = area;
        chosen = j;
      }
    }

    sampled.push(real[chosen]!.point);
    previous = chosen;
  }

  sampled.push(real[real.length - 1]!.point);

  return [...sampled, ...gaps].sort((a, b) => a.date.localeCompare(b.date));
}
