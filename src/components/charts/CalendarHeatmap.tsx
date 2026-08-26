import { useMemo } from 'react';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { View } from 'react-native';
import { parseLocalDate } from '@/lib/date';
import { useThemeTokens } from '@/design/theme';
import type { Point } from '@/analytics/types';

export interface CalendarHeatmapProps {
  readonly points: readonly Point[];
  readonly color: string;
  readonly cell?: number;
  readonly gap?: number;
  readonly weeks?: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function CalendarHeatmap({
  points, color, cell = 11, gap = 3, weeks = 26,
}: CalendarHeatmapProps) {
  const tokens = useThemeTokens();

  const { cells, width, height, monthLabels } = useMemo(() => {
    const recent = points.slice(-weeks * 7);
    const values = recent.flatMap((p) => (p.value === null ? [] : [p.value]));
    const max = values.length ? Math.max(...values) : 1;

    const first = recent[0];
    // Pad so the grid starts on a Monday column.
    const offset = first ? (parseLocalDate(first.date).getDay() + 6) % 7 : 0;

    const built = recent.map((p, i) => {
      const idx = i + offset;
      const date = parseLocalDate(p.date);
      return {
        key: p.date,
        month: date.getMonth(),
        dayOfMonth: date.getDate(),
        x: Math.floor(idx / 7) * (cell + gap),
        y: (idx % 7) * (cell + gap),
        intensity: p.value === null ? null : max === 0 ? 0 : Math.max(0.08, p.value / max),
      };
    });

    const labels = built.reduce<{ x: number; label: string }[]>((acc, c) => {
      const previous = acc[acc.length - 1];
      const isNewMonth = previous?.label !== MONTHS[c.month];
      if (isNewMonth && c.dayOfMonth <= 7) {
        acc.push({ x: c.x, label: MONTHS[c.month] as string });
      }
      return acc;
    }, []);

    const cols = Math.ceil((recent.length + offset) / 7);
    return {
      cells: built,
      width: cols * (cell + gap),
      height: 7 * (cell + gap) + 14,
      monthLabels: labels,
    };
  }, [points, weeks, cell, gap]);

  if (cells.length === 0) return <View style={{ height }} />;

  return (
    <View>
      <Svg width={width} height={height}>
        {monthLabels.map((m, i) => (
          <SvgText
            key={`${m.label}-${i}`} x={m.x} y={height - 3}
            fill={tokens['text-tertiary'] as string} fontSize={9}
          >
            {m.label}
          </SvgText>
        ))}
        {cells.map((c) => (
          <Rect
            key={c.key}
            x={c.x} y={c.y} width={cell} height={cell} rx={2}
            fill={c.intensity === null ? (tokens['bg-raised'] as string) : color}
            opacity={c.intensity === null ? 0.5 : c.intensity}
          />
        ))}
      </Svg>
    </View>
  );
}
