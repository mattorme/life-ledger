import { TextInput, View, type TextInputProps } from 'react-native';
import { Text } from './Text';
import { useThemeTokens } from '@/design/theme';

export interface FieldProps extends TextInputProps {
  readonly label: string;
  readonly error?: string | undefined;
}

export function Field({ label, error, style, ...rest }: FieldProps) {
  const tokens = useThemeTokens();

  return (
    <View className="mb-3">
      <Text variant="label" className="mb-1.5 text-text-secondary">
        {label}
      </Text>
      <TextInput
        {...rest}
        placeholderTextColor={tokens['text-disabled'] as string}
        style={[
          {
            minHeight: 44,
            borderWidth: 1,
            borderColor: (error ? tokens['semantic-negative'] : tokens['border-default']) as string,
            backgroundColor: tokens['bg-raised'] as string,
            color: tokens['text-primary'] as string,
            borderRadius: 8,
            paddingHorizontal: 12,
            fontSize: 15,
          },
          style,
        ]}
      />
      {error && (
        <Text variant="caption" className="mt-1 text-semantic-negative">
          {error}
        </Text>
      )}
    </View>
  );
}
