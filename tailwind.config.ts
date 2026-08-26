import type { Config } from 'tailwindcss';
import { palette, radius, spacing } from './src/design/tokens';

/** `bg-surface` -> `rgb(var(--color-bg-surface) / <alpha-value>)` */
const colors = Object.fromEntries(
  Object.entries(palette).flatMap(([group, entries]) =>
    Object.entries(entries).map(([name]) => [
      `${group}-${name}`,
      `rgb(var(--color-${group}-${name}) / <alpha-value>)`,
    ]),
  ),
);

export default {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors,
      borderRadius: Object.fromEntries(
        Object.entries(radius).map(([k, v]) => [k, `${v}px`]),
      ),
      spacing: Object.fromEntries(
        Object.entries(spacing).map(([k, v]) => [k, `${v}px`]),
      ),
      fontFamily: {
        sans: ['PlusJakartaSans', 'system-ui', 'sans-serif'],
        mono: ['JetBrainsMono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
} satisfies Config;
