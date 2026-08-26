import { G, Line, Text as SvgText } from 'react-native-svg';
import { useThemeTokens } from '@/design/theme';
import type { ChartGeometry } from './scales';

export interface ChartAxisProps {
  readonly geometry: ChartGeometry;
  readonly formatValue: (v: number) => string;
}

/** Horizontal grid lines and sparse Y labels — the shared substrate for every chart. */
export function ChartAxis({ geometry: g, formatValue }: ChartAxisProps) {
  const tokens = useThemeTokens();

  return (
    <G>
      {g.ticks.map((t) => (
        <G key={t}>
          <Line
            x1={g.padding.left}
            x2={g.width - g.padding.right}
            y1={g.y(t)}
            y2={g.y(t)}
            stroke={tokens['border-subtle'] as string}
            strokeWidth={1}
          />
          <SvgText
            x={g.padding.left - 6}
            y={g.y(t) + 3}
            fill={tokens['text-tertiary'] as string}
            fontSize={10}
            textAnchor="end"
          >
            {formatValue(t)}
          </SvgText>
        </G>
      ))}
    </G>
  );
}
