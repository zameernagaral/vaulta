import * as Notifications from 'expo-notifications';

const channelId = 'vaulta-bills';
export const reminderKey = (uid: string, id: string) => channelId + '-' + uid + '-' + id;
export async function setReminder(uid: string, id: string, day: number, enabled: boolean) {
  const identifier = reminderKey(uid, id);
  if (!enabled) return Notifications.cancelScheduledNotificationAsync(identifier);
  await Notifications.setNotificationChannelAsync(channelId, {
    name: 'Bill reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  if (!(await Notifications.requestPermissionsAsync()).granted)
    throw Error('Notifications disabled');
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
