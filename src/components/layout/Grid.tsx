import { View } from 'react-native';
import { useBreakpoint } from '@/hooks/useBreakpoint';

export interface GridProps {
  readonly children: React.ReactNode;
  /** Columns at lg and above; steps down automatically below that. */
  readonly columns?: 2 | 3 | 4;
  readonly gap?: number;
}

export function Grid({ children, columns = 3, gap = 12 }: GridProps) {
  const { breakpoint } = useBreakpoint();

  const effective =
    breakpoint === 'xs' ? 1
    : breakpoint === 'sm' ? 2
    : breakpoint === 'md' ? Math.min(2, columns)
    : columns;

  const items = Array.isArray(children) ? children : [children];

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap, marginBottom: gap }}>
      {items.map((child, i) => (
        <View
          key={i}
          style={{
            width: effective === 1 ? '100%' : `${100 / effective}%`,
            flexGrow: 1,
            flexBasis: effective === 1 ? '100%' : `${100 / effective - 5}%`,
            maxWidth: effective === 1 ? '100%' : `${100 / effective - 1}%`,
          }}
        >
          {child}
        </View>
      ))}
    </View>
  );
}
