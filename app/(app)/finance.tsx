import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Plus } from 'lucide-react-native';
import { format } from 'date-fns';
import { Screen } from '@/components/layout/Screen';
import { DataState } from '@/features/metrics/DataState';
import { Grid } from '@/components/layout/Grid';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { ProvenanceBadge } from '@/components/ui/Badge';
import { LineChart } from '@/components/charts/LineChart';
import { toChartData } from '@/components/charts/scales';
import { useAccounts, useCashflow, useCreateAccount, useLogTransaction } from '@/features/finance/useFinance';
import { useMetricData } from '@/features/metrics/MetricDataProvider';
import { ProjectionPanel } from '@/features/dashboard/ProjectionPanel';
import { RecurringPanel } from '@/features/finance/RecurringPanel';
import { axisFormatFor } from '@/features/dashboard/format';
import { formatMoney, formatPercent } from '@/lib/format';
import { money } from '@/lib/money';
import { lastNDays, parseLocalDate, todayLocal } from '@/lib/date';
import { userMessageOf } from '@/lib/errors';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import type { AccountKind } from '@/services/api/finance';

const KINDS: readonly { key: AccountKind; label: string }[] = [
  { key: 'cash', label: 'Cash' },
  { key: 'savings', label: 'Savings' },
  { key: 'investment', label: 'Investment' },
  { key: 'superannuation', label: 'Super' },
  { key: 'debt', label: 'Debt' },
];

export default function FinanceScreen() {
  return (
    <DataState>
      <FinanceContent />
    </DataState>
  );
}

function FinanceContent() {
  const { theme } = useTheme();
  const { isCompact } = useBreakpoint();
  const { width } = useWindowDimensions();
  const { seriesFor } = useMetricData();
  const accounts = useAccounts();
  const cashflow = useCashflow();
  const [composing, setComposing] = useState(false);

  const shell = isCompact ? 24 : 48 + (width >= 1024 ? 240 : 0);
  const chartWidth = Math.max(240, Math.min(1400, width) - shell - 32);

  const netWorthSeries = seriesFor('finance.net_worth_minor', lastNDays(365, todayLocal()));
  const rows = accounts.data ?? [];
  const assets = rows.filter((a) => !a.isLiability);
  const liabilities = rows.filter((a) => a.isLiability);

  // Liabilities are stored negative (enforced by a database constraint), so
  // net worth is a plain sum — exactly what the projection trigger computes.
  // Taking abs() here made the header and the chart disagree.
  const netWorthMinor = rows.reduce((acc, a) => acc + (a.latestMinor ?? 0), 0);
  const flow = cashflow.data;

  return (
    <Screen
      title="Finance"
      subtitle="Realised money only — accrued work income is tracked separately and never counted here"
      actions={
        <Pressable
          onPress={() => setComposing((v) => !v)}
          accessibilityRole="button"
          className="min-h-[44px] flex-row items-center gap-2 rounded-md bg-brand-primary px-4 py-2.5"
        >
          <Plus size={15} color="#fff" />
          <Text variant="label" className="text-white">
            {composing ? 'Close' : 'Add'}
          </Text>
        </Pressable>
      }
    >
      {composing && (
        <View className="mb-3">
          <FinanceComposer onDone={() => setComposing(false)} />
        </View>
      )}

      <Grid columns={3}>
        <Panel title="Net worth" action={<ProvenanceBadge provenance="derived" />}>
          <Text variant="display" numeric className="text-text-primary">
            {formatMoney(money(netWorthMinor))}
          </Text>
          <Text variant="caption" className="mt-1 text-text-tertiary">
            {assets.length} assets · {liabilities.length} liabilities
          </Text>
        </Panel>

        <Panel title="This month" action={<ProvenanceBadge provenance="measured" />}>
          <Text variant="display" numeric className="text-text-primary">
            {flow ? formatMoney(money(flow.netMinor)) : '—'}
          </Text>
          <Text variant="caption" className="mt-1 text-text-tertiary">
            {flow
              ? `${formatMoney(money(flow.incomeMinor), { compact: true })} in · ${formatMoney(money(flow.expenseMinor), { compact: true })} out`
              : 'No transactions yet'}
          </Text>
        </Panel>

        <Panel
          title="Savings rate"
          action={<ProvenanceBadge provenance="derived" />}
          footnote={flow ? `Over ${flow.transactionCount} transactions this month` : undefined}
        >
          <Text variant="display" numeric className="text-text-primary">
            {flow?.savingsRate === null || flow === undefined
              ? '—'
              : formatPercent(flow.savingsRate, 1)}
          </Text>
          <Text variant="caption" className="mt-1 text-text-tertiary">
            {flow?.savingsRate === null ? 'No income recorded this month' : '(income − expenses) ÷ income'}
          </Text>
        </Panel>
      </Grid>

      <View className="mb-3">
        <Panel
          title="Net worth over time"
          action={<ProvenanceBadge provenance="measured" />}
          footnote="Each point is the sum of every account's most recent balance on that day. Gaps are drawn as gaps."
        >
          <LineChart
            data={toChartData(netWorthSeries.points)}
            color={palette.domain.finance[theme]}
            width={chartWidth}
            height={220}
            zeroBased={false}
            formatValue={axisFormatFor('finance.net_worth_minor')}
            formatDate={(d) => format(parseLocalDate(d), 'd MMM yyyy')}
          />
        </Panel>
      </View>

      <View className="mb-3">
        <Panel
          title="Accounts"
          footnote="An account's value is its most recent balance, never the sum of its history"
        >
          {rows.length === 0 ? (
            <Text variant="bodySm" className="text-text-secondary">
              No accounts yet. Add one to start tracking net worth.
            </Text>
          ) : (
            rows.map((a) => (
              <View
                key={a.id}
                className="flex-row items-center justify-between border-b border-border-subtle py-2.5 last:border-b-0"
              >
                <View>
                  <Text variant="bodySm" className="text-text-primary">{a.name}</Text>
                  <Text variant="micro" className="text-text-tertiary">
                    {a.kind}
                    {a.asOf ? ` · as of ${format(parseLocalDate(a.asOf), 'd MMM')}` : ' · no balance yet'}
                  </Text>
                </View>
                <Text
                  variant="bodySm"
                  numeric
                  className={a.isLiability ? 'text-semantic-negative' : 'text-text-primary'}
                >
                  {a.latestMinor === null ? '—' : formatMoney(money(a.latestMinor))}
                </Text>
              </View>
            ))
          )}
        </Panel>
      </View>

      <View className="mb-3">
        <RecurringPanel />
      </View>

      <ProjectionPanel width={chartWidth} />
    </Screen>
  );
}

function FinanceComposer({ onDone }: { onDone: () => void }) {
  const createAccount = useCreateAccount();
  const logTransaction = useLogTransaction();
  const [mode, setMode] = useState<'account' | 'transaction'>('transaction');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AccountKind>('savings');
  const [amount, setAmount] = useState('');
  const [validation, setValidation] = useState<string | null>(null);

  const submit = (): void => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value === 0) {
      setValidation('Enter an amount');
      return;
    }
    setValidation(null);
    // Dollars in, integer minor units stored. Never a float in the database.
    const minor = Math.round(value * 100);

    if (mode === 'account') {
      if (!name.trim()) {
        setValidation('Give the account a name');
        return;
      }
      createAccount.mutate(
        { name: name.trim(), kind, openingMinor: kind === 'debt' ? -Math.abs(minor) : minor },
        { onSuccess: onDone },
      );
    } else {
      logTransaction.mutate(
        { amountMinor: minor, description: name.trim() || 'Entry' },
        { onSuccess: onDone },
      );
    }
  };

  const busy = createAccount.isPending || logTransaction.isPending;
  const failure = createAccount.error ?? logTransaction.error;

  return (
    <Panel title="Add" footnote="Amounts are entered in dollars and stored as integer cents">
      <View className="mb-3 flex-row gap-1.5">
        {(['transaction', 'account'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => setMode(m)}
            accessibilityRole="button"
            className={`flex-1 items-center rounded-md border px-3 py-2 ${
              m === mode ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
            }`}
          >
            <Text variant="label" className={m === mode ? 'text-brand-primary' : 'text-text-secondary'}>
              {m === 'transaction' ? 'Transaction' : 'Account'}
            </Text>
          </Pressable>
        ))}
      </View>

      {mode === 'account' && (
        <View className="mb-3 flex-row flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <Pressable
              key={k.key}
              onPress={() => setKind(k.key)}
              accessibilityRole="button"
              className={`rounded-md border px-3 py-1.5 ${
                k.key === kind ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
              }`}
            >
              <Text variant="caption" className={k.key === kind ? 'text-brand-primary' : 'text-text-secondary'}>
                {k.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <Field
        label={mode === 'account' ? 'Account name' : 'Description'}
        value={name}
        onChangeText={setName}
        placeholder={mode === 'account' ? 'Everyday savings' : 'Groceries'}
      />
      <Field
        label={mode === 'account' ? 'Opening balance (dollars)' : 'Amount (negative for money out)'}
        value={amount}
        onChangeText={setAmount}
        keyboardType="numbers-and-punctuation"
        placeholder={mode === 'account' ? '12500' : '-85.40'}
      />

      {validation && (
        <Text variant="caption" className="mb-2 text-semantic-negative">{validation}</Text>
      )}
      {failure && (
        <Text variant="caption" className="mb-2 text-semantic-negative">{userMessageOf(failure)}</Text>
      )}

      <Button label={mode === 'account' ? 'Add account' : 'Log transaction'} onPress={submit} loading={busy} />
    </Panel>
  );
}
