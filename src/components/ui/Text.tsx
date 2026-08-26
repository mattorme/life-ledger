import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { typography } from '@/design/tokens';

type Variant = keyof typeof typography;

export interface TextProps extends RNTextProps {
  readonly variant?: Variant;
  /** Tabular figures: columns align and values do not jitter as they update. */
  readonly numeric?: boolean;
}

export function Text({ variant = 'body', numeric = false, style, ...rest }: TextProps) {
  const t = typography[variant];
  const upper = 'upper' in t && t.upper === true;

  return (
    <RNText
      {...rest}
      style={[
        {
          fontSize: t.size,
          lineHeight: t.line,
          fontWeight: t.weight as '400' | '500' | '600' | '700',
          letterSpacing: t.tracking,
          ...(upper ? { textTransform: 'uppercase' as const } : {}),
          ...(numeric ? { fontVariant: ['tabular-nums' as const] } : {}),
        },
        style,
      ]}
    />
  );
}
