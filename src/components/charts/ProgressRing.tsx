import Svg, { Circle, G } from 'react-native-svg';
import { View } from 'react-native';
import { useThemeTokens } from '@/design/theme';
import { Text } from '@/components/ui/Text';

export interface ProgressRingProps {
  readonly ratio: number;
  readonly color: string;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly label?: string;
  readonly caption?: string;
}

export function ProgressRing({
  ratio, color, size = 88, strokeWidth = 7, label, caption,
}: ProgressRingProps) {
  const tokens = useThemeTokens();
  const clamped = Math.max(0, Math.min(1.2, ratio));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <View className="items-center justify-center" style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <G transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <Circle
            cx={size / 2} cy={size / 2} r={radius}
            stroke={tokens['border-subtle'] as string} strokeWidth={strokeWidth} fill="none"
          />
          <Circle
            cx={size / 2} cy={size / 2} r={radius}
            stroke={color} strokeWidth={strokeWidth} fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - Math.min(1, clamped))}
            strokeLinecap="round"
          />
        </G>
      </Svg>
      <View className="items-center">
        {label && (
          <Text variant="headingSm" numeric className="text-text-primary">
            {label}
          </Text>
        )}
        {caption && (
          <Text variant="micro" className="text-text-tertiary">
            {caption}
          </Text>
        )}
      </View>
    </View>
  );
}
