import { describe, expect, it } from 'vitest';
import {
  bucketEnd, bucketStart, daysBetween, lastNDays, periodRange,
  previousRange, priorPartialRange, rangeOfDays, shiftDays,
} from '../date';

describe('date', () => {
  it('buckets to period starts', () => {
    expect(bucketStart('2026-08-26', 'week')).toBe('2026-08-24'); // Monday
    expect(bucketStart('2026-08-26', 'month')).toBe('2026-08-01');
    expect(bucketStart('2026-08-26', 'quarter')).toBe('2026-07-01');
    expect(bucketStart('2026-08-26', 'year')).toBe('2026-01-01');
    expect(bucketStart('2026-08-26', 'day')).toBe('2026-08-26');
  });

  it('buckets to period ends', () => {
    expect(bucketEnd('2026-08-26', 'week')).toBe('2026-08-30');
    expect(bucketEnd('2026-08-26', 'month')).toBe('2026-08-31');
    expect(bucketEnd('2026-08-26', 'year')).toBe('2026-12-31');
  });

  it('handles leap days', () => {
    expect(bucketEnd('2024-02-10', 'month')).toBe('2024-02-29');
    expect(bucketEnd('2026-02-10', 'month')).toBe('2026-02-28');
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
  });

  it('crosses year boundaries', () => {
    expect(shiftDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(daysBetween('2025-12-25', '2026-01-05')).toBe(11);
  });

  it('enumerates inclusive day ranges', () => {
    expect(rangeOfDays('2026-08-24', '2026-08-26')).toEqual([
      '2026-08-24', '2026-08-25', '2026-08-26',
    ]);
    expect(rangeOfDays('2026-08-24', '2026-08-24')).toHaveLength(1);
  });

  it('finds the immediately preceding period of equal length', () => {
    const prev = previousRange({ from: '2026-08-01', to: '2026-08-31' });
    expect(prev).toEqual({ from: '2026-07-01', to: '2026-07-31' });
  });

  it('compares like-for-like on partial periods', () => {
    // 9 days into August compares against 1–9 July, not all of July.
    const partial = priorPartialRange({ from: '2026-08-01', to: '2026-08-09' }, 'month');
    expect(partial).toEqual({ from: '2026-07-01', to: '2026-07-09' });
  });

  it('builds trailing windows inclusive of the end date', () => {
    expect(lastNDays(7, '2026-08-26')).toEqual({ from: '2026-08-20', to: '2026-08-26' });
    expect(rangeOfDays('2026-08-20', '2026-08-26')).toHaveLength(7);
  });

  it('produces the containing period', () => {
    expect(periodRange('2026-08-26', 'month')).toEqual({ from: '2026-08-01', to: '2026-08-31' });
  });
});
