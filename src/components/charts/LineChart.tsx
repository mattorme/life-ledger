import { useState } from 'react';
import { View, Pressable } from 'react-native';
import Svg, { Path, Line, Circle, G, Text as SvgText } from 'react-native-svg';
import { useThemeTokens } from '@/design/theme';
import { Text } from '@/components/ui/Text';
import {
  areaPath, buildGeometry, downsample, linePath, segmentsOf, type ChartDatum,
} from './scales';

export interface LineChartProps {
  readonly data: readonly ChartDatum[];
  /** Dashed and banded automatically — observed and projected must never
   *  look alike. See docs/06-design-system.md §7. */
  readonly projection?:
    | readonly { date: string; value: number; lower: number | null; upper: number | null }[]
    | undefined;
  readonly color: string;
  readonly height?: number;
  readonly width: number;
  readonly zeroBased?: boolean;
  readonly showArea?: boolean;
  readonly formatValue?: (v: number) => string;
  readonly formatDate?: (d: string) => string;
}

export function LineChart({
  data, projection, color, height = 200, width,
  zeroBased = true, showArea = true, formatValue = (v) => v.toFixed(0), formatDate = (d) => d,
}: LineChartProps) {
  const tokens = useThemeTokens();
  const [hover, setHover] = useState<ChartDatum | null>(null);

  const sampled = downsample(data);
  if (sampled.length < 2 || width <= 0) return <View style={{ height }} />;

  const projectionValues = (projection ?? []).flatMap((p) =>
    [p.value, p.lower, p.upper].filter((v): v is number => v !== null),
  );

  const g = buildGeometry(
    [...sampled, ...(projection ?? []).map((p) => ({ date: p.date, value: p.value }))],
    { width, height, zeroBased, includeValues: projectionValues },
  );

  const segments = segmentsOf(sampled);
  const lastObserved = [...sampled].reverse().find((d) => d.value !== null);

  const bandPath = (() => {
    if (!projection?.length) return null;
    const withBand = projection.filter((p) => p.lower !== null && p.upper !== null);
    if (withBand.length < 2) return null;
    const top = withBand.map((p) => `${g.x(p.date)},${g.y(p.upper as number)}`);
    const bottom = [...withBand].reverse().map((p) => `${g.x(p.date)},${g.y(p.lower as number)}`);
    return `M${top.join('L')}L${bottom.join('L')}Z`;
  })();

  const handleMove = (locationX: number): void => {
    let closest: ChartDatum | null = null;
    let best = Infinity;
    for (const d of sampled) {
      if (d.value === null) continue;
      const dist = Math.abs(g.x(d.date) - locationX);
      if (dist < best) { best = dist; closest = d; }
    }
    setHover(closest);
  };

  return (
    <View>
      <View style={{ height: 34 }}>
        {hover && hover.value !== null ? (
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
        onHoverIn={undefined}
        onPressIn={(e) => handleMove(e.nativeEvent.locationX)}
        onTouchMove={(e) => handleMove(e.nativeEvent.locationX)}
        onTouchEnd={() => setHover(null)}
        {...({
          onMouseMove: (e: { nativeEvent: { offsetX: number } }) => handleMove(e.nativeEvent.offsetX),
          onMouseLeave: () => setHover(null),
        } as object)}
      >
        <Svg width={width} height={height}>
          {g.ticks.map((t) => (
            <G key={t}>
              <Line
                x1={g.padding.left} x2={width - g.padding.right}
                y1={g.y(t)} y2={g.y(t)}
                stroke={tokens['border-subtle'] as string} strokeWidth={1}
              />
              <SvgText
                x={g.padding.left - 6} y={g.y(t) + 3}
                fill={tokens['text-tertiary'] as string}
                fontSize={10} textAnchor="end"
              >
                {formatValue(t)}
              </SvgText>
            </G>
          ))}

          {showArea && segments.map((s, i) => (
            <Path key={`a${i}`} d={areaPath(s, g)} fill={color} opacity={0.1} />
          ))}
          {segments.map((s, i) => (
            <Path key={`l${i}`} d={linePath(s, g)} stroke={color} strokeWidth={2} fill="none" />
          ))}

          {bandPath && <Path d={bandPath} fill={color} opacity={0.12} />}
          {projection && projection.length > 1 && (
            <Path
              d={linePath(projection.map((p) => ({ date: p.date, value: p.value })), g)}
              stroke={color} strokeWidth={2} strokeDasharray="4 4" opacity={0.6} fill="none"
            />
          )}
          {projection?.length && lastObserved && (
            <Line
              x1={g.x(lastObserved.date)} x2={g.x(lastObserved.date)}
              y1={g.padding.top} y2={g.padding.top + g.innerHeight}
              stroke={tokens['border-strong'] as string} strokeWidth={1} strokeDasharray="2 3"
            />
          )}

          {hover && hover.value !== null && (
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
