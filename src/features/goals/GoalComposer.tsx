import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useCreateGoal } from './useGoals';
import { METRICS, getMetric } from '@/analytics/registry';
import { todayLocal } from '@/lib/date';
import { userMessageOf } from '@/lib/errors';
import type { GoalKind } from './goals';

/** Targets are entered in display units and converted to canonical SI here. */
const toCanonical = (slug: string, entered: number): number => {
  const { valueType } = getMetric(slug);
  if (valueType === 'duration_s') return entered * 3600;   // hours in
  if (valueType === 'mass_g') return entered * 1000;       // kg in
  if (valueType === 'money_minor') return entered * 100;   // dollars in
  return entered;
};

const unitLabel = (slug: string): string => {
  const { valueType } = getMetric(slug);
  if (valueType === 'duration_s') return 'hours';
  if (valueType === 'mass_g') return 'kg';
  if (valueType === 'money_minor') return 'dollars';
  if (valueType === 'score') return 'score (1-10)';
  return 'count';
};

const KINDS: readonly { key: GoalKind; label: string; hint: string }[] = [
  { key: 'cumulative_total', label: 'Total', hint: 'Accumulate a total by the deadline' },
  { key: 'daily_average', label: 'Average', hint: 'Hold a daily average' },
];

export function GoalComposer({ onDone }: { onDone: () => void }) {
  const create = useCreateGoal();
  const [slug, setSlug] = useState('work.deep_work_s');
  const [kind, setKind] = useState<GoalKind>('cumulative_total');
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [deadline, setDeadline] = useState(`${todayLocal().slice(0, 4)}-12-31`);
  const [validation, setValidation] = useState<string | null>(null);

  const submit = (): void => {
    const value = Number(target);
    if (!Number.isFinite(value) || value <= 0) {
      setValidation('Enter a target greater than zero');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
      setValidation('Deadline must be YYYY-MM-DD');
      return;
    }
    setValidation(null);

    create.mutate(
      {
        title: title.trim() || `${getMetric(slug).displayName} target`,
        metricSlug: slug,
        kind,
        targetValue: toCanonical(slug, value),
        baselineValue: 0,
        startDate: todayLocal().slice(0, 4) + '-01-01',
        deadline,
      },
      { onSuccess: onDone },
    );
  };

  return (
    <Panel title="New goal" footnote="Targets are entered in everyday units and stored in SI">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
        <View className="flex-row gap-1.5">
          {Object.keys(METRICS).map((s) => (
            <Pressable
              key={s}
              onPress={() => setSlug(s)}
              accessibilityRole="button"
              className={`rounded-md border px-3 py-1.5 ${
                s === slug ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
              }`}
            >
              <Text variant="caption" className={s === slug ? 'text-brand-primary' : 'text-text-secondary'}>
                {getMetric(s).displayName}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <View className="mb-3 flex-row gap-1.5">
        {KINDS.map((k) => (
          <Pressable
            key={k.key}
            onPress={() => setKind(k.key)}
            accessibilityRole="button"
            className={`flex-1 rounded-md border px-3 py-2 ${
              k.key === kind ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
            }`}
          >
            <Text variant="label" className={k.key === kind ? 'text-brand-primary' : 'text-text-secondary'}>
              {k.label}
            </Text>
            <Text variant="micro" className="text-text-tertiary">{k.hint}</Text>
          </Pressable>
        ))}
      </View>

      <Field
        label="Title"
        value={title}
        onChangeText={setTitle}
        placeholder={`${getMetric(slug).displayName} target`}
      />
      <Field
        label={`Target (${unitLabel(slug)})`}
        value={target}
        onChangeText={setTarget}
        keyboardType="numeric"
        placeholder="500"
      />
      <Field label="Deadline" value={deadline} onChangeText={setDeadline} placeholder="YYYY-MM-DD" />

      {validation && (
        <Text variant="caption" className="mb-2 text-semantic-negative">{validation}</Text>
      )}
      {create.isError && (
        <Text variant="caption" className="mb-2 text-semantic-negative">
          {userMessageOf(create.error)}
        </Text>
      )}

      <Button label="Create goal" onPress={submit} loading={create.isPending} />
    </Panel>
  );
}
