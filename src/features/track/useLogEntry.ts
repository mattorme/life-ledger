import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/services/queryKeys';
import {
  logSleep, logStudySession, logWellbeing, logWorkSession, logWorkout,
} from '@/services/api/entries';

export type QuickAction =
  | { readonly kind: 'work'; readonly seconds: number; readonly flavour: 'deep' | 'billable' | 'meeting' }
  | { readonly kind: 'study'; readonly seconds: number }
  | { readonly kind: 'workout' }
  | { readonly kind: 'sleep'; readonly hours: number }
  | { readonly kind: 'wellbeing'; readonly mood?: number; readonly focus?: number };

const secondsAgo = (seconds: number): { startedAt: Date; endedAt: Date } => {
  const endedAt = new Date();
  return { startedAt: new Date(endedAt.getTime() - seconds * 1000), endedAt };
};

/**
 * Writes go to the normalised domain tables; the projection triggers derive
 * the measurements, so the client never writes to the analytics spine
 * directly. See docs/03-data-model.md §3.
 */
export function useLogEntry() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ['log-entry'],
    mutationFn: async (action: QuickAction): Promise<void> => {
      if (!userId) throw new Error('Not signed in');

      switch (action.kind) {
        case 'work': {
          const timing = secondsAgo(action.seconds);
          await logWorkSession(userId, {
            ...timing,
            isDeepWork: action.flavour === 'deep',
            isBillable: action.flavour === 'billable' || action.flavour === 'deep',
            isMeeting: action.flavour === 'meeting',
            rateMinor: action.flavour === 'meeting' ? undefined : 15_000,
          });
          return;
        }
        case 'study':
          await logStudySession(userId, secondsAgo(action.seconds));
          return;
        case 'workout':
          await logWorkout(userId, { startedAt: new Date() });
          return;
        case 'sleep': {
          const wakeTime = new Date();
          await logSleep(userId, {
            wakeTime,
            bedtime: new Date(wakeTime.getTime() - action.hours * 3_600_000),
          });
          return;
        }
        case 'wellbeing':
          await logWellbeing(userId, { mood: action.mood, focus: action.focus });
          return;
      }
    },
    onSuccess: () => {
      // Structural keys mean this invalidates the metric subtree only.
      void queryClient.invalidateQueries({ queryKey: queryKeys.metrics });
    },
  });
}
