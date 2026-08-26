import { describe, expect, it } from 'vitest';
import { assert, integer, property } from 'fast-check';
import { add, allocate, fromMajor, money, multiply, ratio, subtract, sum, toMajor } from '../money';

describe('money', () => {
  it('rejects non-integer minor units', () => {
    expect(() => money(10.5)).toThrow(/integer minor units/);
  });

  it('converts major to minor without float drift', () => {
    expect(fromMajor(19.99).minor).toBe(1999);
    expect(fromMajor(0.1).minor).toBe(10);
    // 0.1 + 0.2 in floats is the classic failure; in minor units it is exact.
    expect(add(fromMajor(0.1), fromMajor(0.2)).minor).toBe(30);
    expect(toMajor(money(1999))).toBe(19.99);
  });

  it('refuses to mix currencies', () => {
    expect(() => add(money(100, 'AUD'), money(100, 'USD'))).toThrow(/Currency mismatch/);
  });

  it('adds, subtracts and sums', () => {
    expect(add(money(150), money(275)).minor).toBe(425);
    expect(subtract(money(150), money(275)).minor).toBe(-125);
    expect(sum([money(100), money(200), money(305)]).minor).toBe(605);
    expect(sum([]).minor).toBe(0);
  });

  it('rounds on multiplication rather than truncating', () => {
    expect(multiply(money(333), 1 / 3).minor).toBe(111);
    expect(multiply(money(100), 0.005).minor).toBe(1);
  });

  it('returns null rather than Infinity for a zero base', () => {
    expect(ratio(money(100), money(0))).toBeNull();
    expect(ratio(money(50), money(200))).toBe(0.25);
  });

  describe('allocate', () => {
    it('distributes the remainder from the front', () => {
      expect(allocate(money(100), 3).map((m) => m.minor)).toEqual([34, 33, 33]);
      expect(allocate(money(10), 4).map((m) => m.minor)).toEqual([3, 3, 2, 2]);
    });

    it('handles negatives symmetrically', () => {
      expect(allocate(money(-100), 3).map((m) => m.minor)).toEqual([-34, -33, -33]);
    });

    it('rejects invalid split counts', () => {
      expect(() => allocate(money(100), 0)).toThrow();
      expect(() => allocate(money(100), 2.5)).toThrow();
    });

    it('always sums exactly back to the original', () => {
      assert(
        property(
          integer({ min: -1_000_000, max: 1_000_000 }),
          integer({ min: 1, max: 50 }),
          (minor, parts) => {
            const total = allocate(money(minor), parts).reduce((a, m) => a + m.minor, 0);
            return total === minor;
          },
        ),
      );
    });
  });
});
