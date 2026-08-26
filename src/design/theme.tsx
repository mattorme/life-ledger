import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';
import { colorScheme as nativewindColorScheme } from 'nativewind';
import { palette, resolveTokens, type ResolvedTokens, type ThemeName } from './tokens';

export type ThemePreference = 'system' | 'light' | 'dark';

interface ThemeContextValue {
  readonly theme: ThemeName;
  readonly preference: ThemePreference;
  readonly setPreference: (p: ThemePreference) => void;
  /** Raw hex values for the active theme — used by SVG charts. */
  readonly tokens: ResolvedTokens;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useSystemColorScheme();
  const [preference, setPreference] = useState<ThemePreference>('system');

  const theme: ThemeName =
    preference === 'system' ? (system === 'light' ? 'light' : 'dark') : preference;

  useEffect(() => {
    nativewindColorScheme.set(theme);
  }, [theme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, preference, setPreference, tokens: resolveTokens(theme) }),
    [theme, preference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

/** Resolved hex values for the active theme. Charts read colours through this. */
export function useThemeTokens(): ResolvedTokens {
  return useTheme().tokens;
}

/** A domain's accent colour for the active theme. */
export function useDomainColor(domain: keyof typeof palette.domain): string {
  const { theme } = useTheme();
  return palette.domain[domain][theme];
}
