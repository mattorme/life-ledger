import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import { useThemeTokens } from '@/design/theme';
import { Text } from '@/components/ui/Text';
import { ChartAxis } from './ChartAxis';
import { ProjectionLayer, type ProjectionDatum } from './ProjectionLayer';
import {
  areaPath, buildGeometry, downsample, linePath, segmentsOf, type ChartDatum,
} from './scales';

export interface LineChartProps {
  readonly data: readonly ChartDatum[];
  readonly projection?: readonly ProjectionDatum[] | undefined;
  readonly color: string;
  readonly width: number;
  readonly height?: number;
  readonly zeroBased?: boolean;
  readonly showArea?: boolean;
  readonly formatValue?: (v: number) => string;
  readonly formatDate?: (d: string) => string;
}

export function LineChart({
  data, projection, color, width, height = 200,
  zeroBased = true, showArea = true,
  formatValue = (v) => v.toFixed(0), formatDate = (d) => d,
}: LineChartProps) {
  const tokens = useThemeTokens();
  const [hover, setHover] = useState<ChartDatum | null>(null);

  const sampled = downsample(data);
  if (sampled.length < 2 || width <= 0) return <View style={{ height }} />;

  const projected = projection ?? [];
  const g = buildGeometry(
    [...sampled, ...projected.map((p) => ({ date: p.date, value: p.value }))],
    {
      width, height, zeroBased,
      includeValues: projected.flatMap((p) =>
        [p.lower, p.upper].filter((v): v is number => v !== null),
      ),
    },
  );

  const segments = segmentsOf(sampled);
  const lastObserved = [...sampled].reverse().find((d) => d.value !== null);

  const handleMove = (x: number): void => {
    let closest: ChartDatum | null = null;
    let best = Infinity;
    for (const d of sampled) {
      if (d.value === null) continue;
      const dist = Math.abs(g.x(d.date) - x);
      if (dist < best) { best = dist; closest = d; }
    }
    setHover(closest);
  };

  return (
    <View>
      <View style={{ height: 34 }}>
        {hover?.value != null ? (
          <View className="flex-row items-baseline gap-2">
            <Text variant="headingSm" numeric className="text-text-primary">
              {formatValue(hover.value)}
            </Text>
            <Text variant="caption" className="text-text-tertiary">
              {formatDate(hover.date)}
            </Text>
          </View>
        ) : (
          <Text variant="caption" className="text-text-tertiary">
            {sampled.length} points
          </Text>
        )}
      </View>

      <Pressable
        onPressIn={(e) => handleMove(e.nativeEvent.locationX)}
        onTouchMove={(e) => handleMove(e.nativeEvent.locationX)}
        onTouchEnd={() => setHover(null)}
        {...({
          onMouseMove: (e: { nativeEvent: { offsetX: number } }) => handleMove(e.nativeEvent.offsetX),
          onMouseLeave: () => setHover(null),
        } as object)}
      >
        <Svg width={width} height={height}>
          <ChartAxis geometry={g} formatValue={formatValue} />

          {showArea && segments.map((s, i) => (
            <Path key={`a${i}`} d={areaPath(s, g)} fill={color} opacity={0.1} />
          ))}
          {segments.map((s, i) => (
            <Path key={`l${i}`} d={linePath(s, g)} stroke={color} strokeWidth={2} fill="none" />
          ))}

          <ProjectionLayer
            projection={projected}
            geometry={g}
            color={color}
            boundaryDate={lastObserved?.date ?? null}
          />

          {hover?.value != null && (
            <G>
              <Line
                x1={g.x(hover.date)} x2={g.x(hover.date)}
                y1={g.padding.top} y2={g.padding.top + g.innerHeight}
                stroke={tokens['border-strong'] as string} strokeWidth={1}
              />
              <Circle
                cx={g.x(hover.date)} cy={g.y(hover.value)} r={4}
                fill={color} stroke={tokens['bg-surface'] as string} strokeWidth={2}
              />
            </G>
          )}
        </Svg>
      </Pressable>
    </View>
  );
}
