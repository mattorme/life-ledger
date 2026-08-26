import { ActivityIndicator, Pressable, View } from 'react-native';
import { Text } from './Text';
import { useThemeTokens } from '@/design/theme';

export interface ButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: 'primary' | 'secondary' | 'ghost';
  readonly loading?: boolean;
  readonly disabled?: boolean;
}

export function Button({
  label, onPress, variant = 'primary', loading = false, disabled = false,
}: ButtonProps) {
  const tokens = useThemeTokens();
  const inactive = disabled || loading;

  const background =
    variant === 'primary' ? (tokens['brand-primary'] as string)
    : variant === 'secondary' ? (tokens['bg-raised'] as string)
    : 'transparent';

  const textClass =
    variant === 'primary' ? 'text-white'
    : variant === 'secondary' ? 'text-text-primary'
    : 'text-brand-primary';

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={{
        minHeight: 44,
        backgroundColor: background,
        borderRadius: 8,
        borderWidth: variant === 'secondary' ? 1 : 0,
        borderColor: tokens['border-default'] as string,
        opacity: inactive ? 0.6 : 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
      }}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? '#fff' : (tokens['brand-primary'] as string)} />
      ) : (
        <View>
          <Text variant="label" className={textClass}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
