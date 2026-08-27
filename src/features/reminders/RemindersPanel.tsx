import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, BellOff } from 'lucide-react-native';
import { format } from 'date-fns';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/services/queryKeys';
import {
  createReminder, deleteReminder, fetchReminders, setReminderEnabled,
} from '@/services/api/reminders';
import { permissionState, requestPermission, syncSchedule, type PermissionState } from '@/services/notifications';
import { describeReminder, nextFiring } from './schedule';
import { userMessageOf } from '@/lib/errors';
import { palette } from '@/design/tokens';
import { useTheme } from '@/design/theme';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function RemindersPanel() {
  const { userId } = useAuth();
  const { theme } = useTheme();
  const queryClient = useQueryClient();
  const [permission, setPermission] = useState<PermissionState | null>(null);
  const [label, setLabel] = useState('Log your day');
  const [time, setTime] = useState('21:00');
  const [weekdays, setWeekdays] = useState<ReadonlySet<number>>(new Set());
  const [validation, setValidation] = useState<string | null>(null);

  const reminders = useQuery({
    queryKey: [...queryKeys.entries, 'reminders'],
    queryFn: fetchReminders,
    staleTime: 60_000,
  });

  useEffect(() => {
    void permissionState().then(setPermission);
  }, []);

  // The device schedule is derived from the stored set, never edited directly.
  useEffect(() => {
    if (!reminders.data || permission !== 'granted') return;
    void syncSchedule(reminders.data);
  }, [reminders.data, permission]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: queryKeys.entries });

  const create = useMutation({
    mutationFn: (input: { label: string; hour: number; minute: number; weekdays: number[] }) => {
      if (!userId) throw new Error('Not signed in');
      return createReminder(userId, input);
    },
    onSuccess: () => void invalidate(),
  });

  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      setReminderEnabled(id, enabled),
    onSuccess: () => void invalidate(),
  });

  const remove = useMutation({
    mutationFn: deleteReminder,
    onSuccess: () => void invalidate(),
  });

  const submit = (): void => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
    if (!match) {
      setValidation('Use a 24-hour time like 21:00');
      return;
    }
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59) {
      setValidation('That is not a real time');
      return;
    }
    setValidation(null);
    create.mutate({ label: label.trim() || 'Log your day', hour, minute, weekdays: [...weekdays] });
  };

  const list = reminders.data ?? [];
  const now = new Date();

  return (
    <Panel
      title="Reminders"
      footnote="Scheduled on this device. No push service, no device tokens — nothing leaves your phone."
    >
      {permission === 'unsupported' && (
        <View className="mb-3 rounded-md border border-border-subtle bg-bg-raised p-3">
          <Text variant="bodySm" className="text-text-secondary">
            Reminders are a phone feature. Your schedule is saved here and will fire once you open
            the app on iOS or Android.
          </Text>
        </View>
      )}

      {permission === 'denied' && Platform.OS !== 'web' && (
        <View className="mb-3 flex-row items-center gap-2 rounded-md border border-border-subtle bg-bg-raised p-3">
          <BellOff size={14} color={palette.semantic.warning[theme]} />
          <View className="flex-1">
            <Text variant="bodySm" className="text-text-secondary">
              Notifications are turned off for Life Ledger.
            </Text>
            <Pressable
              onPress={() => void requestPermission().then(setPermission)}
              accessibilityRole="button"
              className="min-h-[44px] justify-center"
            >
              <Text variant="caption" className="text-brand-primary">Ask again</Text>
            </Pressable>
          </View>
        </View>
      )}

      {list.map((reminder) => {
        const next = nextFiring(reminder, now);
        return (
          <View
            key={reminder.id}
            className="flex-row items-center justify-between border-b border-border-subtle py-2.5"
          >
            <View className="flex-1 pr-3">
              <Text
                variant="bodySm"
                className={reminder.isEnabled ? 'text-text-primary' : 'text-text-tertiary'}
              >
                {reminder.label}
              </Text>
              <Text variant="micro" className="text-text-tertiary">
                {describeReminder(reminder)}
                {next && reminder.isEnabled ? ` · next ${format(next, 'EEE d MMM, HH:mm')}` : ''}
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Pressable
                onPress={() => toggle.mutate({ id: reminder.id, enabled: !reminder.isEnabled })}
                accessibilityRole="switch"
                accessibilityState={{ checked: reminder.isEnabled }}
                className={`min-h-[44px] justify-center rounded-md border px-3 ${
                  reminder.isEnabled ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
                }`}
              >
                <Text
                  variant="micro"
                  className={reminder.isEnabled ? 'text-brand-primary' : 'text-text-tertiary'}
                >
                  {reminder.isEnabled ? 'On' : 'Off'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => remove.mutate(reminder.id)}
                accessibilityRole="button"
                accessibilityLabel="Delete reminder"
                className="p-2"
              >
                <Trash2 size={13} color={palette.text.tertiary[theme]} />
              </Pressable>
            </View>
          </View>
        );
      })}

      <View className="mt-3">
        <Field label="Reminder" value={label} onChangeText={setLabel} placeholder="Log your day" />
        <Field label="Time (24h)" value={time} onChangeText={setTime} placeholder="21:00" />

        <Text variant="micro" className="mb-1.5 text-text-tertiary">
          Days — leave empty for every day
        </Text>
        <View className="mb-3 flex-row flex-wrap gap-1.5">
          {DAYS.map((day, index) => {
            const iso = index + 1;
            const active = weekdays.has(iso);
            return (
              <Pressable
                key={day}
                onPress={() =>
                  setWeekdays((current) => {
                    const next = new Set(current);
                    if (next.has(iso)) next.delete(iso);
                    else next.add(iso);
                    return next;
                  })
                }
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                className={`rounded-md border px-2.5 py-1.5 ${
                  active ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
                }`}
              >
                <Text variant="micro" className={active ? 'text-brand-primary' : 'text-text-tertiary'}>
                  {day}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {validation && (
          <Text variant="caption" className="mb-2 text-semantic-negative">{validation}</Text>
        )}
        {create.isError && (
          <Text variant="caption" className="mb-2 text-semantic-negative">
            {userMessageOf(create.error)}
          </Text>
        )}

        <Button label="Add reminder" onPress={submit} loading={create.isPending} />

        {permission !== 'granted' && permission !== 'unsupported' && (
          <View className="mt-2">
            <Button
              label="Allow notifications"
              variant="ghost"
              onPress={() => void requestPermission().then(setPermission)}
            />
          </View>
        )}
      </View>
    </Panel>
  );
}
