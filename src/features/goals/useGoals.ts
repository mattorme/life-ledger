import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { useMetricData } from '@/features/metrics/MetricDataProvider';
import { queryKeys } from '@/services/queryKeys';
import { archiveGoal, createGoal, fetchGoals, type CreateGoalInput } from '@/services/api/goals';
import { evaluateGoal, type GoalProgress } from './goals';
import { todayLocal } from '@/lib/date';

export function useGoals(): {
  goals: readonly GoalProgress[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
} {
  const { seriesFor } = useMetricData();
  const today = todayLocal();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: queryKeys.goalList(),
    queryFn: fetchGoals,
    staleTime: 60_000,
  });

  return {
    goals: (data ?? []).map((g) => evaluateGoal(g, seriesFor, today)),
    isLoading,
    isError,
    error,
  };
}

export function useCreateGoal() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateGoalInput) => {
      if (!userId) throw new Error('Not signed in');
      return createGoal(userId, input);
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.goals }),
  });
}

export function useArchiveGoal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: archiveGoal,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.goals }),
  });
}
