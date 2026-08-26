import { describe, expect, it } from 'vitest';
import { compactNumber, formatDuration, formatMoney, formatNumber, formatPercent } from '../format';
import { money } from '../money';

describe('compactNumber', () => {
  it('scales into K, M, B and T', () => {
    expect(compactNumber(999)).toBe('999');
    expect(compactNumber(1_000)).toBe('1K');
    expect(compactNumber(1_500)).toBe('1.5K');
    expect(compactNumber(236_460)).toBe('236K');
    expect(compactNumber(2_400_000)).toBe('2.4M');
    expect(compactNumber(1_200_000_000)).toBe('1.2B');
    expect(compactNumber(3e12)).toBe('3T');
  });

  it('drops trailing zeros rather than showing 1.0K', () => {
    expect(compactNumber(1_000)).toBe('1K');
    expect(compactNumber(10_000)).toBe('10K');
  });

  it('handles negatives and zero', () => {
    expect(compactNumber(0)).toBe('0');
    expect(compactNumber(-1_500)).toBe('-1.5K');
    expect(compactNumber(-236_460)).toBe('-236K');
  });

  it('does not depend on Intl compact notation, which Hermes lacks', () => {
    // The bug this exists for: web rendered 236K, device rendered 236,460.
    const viaIntl = new Intl.NumberFormat('en-AU', { notation: 'compact' }).format(236_460);
    expect(compactNumber(236_460)).toBe('236K');
    // Whatever Intl does on this engine, our result is stable.
    expect(typeof viaIntl).toBe('string');
  });
});

describe('formatMoney', () => {
  it('formats full amounts with a currency symbol', () => {
    expect(formatMoney(money(199_99))).toContain('199.99');
    expect(formatMoney(money(0))).toContain('0.00');
  });

  it('compacts large amounts consistently across engines', () => {
    expect(formatMoney(money(1_902_000), { compact: true })).toBe('$19K');
    expect(formatMoney(money(11_032_300), { compact: true })).toBe('$110K');
  });

  it('keeps the sign outside the symbol when compacting', () => {
    expect(formatMoney(money(-1_902_000), { compact: true })).toBe('-$19K');
  });

  it('drops cents on large amounts by default', () => {
    expect(formatMoney(money(500_000))).not.toContain('.00');
  });
});

describe('formatDuration', () => {
  it('renders hours and minutes', () => {
    expect(formatDuration(3600)).toBe('1h');
    expect(formatDuration(5_400)).toBe('1h 30m');
    expect(formatDuration(90)).toBe('1m');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(0)).toBe('0s');
  });

  it('renders clock style for running timers', () => {
    expect(formatDuration(65, { style: 'clock' })).toBe('1:05');
    expect(formatDuration(3_725, { style: 'clock' })).toBe('1:02:05');
  });

  it('never renders a negative duration', () => {
    expect(formatDuration(-30)).toBe('0s');
  });
});

describe('formatNumber and formatPercent', () => {
  it('groups digits', () => {
    expect(formatNumber(1_234_567)).toBe('1,234,567');
    expect(formatNumber(12.345, { decimals: 2 })).toBe('12.35');
  });

  it('treats stored ratios as ratios, not percentages', () => {
    expect(formatPercent(0.6789, 1)).toBe('67.9%');
    expect(formatPercent(1)).toBe('100%');
    expect(formatPercent(0)).toBe('0%');
  });
});

describe('Hermes compatibility', () => {
  it('uses no Intl feature beyond basic format()', () => {
    // Hermes lacks formatToParts and ignores compact notation. Anything richer
    // passes in Node and crashes on device, so the source is checked directly.
    const source = new URL('../format.ts', import.meta.url).pathname;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const text = require('node:fs').readFileSync(source, 'utf8') as string;
    const codeOnly = text.replace(/\/\*\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(codeOnly).not.toContain('formatToParts');
    expect(codeOnly).not.toContain("notation:");
  });
});
