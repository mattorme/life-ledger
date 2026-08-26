import { useWindowDimensions } from 'react-native';
import { breakpoints } from '@/design/tokens';

export type Breakpoint = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

/**
 * The responsive answer of first resort — one component handling every form
 * factor beats two platform files. See docs/02-architecture.md §4.
 */
export function useBreakpoint(): {
  breakpoint: Breakpoint;
  width: number;
  isCompact: boolean;
  isWide: boolean;
} {
  const { width } = useWindowDimensions();

  const breakpoint: Breakpoint =
    width >= breakpoints['2xl'] ? '2xl'
    : width >= breakpoints.xl ? 'xl'
    : width >= breakpoints.lg ? 'lg'
    : width >= breakpoints.md ? 'md'
    : width >= breakpoints.sm ? 'sm'
    : 'xs';

  return {
    breakpoint,
    width,
    isCompact: width < breakpoints.md,
    isWide: width >= breakpoints.lg,
  };
}
