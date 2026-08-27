import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react-native';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/services/queryKeys';
import {
  createRecurringRule, fetchFxRates, fetchRecurringRules, materialiseRecurring, setRuleActive,
} from '@/services/api/recurring';
import { describeRule, nextOccurrence, type Frequency } from '@/analytics/domain/recurrence';
import { formatMoney } from '@/lib/format';
import { money } from '@/lib/money';
import { todayLocal, parseLocalDate } from '@/lib/date';
import { userMessageOf } from '@/lib/errors';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';
import { format } from 'date-fns';

const FREQUENCIES: readonly Frequency[] = ['weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly'];

export function RecurringPanel({ baseCurrency = 'AUD' }: { baseCurrency?: string }) {
  const { userId } = useAuth();
  const { theme } = useTheme();
  const queryClient = useQueryClient();
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [validation, setValidation] = useState<string | null>(null);

  const rules = useQuery({
    queryKey: [...queryKeys.finance, 'recurring'],
    queryFn: fetchRecurringRules,
    staleTime: 60_000,
  });

  const rates = useQuery({
    queryKey: [...queryKeys.finance, 'fx', baseCurrency],
    queryFn: () => fetchFxRates(baseCurrency),
    staleTime: 6 * 60 * 60_000,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.finance });
    void queryClient.invalidateQueries({ queryKey: queryKeys.metrics });
  };

  const create = useMutation({
    mutationFn: (input: Parameters<typeof createRecurringRule>[1]) => {
      if (!userId) throw new Error('Not signed in');
      return createRecurringRule(userId, input);
    },
    onSuccess: () => { setDescription(''); setAmount(''); invalidate(); },
  });

  const generate = useMutation({ mutationFn: materialiseRecurring, onSuccess: invalidate });
  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => setRuleActive(id, active),
    onSuccess: invalidate,
  });

  const submit = (): void => {
    const value = Number(amount);
    if (!description.trim()) { setValidation('Give it a description'); return; }
    if (!Number.isFinite(value) || value === 0) { setValidation('Enter an amount'); return; }
    setValidation(null);
    create.mutate({
      description: description.trim(),
      amountMinor: Math.round(value * 100),
      currency: baseCurrency,
      frequency,
      startDate: todayLocal(),
    });
  };

  const list = rules.data ?? [];

  return (
    <View className="gap-3">
      <Panel
        title="Recurring"
        action={
          <Pressable
            onPress={() => generate.mutate()}
            accessibilityRole="button"
            className="flex-row items-center gap-1.5 p-2"
          >
            <RefreshCw size={13} color={palette.brand.primary[theme]} />
            <Text variant="caption" className="text-brand-primary">
              {generate.isPending ? 'Generating…' : 'Generate'}
            </Text>
          </Pressable>
        }
        footnote="Rules become concrete transactions up to 90 days ahead. Analytics only ever sees real rows — no statistic evaluates a recurrence rule."
      >
        {list.map((rule) => {
          const next = rule.isActive
            ? nextOccurrence(
                { frequency: rule.frequency, interval: rule.interval,
                  startDate: rule.startDate, endDate: rule.endDate, count: null },
                todayLocal(),
              )
            : null;

          return (
            <View
              key={rule.id}
              className="flex-row items-center justify-between border-b border-border-subtle py-2.5"
            >
              <View className="flex-1 pr-3">
                <Text
                  variant="bodySm"
                  className={rule.isActive ? 'text-text-primary' : 'text-text-tertiary'}
                >
                  {rule.description}
                </Text>
                <Text variant="micro" className="text-text-tertiary">
                  {describeRule({
                    frequency: rule.frequency, interval: rule.interval,
                    startDate: rule.startDate, endDate: rule.endDate, count: null,
                  })}
                  {next ? ` · next ${format(parseLocalDate(next), 'd MMM')}` : ''}
                </Text>
              </View>
              <View className="flex-row items-center gap-3">
                <Text
                  variant="bodySm"
                  numeric
                  className={rule.amountMinor < 0 ? 'text-semantic-negative' : 'text-text-primary'}
                >
                  {formatMoney(money(rule.amountMinor, rule.currency))}
                </Text>
                <Pressable
                  onPress={() => toggle.mutate({ id: rule.id, active: !rule.isActive })}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: rule.isActive }}
                  className={`min-h-[44px] justify-center rounded-md border px-3 ${
                    rule.isActive ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
                  }`}
                >
                  <Text
                    variant="micro"
                    className={rule.isActive ? 'text-brand-primary' : 'text-text-tertiary'}
                  >
                    {rule.isActive ? 'On' : 'Off'}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })}

        <View className="mt-3">
          <View className="mb-3 flex-row flex-wrap gap-1.5">
            {FREQUENCIES.map((f) => (
              <Pressable
                key={f}
                onPress={() => setFrequency(f)}
                accessibilityRole="button"
                className={`rounded-md border px-3 py-1.5 ${
                  f === frequency ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
                }`}
              >
                <Text variant="caption" className={f === frequency ? 'text-brand-primary' : 'text-text-secondary'}>
                  {f}
                </Text>
              </Pressable>
            ))}
          </View>

          <Field label="Description" value={description} onChangeText={setDescription} placeholder="Rent" />
          <Field
            label="Amount (negative for money out)"
            value={amount}
            onChangeText={setAmount}
            keyboardType="numbers-and-punctuation"
            placeholder="-2150"
          />

          {validation && (
            <Text variant="caption" className="mb-2 text-semantic-negative">{validation}</Text>
          )}
          {(create.isError || generate.isError) && (
            <Text variant="caption" className="mb-2 text-semantic-negative">
              {userMessageOf(create.error ?? generate.error)}
            </Text>
          )}
          {generate.isSuccess && generate.data && (
            <Text variant="caption" className="mb-2 text-semantic-positive">
              Generated {generate.data.generated} transactions.
            </Text>
          )}

          <Button label="Add rule" onPress={submit} loading={create.isPending} />
        </View>
      </Panel>

      {(rates.data?.length ?? 0) > 0 && (
        <Panel
          title="Exchange rates"
          footnote={`Against ${baseCurrency}. A transaction is valued at the rate in force on its own date, not today's — otherwise history moves every time the market does.`}
        >
          <View className="flex-row flex-wrap gap-x-6 gap-y-1">
            {(rates.data ?? []).map((rate) => (
              <View key={rate.quote} className="flex-row items-baseline gap-1.5">
                <Text variant="caption" className="text-text-tertiary">{rate.quote}</Text>
                <Text variant="bodySm" numeric className="text-text-primary">
                  {rate.rate.toFixed(4)}
                </Text>
              </View>
            ))}
          </View>
          <Text variant="micro" className="mt-2 text-text-tertiary">
            As of {rates.data?.[0]?.asOf ?? '—'}
          </Text>
        </Panel>
      )}
    </View>
  );
}
