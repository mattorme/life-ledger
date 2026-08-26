import { View, type ViewProps } from 'react-native';
import { Text } from './Text';

export interface PanelProps extends ViewProps {
  readonly title?: string | undefined;
  readonly action?: React.ReactNode | undefined;
  /** Sample size, window, or method — a panel of numbers without a
   *  denominator is decoration. See docs/06-design-system.md §7. */
  readonly footnote?: string | undefined;
  readonly padded?: boolean;
}

export function Panel({
  title, action, footnote, padded = true, children, className = '', ...rest
}: PanelProps) {
  return (
    <View
      {...rest}
      className={`rounded-lg border border-border-subtle bg-bg-surface ${className}`}
    >
      {(title || action) && (
        <View className="flex-row items-center justify-between border-b border-border-subtle px-4 py-3">
          {title ? (
            <Text variant="headingSm" className="text-text-primary">
              {title}
            </Text>
          ) : (
            <View />
          )}
          {action}
        </View>
      )}
      <View className={padded ? 'p-4' : ''}>{children}</View>
      {footnote && (
        <View className="border-t border-border-subtle px-4 py-2">
          <Text variant="caption" className="text-text-tertiary">
            {footnote}
          </Text>
        </View>
      )}
    </View>
  );
}
