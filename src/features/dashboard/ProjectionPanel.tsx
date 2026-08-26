import { View } from 'react-native';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { ProvenanceBadge } from '@/components/ui/Badge';
import { projectCompound } from '@/analytics/projections/engine';
import { formatMoney } from '@/lib/format';
import { money } from '@/lib/money';
import { useDashboard } from './useDashboard';
import { useBreakpoint } from '@/hooks/useBreakpoint';

const HORIZONS = [1, 3, 5, 10] as const;

/**
 * Financial uncertainty is dominated by market return, which cannot be
 * estimated from the user's own data — so this shows labelled scenarios
 * rather than a statistical interval. See docs/05-projections-engine.md §2.
 */
export function ProjectionPanel({ width: _width }: { width: number }) {
  const d = useDashboard();
  const { isCompact } = useBreakpoint();
  const current = d.netWorth.current;

  if (current === null) {
    return (
      <Panel title="Net worth projection">
        <Text variant="body" className="text-text-secondary">
          No balance history yet.
        </Text>
      </Panel>
    );
  }

  return (
    <Panel
      title="Net worth — projected scenarios"
      action={<ProvenanceBadge provenance="projection" />}
      footnote="Estimates, not forecasts. Ranges reflect three assumed real return rates, not a statistical confidence interval — actual market returns will differ. Inflation assumed at 2.5%."
    >
      <View className="mb-4 flex-row items-baseline gap-2">
        <Text variant="display" numeric className="text-text-primary">
          {formatMoney(money(Math.round(current)))}
        </Text>
        <Text variant="caption" className="text-text-tertiary">today</Text>
      </View>

      <View className={isCompact ? 'gap-2' : 'flex-row gap-2'}>
        {HORIZONS.map((years) => {
          const scenarios = projectCompound({
            principal: current,
            monthlyContribution: 180_000, // $1,800
            annualRate: 0.07,
            annualInflation: 0.025,
            months: years * 12,
            startDate: d.today,
          });
          const low = scenarios[0]!;
          const mid = scenarios[1]!;
          const high = scenarios[2]!;

          return (
            <View
              key={years}
              className="flex-1 rounded-md border border-border-subtle bg-bg-raised p-3"
            >
              <Text variant="micro" className="text-text-tertiary">
                In {years} {years === 1 ? 'year' : 'years'}
              </Text>
              <Text variant="displaySm" numeric className="mt-1 text-text-primary">
                {formatMoney(money(Math.round(mid.finalNominal)), { compact: true })}
              </Text>
              <Text variant="caption" numeric className="text-text-secondary">
                {formatMoney(money(Math.round(low.finalNominal)), { compact: true })} –{' '}
                {formatMoney(money(Math.round(high.finalNominal)), { compact: true })}
              </Text>
              <Text variant="micro" numeric className="mt-1 text-text-tertiary">
                {formatMoney(money(Math.round(mid.finalReal)), { compact: true })} in today&apos;s money
              </Text>
            </View>
          );
        })}
      </View>
    </Panel>
  );
}
