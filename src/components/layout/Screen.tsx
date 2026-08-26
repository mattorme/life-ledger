import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { Text } from '@/components/ui/Text';

export interface ScreenProps {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly actions?: React.ReactNode | undefined;
  readonly children: React.ReactNode;
}

export function Screen({ title, subtitle, actions, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const { isCompact } = useBreakpoint();

  return (
    <ScrollView
      className="flex-1 bg-bg-canvas"
      contentContainerStyle={{
        paddingTop: isCompact ? insets.top + 8 : 24,
        paddingBottom: insets.bottom + 96,
        paddingHorizontal: isCompact ? 12 : 24,
        maxWidth: 1400,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      <View className="mb-5 flex-row items-end justify-between">
        <View className="flex-1">
          <Text variant={isCompact ? 'displaySm' : 'display'} className="text-text-primary">
            {title}
          </Text>
          {subtitle && (
            <Text variant="caption" className="mt-1 text-text-tertiary">
              {subtitle}
            </Text>
          )}
        </View>
        {actions}
      </View>
      {children}
    </ScrollView>
  );
}
