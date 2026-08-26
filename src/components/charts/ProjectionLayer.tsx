import { G, Line, Path } from 'react-native-svg';
import { useThemeTokens } from '@/design/theme';
import { linePath, type ChartGeometry } from './scales';

export interface ProjectionDatum {
  readonly date: string;
  readonly value: number;
  readonly lower: number | null;
  readonly upper: number | null;
}

export interface ProjectionLayerProps {
  readonly projection: readonly ProjectionDatum[];
  readonly geometry: ChartGeometry;
  readonly color: string;
  readonly boundaryDate: string | null;
}

/**
 * Observed data is solid; projected data is dashed, banded and separated by a
 * rule at today. Enforced here so no caller can render them alike.
 * See docs/06-design-system.md §7.
 */
export function ProjectionLayer({
  projection, geometry: g, color, boundaryDate,
}: ProjectionLayerProps) {
  const tokens = useThemeTokens();
  if (projection.length < 2) return null;

  const withBand = projection.filter((p) => p.lower !== null && p.upper !== null);
  const bandPath =
    withBand.length < 2
      ? null
      : `M${withBand.map((p) => `${g.x(p.date)},${g.y(p.upper as number)}`).join('L')}` +
        `L${[...withBand].reverse().map((p) => `${g.x(p.date)},${g.y(p.lower as number)}`).join('L')}Z`;

  return (
    <G>
      {bandPath && <Path d={bandPath} fill={color} opacity={0.12} />}
      <Path
        d={linePath(projection.map((p) => ({ date: p.date, value: p.value })), g)}
        stroke={color}
        strokeWidth={2}
        strokeDasharray="4 4"
        opacity={0.6}
        fill="none"
      />
      {boundaryDate && (
        <Line
          x1={g.x(boundaryDate)}
          x2={g.x(boundaryDate)}
          y1={g.padding.top}
          y2={g.padding.top + g.innerHeight}
          stroke={tokens['border-strong'] as string}
          strokeWidth={1}
          strokeDasharray="2 3"
        />
      )}
    </G>
  );
}
