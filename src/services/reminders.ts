import * as Notifications from 'expo-notifications';

import { showDeviceSettings } from './deviceSettings';

Notifications.setNotificationHandler({
  handleNotification: async ({ request }) => {
    const bill = request.content.data?.screen === 'bills';
    return {
      shouldShowBanner: bill,
      shouldShowList: bill,
      shouldPlaySound: bill,
      shouldSetBadge: false,
    };
  },
});

class NotificationsBlocked extends Error {}

export function reminderHelp(error: unknown) {
  showDeviceSettings(
    error instanceof NotificationsBlocked
      ? 'To receive bill reminders, allow notifications and enable Bill reminders in Notifications. Return to Vaulta and try again.'
      : 'Vaulta could not update this reminder. Check Notifications in app settings, then try again.',
  );
}

const channelId = 'vaulta-bills';
export const reminderKey = (uid: string, id: string) => channelId + '-' + uid + '-' + id;
export async function setReminder(
  uid: string,
  id: string,
  day: number,
  enabled: boolean,
  ask = false,
) {
  const identifier = reminderKey(uid, id);
  if (!enabled) return Notifications.cancelScheduledNotificationAsync(identifier);
  const channel = await Notifications.setNotificationChannelAsync(channelId, {
    name: 'Bill reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  if (channel?.importance === Notifications.AndroidImportance.NONE)
    throw new NotificationsBlocked();
  let permission = await Notifications.getPermissionsAsync();
  if (ask && permission.status === 'undetermined' && permission.canAskAgain)
    permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new NotificationsBlocked();
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title: 'Vaulta',
      body: 'Check your upcoming bills.',
      data: { screen: 'bills', uid },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
      channelId,
      day,
      hour: 9,
      minute: 0,
    },
  });
}
export async function reminders(uid: string) {
  return (await Notifications.getAllScheduledNotificationsAsync())
    .filter((n) => n.identifier.startsWith(channelId + '-' + uid + '-'))
    .map((n) => n.identifier);
}
export async function clearReminders(uid: string) {
  const keys = await reminders(uid);
  await Promise.all(keys.map((key) => Notifications.cancelScheduledNotificationAsync(key)));
}
