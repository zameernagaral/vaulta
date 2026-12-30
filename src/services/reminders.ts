import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import {
  CHECKIN_NOTIFICATION_BODY,
  CHECKIN_NOTIFICATION_TITLE,
  parseCheckinTime,
} from './checkin';
import { WRAPPED_NOTIFICATION_BODY, WRAPPED_NOTIFICATION_TITLE } from './wrapped';
import { showDeviceSettings } from './deviceSettings';
import { isDiscreet } from './discreet';

Notifications.setNotificationHandler({
  handleNotification: async ({ request }) => {
    const screen = request.content.data?.screen;
    const allow =
      screen === 'bills' ||
      screen === 'impulse-vault' ||
      screen === 'quick-add' ||
      screen === 'money-wrapped' ||
      screen === 'auto-capture';
    return {
      shouldShowBanner: allow,
      shouldShowList: allow,
      shouldPlaySound: allow,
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
      day: Math.min(Math.max(1, Math.trunc(day)), 28),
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
  const all = await Notifications.getAllScheduledNotificationsAsync();
  const impulseKeys = all
    .filter((n) => n.identifier.startsWith(impulseChannelId + '-' + uid + '-'))
    .map((n) => n.identifier);
  const checkinKeys = all
    .filter((n) => n.identifier === checkinReminderKey(uid))
    .map((n) => n.identifier);
  const wrappedKeys = all
    .filter((n) => n.identifier === wrappedReminderKey(uid))
    .map((n) => n.identifier);
  await Promise.all(
    [...keys, ...impulseKeys, ...checkinKeys, ...wrappedKeys].map((key) =>
      Notifications.cancelScheduledNotificationAsync(key),
    ),
  );
}

const impulseChannelId = 'vaulta-impulse';
export const impulseReminderKey = (uid: string, id: string) =>
  impulseChannelId + '-' + uid + '-' + id;

/** Schedule a best-effort local reminder when an item's 48h cool-down expires. */
export async function scheduleImpulseReminder(
  uid: string,
  id: string,
  expiresAtIso: string,
  ask = false,
): Promise<boolean> {
  try {
    const channel = await Notifications.setNotificationChannelAsync(impulseChannelId, {
      name: 'Impulse cool-down',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    if (channel?.importance === Notifications.AndroidImportance.NONE) return false;
    let permission = await Notifications.getPermissionsAsync();
    if (ask && permission.status === 'undetermined' && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (!permission.granted) return false;
    await Notifications.scheduleNotificationAsync({
      identifier: impulseReminderKey(uid, id),
      content: {
        title: '48h cool-down complete',
        body: 'Open Vaulta to review your decision.',
        data: { screen: 'impulse-vault', uid },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        channelId: impulseChannelId,
        date: new Date(expiresAtIso),
      },
    });
    return true;
  } catch {
    return false;
  }
}

/** Cancel a scheduled 48h cool-down reminder without throwing. */
export async function cancelImpulseReminder(uid: string, id: string) {
  try {
    await Notifications.cancelScheduledNotificationAsync(impulseReminderKey(uid, id));
  } catch {
    // Ignore cancellation failures when notification was never scheduled or already fired.
  }
}

const checkinChannelId = 'vaulta-checkin';
export const checkinReminderKey = (uid: string) => checkinChannelId + '-' + uid;

export function checkinReminderHelp(error: unknown) {
  showDeviceSettings(
    error instanceof NotificationsBlocked
      ? 'To receive the 10 PM check-in, allow notifications and enable Daily check-in in Notifications. Return to Vaulta and try again.'
      : 'Vaulta could not update the daily check-in. Check Notifications in app settings, then try again.',
  );
}

/** Schedule or cancel the gentle nightly check-in notification that opens Quick Entry. */
export async function setCheckinReminder(
  uid: string,
  time: string | null,
  ask = false,
): Promise<boolean> {
  const identifier = checkinReminderKey(uid);
  const parsed = parseCheckinTime(time);
  if (!parsed) {
    await Notifications.cancelScheduledNotificationAsync(identifier);
    return false;
  }
  const channel = await Notifications.setNotificationChannelAsync(checkinChannelId, {
    name: 'Daily check-in',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  if (channel?.importance === Notifications.AndroidImportance.NONE) {
    throw new NotificationsBlocked();
  }
  let permission = await Notifications.getPermissionsAsync();
  if (ask && permission.status === 'undetermined' && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) throw new NotificationsBlocked();
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title: CHECKIN_NOTIFICATION_TITLE,
      body: CHECKIN_NOTIFICATION_BODY,
      data: { screen: 'quick-add', source: 'checkin', uid },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      channelId: checkinChannelId,
      hour: parsed.hour,
      minute: parsed.minute,
    },
  });
  return true;
}

export async function getCheckinReminder(uid: string): Promise<boolean> {
  return (await Notifications.getAllScheduledNotificationsAsync()).some(
    (n) => n.identifier === checkinReminderKey(uid),
  );
}

const wrappedChannelId = 'vaulta-wrapped';
export const wrappedReminderKey = (uid: string) => wrappedChannelId + '-' + uid;

export function wrappedReminderHelp(error: unknown) {
  showDeviceSettings(
    error instanceof NotificationsBlocked
      ? 'To receive the monthly Money Wrapped recap, allow notifications and enable Money Wrapped in Notifications. Return to Vaulta and try again.'
      : 'Vaulta could not update the Money Wrapped reminder. Check Notifications in app settings, then try again.',
  );
}

/** Schedule or cancel the 1st-of-month local notification for Money Wrapped. */
export async function setWrappedReminder(
  uid: string,
  enabled: boolean,
  ask = false,
): Promise<boolean> {
  const identifier = wrappedReminderKey(uid);
  if (!enabled) {
    await Notifications.cancelScheduledNotificationAsync(identifier);
    return false;
  }
  const channel = await Notifications.setNotificationChannelAsync(wrappedChannelId, {
    name: 'Money Wrapped',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  if (channel?.importance === Notifications.AndroidImportance.NONE) {
    throw new NotificationsBlocked();
  }
  let permission = await Notifications.getPermissionsAsync();
  if (ask && permission.status === 'undetermined' && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) throw new NotificationsBlocked();
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title: WRAPPED_NOTIFICATION_TITLE,
      body: WRAPPED_NOTIFICATION_BODY,
      data: { screen: 'money-wrapped', uid },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
      channelId: wrappedChannelId,
      day: 1,
      hour: 9,
      minute: 0,
    },
  });
  return true;
}

export async function getWrappedReminder(uid: string): Promise<boolean> {
  return (await Notifications.getAllScheduledNotificationsAsync()).some(
    (n) => n.identifier === wrappedReminderKey(uid),
  );
}

const autoCaptureChannelId = 'vaulta-auto-capture';

export async function autoCaptureAlertsEnabled(request = false): Promise<boolean> {
  try {
    const channel = await Notifications.setNotificationChannelAsync(autoCaptureChannelId, {
      name: 'Auto-captured transactions',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    let permission = await Notifications.getPermissionsAsync();
    if (request && !permission.granted && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
    }
    return permission.granted && (Platform.OS !== 'android' ||
      (!!channel && channel.importance !== Notifications.AndroidImportance.NONE));
  } catch {
    return false;
  }
}

/** Sends a quiet instant confirmation notification when Smart Auto-Add logs a transaction. */
export async function notifyAutoCaptured(
  uid: string,
  txId: string,
  type: 'expense' | 'income' | 'transfer',
  amountPaise: number,
  merchant: string,
  categoryName: string | null,
  sourceApp: string,
): Promise<void> {
  try {
    if (!await autoCaptureAlertsEnabled()) return;
    const discreet = isDiscreet();
    const rupees = (amountPaise / 100).toLocaleString('en-IN', {
      maximumFractionDigits: 2,
      minimumFractionDigits: amountPaise % 100 ? 2 : 0,
    });
    const sign = type === 'income' ? '+' : '';
    const title = discreet
      ? 'Vaulta · New auto-captured entry'
      : `Auto-added ${sign}₹${rupees}${merchant ? ` · ${merchant}` : ''}`;
    const label = { income: 'Income', expense: 'Expense', transfer: 'Transfer' }[type];
    const body = discreet
      ? 'Open Vaulta to review or undo'
      : `${categoryName ?? label} · ${sourceApp} · Tap to edit or undo`;
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: { screen: 'auto-capture', uid, txId },
      },
      trigger: { channelId: autoCaptureChannelId },
    });
  } catch {
    // Never block transaction capture if notification delivery fails.
  }
}
