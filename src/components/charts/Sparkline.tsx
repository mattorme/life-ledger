import Svg, { Path, Circle } from 'react-native-svg';
import { View } from 'react-native';
import { buildGeometry, linePath, segmentsOf, type ChartDatum } from './scales';

export interface SparklineProps {
  readonly data: readonly ChartDatum[];
  readonly color: string;
  readonly width?: number;
  readonly height?: number;
  readonly showEndpoint?: boolean;
}

export function Sparkline({
  data, color, width = 96, height = 28, showEndpoint = true,
}: SparklineProps) {
  if (data.length < 2) return <View style={{ width, height }} />;

  const g = buildGeometry(data, {
    width, height,
    padding: { top: 3, right: 3, bottom: 3, left: 3 },
    zeroBased: false,
  });

  const segments = segmentsOf(data);
  const last = [...data].reverse().find((d) => d.value !== null);

  return (
    <Svg width={width} height={height}>
      {segments.map((s, i) => (
        <Path
          key={i}
          d={linePath(s, g)}
          stroke={color}
          strokeWidth={1.5}
          strokeLinecap="round"
          fill="none"
        />
      ))}
      {showEndpoint && last && (
        <Circle cx={g.x(last.date)} cy={g.y(last.value as number)} r={2} fill={color} />
      )}
    </Svg>
  );
}
