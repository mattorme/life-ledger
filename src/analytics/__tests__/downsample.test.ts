import { describe, expect, it } from 'vitest';
import { lttb, type SamplePoint } from '../core/downsample';

const series = (values: readonly (number | null)[]): SamplePoint[] =>
  values.map((value, i) => ({
    date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}-${i}`.slice(0, 10),
    value,
  }));

const dated = (values: readonly (number | null)[]): SamplePoint[] =>
  values.map((value, i) => ({
    date: new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10),
    value,
  }));

describe('lttb', () => {
  it('leaves a series shorter than the threshold untouched', () => {
    const input = series([1, 2, 3]);
    expect(lttb(input, 100)).toEqual(input);
  });

  it('reduces to the requested number of points', () => {
    const input = dated(Array.from({ length: 5000 }, (_, i) => Math.sin(i / 50) * 100));
    expect(lttb(input, 400)).toHaveLength(400);
  });

  it('keeps the first and last points', () => {
    const input = dated(Array.from({ length: 1000 }, (_, i) => i));
    const out = lttb(input, 50);
    expect(out[0]).toEqual(input[0]);
    expect(out[out.length - 1]).toEqual(input[input.length - 1]);
  });

  it('preserves a spike that stride sampling would drop', () => {
    // A single tall spike at an index no simple stride would land on.
    const values = Array.from({ length: 1000 }, () => 10);
    values[437] = 5000;
    const out = lttb(dated(values), 50);

    expect(out.some((p) => p.value === 5000)).toBe(true);

    // The naive alternative misses it, which is the whole reason for LTTB.
    const stride = dated(values).filter((_, i) => i % Math.ceil(1000 / 50) === 0);
    expect(stride.some((p) => p.value === 5000)).toBe(false);
  });

  it('keeps gaps rather than interpolating over them', () => {
    const values: (number | null)[] = Array.from({ length: 600 }, (_, i) => i);
    values[100] = null;
    values[300] = null;
    const out = lttb(dated(values), 100);
    expect(out.filter((p) => p.value === null)).toHaveLength(2);
  });

  it('returns points in date order', () => {
    const values: (number | null)[] = Array.from({ length: 900 }, (_, i) => (i % 97 === 0 ? null : i));
    const out = lttb(dated(values), 120);
    const dates = out.map((p) => p.date);
    expect([...dates].sort((a, b) => a.localeCompare(b))).toEqual(dates);
  });

  it('refuses a nonsensical threshold by returning the input', () => {
    const input = dated([1, 2, 3, 4, 5]);
    expect(lttb(input, 2)).toEqual(input);
    expect(lttb(input, 0)).toEqual(input);
  });
});
