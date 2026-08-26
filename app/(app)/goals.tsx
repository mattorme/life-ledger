import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { format } from 'date-fns';
import { Plus, Archive } from 'lucide-react-native';
import { Screen } from '@/components/layout/Screen';
import { DataState } from '@/features/metrics/DataState';
import { Grid } from '@/components/layout/Grid';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { ProvenanceBadge } from '@/components/ui/Badge';
import { ProgressRing } from '@/components/charts/ProgressRing';
import { goalRows, showsProjection } from '@/features/goals/display';
import { useArchiveGoal, useGoals } from '@/features/goals/useGoals';
import { GoalComposer } from '@/features/goals/GoalComposer';
import { formatFor } from '@/features/dashboard/format';
import { getMetric } from '@/analytics/registry';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';
import { parseLocalDate } from '@/lib/date';
import { userMessageOf } from '@/lib/errors';
import type { PaceStatus } from '@/features/goals/goals';

const STATUS_LABEL: Record<PaceStatus, string> = {
  ahead: 'Ahead of pace',
  on_track: 'On track',
  behind: 'Behind pace',
  at_risk: 'At risk',
  achieved: 'Achieved',
};

const STATUS_CLASS: Record<PaceStatus, string> = {
  ahead: 'text-semantic-positive',
  on_track: 'text-semantic-positive',
  behind: 'text-semantic-warning',
  at_risk: 'text-semantic-negative',
  achieved: 'text-semantic-positive',
};

export default function GoalsScreen() {
  return (
    <DataState>
      <GoalsScreenContent />
    </DataState>
  );
}

function GoalsScreenContent() {
  const { theme } = useTheme();
  const { goals, isLoading, isError, error } = useGoals();
  const archive = useArchiveGoal();
  const [composing, setComposing] = useState(false);

  return (
    <Screen
      title="Goals"
      subtitle="Progress, pace and projected completion — computed from your logged history"
      actions={
        <Pressable
          onPress={() => setComposing((v) => !v)}
          accessibilityRole="button"
          className="min-h-[44px] flex-row items-center gap-2 rounded-md bg-brand-primary px-4 py-2.5"
        >
          <Plus size={15} color="#fff" />
          <Text variant="label" className="text-white">
            {composing ? 'Close' : 'New goal'}
          </Text>
        </Pressable>
      }
    >
      {composing && (
        <View className="mb-3">
          <GoalComposer onDone={() => setComposing(false)} />
        </View>
      )}

      {isError && (
        <View className="mb-3">
          <Panel title="Could not load goals">
            <Text variant="bodySm" className="text-semantic-negative">
              {userMessageOf(error)}
            </Text>
          </Panel>
        </View>
      )}

      {!isLoading && goals.length === 0 && !isError && (
        <Panel title="No goals yet">
          <Text variant="bodySm" className="text-text-secondary">
            A goal turns a metric into a pace you can be ahead of or behind. Set a target and a
            deadline, and the projection updates as you log.
          </Text>
        </Panel>
      )}

      <Grid columns={2}>
        {goals.map((p) => {
          const metric = getMetric(p.goal.metricSlug);
          const fmt = formatFor(p.goal.metricSlug);
          const color = palette.domain[metric.domainId][theme];

          return (
            <Panel
              key={p.goal.id}
              title={p.goal.title}
              action={
                <View className="flex-row items-center gap-2">
                  <ProvenanceBadge provenance="goal" />
                  <Pressable
                    onPress={() => archive.mutate(p.goal.id)}
                    accessibilityRole="button"
                    accessibilityLabel="Archive goal"
                    className="p-2"
                  >
                    <Archive size={14} color={palette.text.tertiary[theme]} />
                  </Pressable>
                </View>
              }
              footnote={`${p.daysElapsed} days elapsed · ${p.daysRemaining} remaining · deadline ${format(parseLocalDate(p.goal.deadline), 'd MMM yyyy')}`}
            >
              <View className="flex-row items-center gap-4">
                <ProgressRing
                  ratio={p.progressRatio}
                  color={color}
                  label={`${Math.round(p.progressRatio * 100)}%`}
                  caption="complete"
                />

                <View className="flex-1 gap-1.5">
                  <View className="flex-row items-baseline gap-1.5">
                    <Text variant="displaySm" numeric className="text-text-primary">
                      {fmt(p.currentValue)}
                    </Text>
                    <Text variant="caption" className="text-text-tertiary">
                      of {fmt(p.goal.targetValue)}
                    </Text>
                  </View>

                  <Text variant="label" className={STATUS_CLASS[p.status]}>
                    {STATUS_LABEL[p.status]}
                  </Text>

                  <View className="mt-1 gap-0.5">
                    {goalRows(p).map((row) => (
                      <Text key={row.label} variant="micro" className="text-text-tertiary">
                        {row.label} {row.value}
                      </Text>
                    ))}
                    {showsProjection(p) && (
                      <Text variant="micro" className="text-text-secondary">
                        {p.projectedCompletion
                          ? `Projected around ${format(parseLocalDate(p.projectedCompletion), 'MMMM yyyy')}`
                          : 'Not projected to complete at the current rate'}
                      </Text>
                    )}
                  </View>
                </View>
              </View>
            </Panel>
          );
        })}
      </Grid>

      <Panel title="How these are calculated">
        <Text variant="bodySm" className="text-text-secondary">
          Progress is measured against your logged history, not against a schedule. Current pace is
          what you have averaged since the goal started; required pace is what remains, divided by
          the days left. Projected completion extends your current pace forward — it is an estimate,
          and it moves as your behaviour changes.
        </Text>
      </Panel>
    </Screen>
  );
}
