/**
 * Single source of truth for every colour, size and duration in the app.
 * `tailwind.config.ts` imports from here, and the chart kit reads the raw
 * values, so a class name and an SVG `fill` can never drift apart.
 *
 * See docs/06-design-system.md.
 */

export const palette = {
  brand: {
    primary: { dark: '#3B82F6', light: '#2563EB' },
    hover: { dark: '#60A5FA', light: '#1D4ED8' },
    muted: { dark: '#1E3A5F', light: '#DBEAFE' },
    accent: { dark: '#22D3EE', light: '#0891B2' },
  },
  bg: {
    sunken: { dark: '#05070A', light: '#EEF2F7' },
    canvas: { dark: '#0A0E14', light: '#F6F8FB' },
    surface: { dark: '#111722', light: '#FFFFFF' },
    raised: { dark: '#171F2C', light: '#FFFFFF' },
    overlay: { dark: '#1D2734', light: '#FFFFFF' },
  },
  border: {
    subtle: { dark: '#1A2331', light: '#E6EBF2' },
    default: { dark: '#24303F', light: '#D3DBE6' },
    strong: { dark: '#33435A', light: '#B3BFCE' },
  },
  text: {
    primary: { dark: '#E6EDF6', light: '#0B1220' },
    secondary: { dark: '#94A3B8', light: '#48566B' },
    tertiary: { dark: '#64748B', light: '#6B7A90' },
    disabled: { dark: '#475569', light: '#9AA6B7' },
  },
  semantic: {
    positive: { dark: '#34D399', light: '#059669' },
    negative: { dark: '#F87171', light: '#DC2626' },
    warning: { dark: '#FBBF24', light: '#B45309' },
    info: { dark: '#22D3EE', light: '#0891B2' },
    neutral: { dark: '#94A3B8', light: '#64748B' },
  },
  domain: {
    work: { dark: '#3B82F6', light: '#2563EB' },
    finance: { dark: '#10B981', light: '#047857' },
    fitness: { dark: '#F97316', light: '#C2410C' },
    nutrition: { dark: '#84CC16', light: '#4D7C0F' },
    learning: { dark: '#A855F7', light: '#7E22CE' },
    languages: { dark: '#06B6D4', light: '#0E7490' },
    sleep: { dark: '#6366F1', light: '#4338CA' },
    wellbeing: { dark: '#F43F5E', light: '#BE123C' },
  },
} as const;

export type ThemeName = 'dark' | 'light';
export type DomainId = keyof typeof palette.domain;

export const DOMAIN_IDS = Object.keys(palette.domain) as readonly DomainId[];

/** Flattened `{ 'bg-surface': '#111722', ... }` for one theme. */
export type ResolvedTokens = Record<string, string>;

export function resolveTokens(theme: ThemeName): ResolvedTokens {
  const out: ResolvedTokens = {};
  for (const [group, entries] of Object.entries(palette)) {
    for (const [name, value] of Object.entries(entries)) {
      out[`${group}-${name}`] = value[theme];
    }
  }
  return out;
}

export const spacing = {
  0: 0, px: 1, 0.5: 2, 1: 4, 1.5: 6, 2: 8, 3: 12, 4: 16,
  5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64,
} as const;

export const radius = { sm: 6, md: 8, lg: 12, xl: 16, full: 9999 } as const;

export const duration = { instant: 0, fast: 120, base: 180, slow: 260 } as const;

export const easing = 'cubic-bezier(0.2, 0, 0, 1)';

/** Minor Third (1.200). Sizes in px, paired with line heights. */
export const typography = {
  micro: { size: 11, line: 14, weight: '500', tracking: 0.44, upper: true },
  caption: { size: 12, line: 16, weight: '400', tracking: 0 },
  bodySm: { size: 13, line: 18, weight: '400', tracking: 0 },
  body: { size: 14, line: 20, weight: '400', tracking: 0 },
  label: { size: 14, line: 20, weight: '500', tracking: 0 },
  headingSm: { size: 16, line: 22, weight: '600', tracking: 0 },
  heading: { size: 20, line: 26, weight: '600', tracking: -0.2 },
  displaySm: { size: 24, line: 30, weight: '700', tracking: -0.48 },
  display: { size: 32, line: 36, weight: '700', tracking: -0.64 },
  displayLg: { size: 44, line: 46, weight: '700', tracking: -1.32 },
} as const;

export const breakpoints = { sm: 640, md: 768, lg: 1024, xl: 1280, '2xl': 1536 } as const;
