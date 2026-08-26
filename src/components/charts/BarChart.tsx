import Svg, { Rect, Line, G, Text as SvgText } from 'react-native-svg';
import { View } from 'react-native';
import { useThemeTokens } from '@/design/theme';
import { buildGeometry, type ChartDatum } from './scales';

export interface BarChartProps {
  readonly data: readonly ChartDatum[];
  readonly color: string;
  readonly width: number;
  readonly height?: number;
  readonly formatValue?: (v: number) => string;
  readonly labels?: readonly string[];
}

export function BarChart({
  data, color, width, height = 180, formatValue = (v) => v.toFixed(0), labels,
}: BarChartProps) {
  const tokens = useThemeTokens();
  if (data.length === 0 || width <= 0) return <View style={{ height }} />;

  const g = buildGeometry(data, { width, height, zeroBased: true, padding: { bottom: 26 } });
  const slot = g.innerWidth / data.length;
  const barWidth = Math.max(2, Math.min(slot - 4, 42));
  const baseline = g.y(Math.max(g.yDomain[0], 0));

  return (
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
            fill={tokens['text-tertiary'] as string} fontSize={10} textAnchor="end"
          >
            {formatValue(t)}
          </SvgText>
        </G>
      ))}

      {data.map((d, i) => {
        if (d.value === null) return null;
        const cx = g.padding.left + slot * i + slot / 2;
        const top = g.y(d.value);
        return (
          <G key={d.date}>
            <Rect
              x={cx - barWidth / 2}
              y={Math.min(top, baseline)}
              width={barWidth}
              height={Math.max(1, Math.abs(baseline - top))}
              rx={3}
              fill={color}
              opacity={0.85}
            />
            {labels?.[i] && (
              <SvgText
                x={cx} y={height - 8}
                fill={tokens['text-tertiary'] as string} fontSize={10} textAnchor="middle"
              >
                {labels[i]}
              </SvgText>
            )}
          </G>
        );
      })}
    </Svg>
  );
}
