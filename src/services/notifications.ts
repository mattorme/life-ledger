import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { buildTriggers, type Reminder } from '@/features/reminders/schedule';

/**
 * Local notifications only.
 *
 * No push service, no device tokens, nothing leaves the phone — the schedule
 * lives on the device and fires there. A tracking app's reminders are the last
 * thing that should require a server round trip or a third party.
 */

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Reminders this app scheduled, so we never cancel someone else's. */
const CATEGORY = 'life-ledger-reminder';

export type PermissionState = 'granted' | 'denied' | 'unsupported';

export async function requestPermission(): Promise<PermissionState> {
  // Web notifications need a service worker and a different permission model;
  // out of scope rather than half-working.
  if (Platform.OS === 'web') return 'unsupported';

  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return 'granted';
  if (!existing.canAskAgain) return 'denied';

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted ? 'granted' : 'denied';
}

export async function permissionState(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'unsupported';
  const existing = await Notifications.getPermissionsAsync();
  return existing.granted ? 'granted' : 'denied';
}

/**
 * Replaces every scheduled reminder with the current set.
 *
 * Cancel-then-schedule rather than diffing: the platform gives each trigger a
 * fresh identifier, so tracking which one belongs to which reminder across
 * edits is more state than it is worth.
 */
export async function syncSchedule(reminders: readonly Reminder[]): Promise<number> {
  if (Platform.OS === 'web') return 0;

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of scheduled) {
    if (item.content.data?.category === CATEGORY) {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }

  let count = 0;
  for (const reminder of reminders) {
    for (const trigger of buildTriggers(reminder)) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: reminder.label,
          body: 'Open Life Ledger to log it.',
          data: { category: CATEGORY, reminderId: reminder.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
          ...trigger,
        } as Notifications.NotificationTriggerInput,
      });
      count += 1;
    }
  }
  return count;
}

export async function cancelAll(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
