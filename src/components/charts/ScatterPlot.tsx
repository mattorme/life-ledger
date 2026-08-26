import Svg, { Circle, G, Line, Text as SvgText } from 'react-native-svg';
import { View } from 'react-native';
import { scaleLinear } from 'd3-scale';
import { useThemeTokens } from '@/design/theme';
import { linearRegression } from '@/analytics/stats/regression';

export interface ScatterPoint {
  readonly x: number;
  readonly y: number;
}

export interface ScatterPlotProps {
  readonly points: readonly ScatterPoint[];
  readonly color: string;
  readonly width: number;
  readonly height?: number;
  readonly xLabel: string;
  readonly yLabel: string;
  readonly formatX?: (v: number) => string;
  readonly formatY?: (v: number) => string;
}

/**
 * Always one tap from a correlation card. A scatter makes an outlier-driven
 * relationship obvious in a way that "r = 0.62" never will.
 * See docs/04-analytics-engine.md §6.
 */
export function ScatterPlot({
  points, color, width, height = 240, xLabel, yLabel,
  formatX = (v) => v.toFixed(0), formatY = (v) => v.toFixed(0),
}: ScatterPlotProps) {
  const tokens = useThemeTokens();
  if (points.length < 2 || width <= 0) return <View style={{ height }} />;

  const padding = { top: 12, right: 12, bottom: 34, left: 48 };
  const innerWidth = Math.max(1, width - padding.left - padding.right);
  const innerHeight = Math.max(1, height - padding.top - padding.bottom);

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);

  const x = scaleLinear()
    .domain([Math.min(...xs), Math.max(...xs)])
    .range([padding.left, padding.left + innerWidth])
    .nice();
  const y = scaleLinear()
    .domain([Math.min(...ys), Math.max(...ys)])
    .range([padding.top + innerHeight, padding.top])
    .nice();

  const fit = linearRegression(xs, ys);
  const [xMin, xMax] = x.domain() as [number, number];

  return (
    <Svg width={width} height={height}>
      {(y.ticks(4) as number[]).map((t) => (
        <G key={`y${t}`}>
          <Line
            x1={padding.left} x2={width - padding.right} y1={y(t)} y2={y(t)}
            stroke={tokens['border-subtle'] as string} strokeWidth={1}
          />
          <SvgText
            x={padding.left - 6} y={y(t) + 3} fontSize={10} textAnchor="end"
            fill={tokens['text-tertiary'] as string}
          >
            {formatY(t)}
          </SvgText>
        </G>
      ))}

      {(x.ticks(4) as number[]).map((t) => (
        <SvgText
          key={`x${t}`} x={x(t)} y={height - 18} fontSize={10} textAnchor="middle"
          fill={tokens['text-tertiary'] as string}
        >
          {formatX(t)}
        </SvgText>
      ))}

      {fit && (
        <Line
          x1={x(xMin)} y1={y(fit.intercept + fit.slope * xMin)}
          x2={x(xMax)} y2={y(fit.intercept + fit.slope * xMax)}
          stroke={color} strokeWidth={1.5} strokeDasharray="5 4" opacity={0.7}
        />
      )}

      {points.map((p, i) => (
        <Circle key={i} cx={x(p.x)} cy={y(p.y)} r={3} fill={color} opacity={0.55} />
      ))}

      <SvgText
        x={padding.left + innerWidth / 2} y={height - 4} fontSize={10} textAnchor="middle"
        fill={tokens['text-tertiary'] as string}
      >
        {xLabel}
      </SvgText>
      <SvgText
        x={12} y={padding.top + innerHeight / 2} fontSize={10} textAnchor="middle"
        fill={tokens['text-tertiary'] as string}
        transform={`rotate(-90 12 ${padding.top + innerHeight / 2})`}
      >
        {yLabel}
      </SvgText>
    </Svg>
  );
}
