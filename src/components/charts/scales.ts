import { scaleLinear, scaleTime } from 'd3-scale';
import { area, line, curveMonotoneX } from 'd3-shape';
import { parseLocalDate, type LocalDate } from '@/lib/date';
import type { Point } from '@/analytics/types';

export interface ChartDatum {
  readonly date: LocalDate;
  readonly value: number | null;
}

export interface ChartGeometry {
  readonly width: number;
  readonly height: number;
  readonly padding: { top: number; right: number; bottom: number; left: number };
  readonly innerWidth: number;
  readonly innerHeight: number;
  readonly x: (d: LocalDate) => number;
  readonly y: (v: number) => number;
  readonly yDomain: readonly [number, number];
  readonly ticks: readonly number[];
}

export interface GeometryOptions {
  readonly width: number;
  readonly height: number;
  readonly padding?: Partial<ChartGeometry['padding']>;
  /** Magnitudes start at zero; bounded ranges like body weight should not. */
  readonly zeroBased?: boolean;
  readonly tickCount?: number;
  /** Extra values (e.g. a projection band) that must fit inside the domain. */
  readonly includeValues?: readonly number[];
}

/**
 * Magnitudes start at zero; bounded ranges (body weight, mood) are padded
 * around their own range instead, with the non-zero baseline made explicit
 * by the caller. See docs/06-design-system.md §7.
 */
function computeDomain(values: readonly number[], zeroBased: boolean): [number, number] {
  const rawMin = values.length ? Math.min(...values) : 0;
  const rawMax = values.length ? Math.max(...values) : 1;

  let lo = zeroBased ? Math.min(0, rawMin) : rawMin;
  let hi = rawMax;

  if (lo === hi) {
    lo = zeroBased ? 0 : lo - 1;
    hi += 1;
  }
  if (!zeroBased) {
    const pad = (hi - lo) * 0.12;
    lo -= pad;
    hi += pad;
  }
  return [lo, hi];
}

export function buildGeometry(
  data: readonly ChartDatum[],
  opts: GeometryOptions,
): ChartGeometry {
  const padding = { top: 8, right: 8, bottom: 20, left: 40, ...opts.padding };
  const innerWidth = Math.max(1, opts.width - padding.left - padding.right);
  const innerHeight = Math.max(1, opts.height - padding.top - padding.bottom);

  const values = [
    ...data.flatMap((d) => (d.value === null ? [] : [d.value])),
    ...(opts.includeValues ?? []),
  ];

  const [lo, hi] = computeDomain(values, opts.zeroBased ?? true);

  const first = data[0]?.date;
  const last = data[data.length - 1]?.date;
  const xScale = scaleTime()
    .domain([
      first ? parseLocalDate(first) : new Date(),
      last ? parseLocalDate(last) : new Date(),
    ])
    .range([padding.left, padding.left + innerWidth]);

  const yScale = scaleLinear()
    .domain([lo, hi])
    .range([padding.top + innerHeight, padding.top])
    .nice(opts.tickCount ?? 4);

  return {
    width: opts.width,
    height: opts.height,
    padding,
    innerWidth,
    innerHeight,
    x: (d) => xScale(parseLocalDate(d)),
    y: (v) => yScale(v),
    yDomain: yScale.domain() as [number, number],
    ticks: yScale.ticks(opts.tickCount ?? 4),
  };
}

/**
 * Splits at gaps so a null breaks the line instead of being interpolated
 * across. Drawing through missing data is a visual lie.
 */
export function segmentsOf(data: readonly ChartDatum[]): ChartDatum[][] {
  const segments: ChartDatum[][] = [];
  let current: ChartDatum[] = [];
  for (const d of data) {
    if (d.value === null) {
      if (current.length) segments.push(current);
      current = [];
    } else current.push(d);
  }
  if (current.length) segments.push(current);
  return segments;
}

export function linePath(segment: readonly ChartDatum[], g: ChartGeometry, smooth = true): string {
  const generator = line<ChartDatum>()
    .x((d) => g.x(d.date))
    .y((d) => g.y(d.value as number));
  if (smooth) generator.curve(curveMonotoneX);
  return generator(segment as ChartDatum[]) ?? '';
}

export function areaPath(segment: readonly ChartDatum[], g: ChartGeometry, smooth = true): string {
  const baseline = g.y(Math.max(g.yDomain[0], 0));
  const generator = area<ChartDatum>()
    .x((d) => g.x(d.date))
    .y0(baseline)
    .y1((d) => g.y(d.value as number));
  if (smooth) generator.curve(curveMonotoneX);
  return generator(segment as ChartDatum[]) ?? '';
}

export const toChartData = (points: readonly Point[]): ChartDatum[] =>
  points.map((p) => ({ date: p.date, value: p.value }));

/**
 * Bucketing keeps a multi-year daily series interactive on a phone.
 * LTTB is Phase 13; this carries the first couple of years. See docs/08 S3.
 */
export function downsample(data: readonly ChartDatum[], maxPoints = 400): ChartDatum[] {
  if (data.length <= maxPoints) return [...data];
  const stride = Math.ceil(data.length / maxPoints);
  const out: ChartDatum[] = [];
  for (let i = 0; i < data.length; i += stride) {
    const slice = data.slice(i, i + stride);
    const values = slice.flatMap((d) => (d.value === null ? [] : [d.value]));
    out.push({
      date: slice[0]!.date,
      value: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    });
  }
  return out;
}
