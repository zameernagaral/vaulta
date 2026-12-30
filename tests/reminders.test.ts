import { Alert, Linking } from 'react-native';
import { autoCaptureAlertsEnabled, notifyAutoCaptured, scheduleImpulseReminder, setReminder, reminderHelp } from '../src/services/reminders';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5, NONE: 2 },
  SchedulableTriggerInputTypes: { MONTHLY: 'monthly' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
}));
const api = jest.requireMock('expo-notifications');
beforeEach(() => {
  jest.clearAllMocks();
  api.setNotificationChannelAsync.mockResolvedValue({ importance: 5 });
  api.getPermissionsAsync.mockResolvedValue({ status: 'undetermined', canAskAgain: true });
});
afterEach(() => jest.restoreAllMocks());

test('lock screen reminder uses only generic copy', async () => {
  api.getPermissionsAsync.mockResolvedValue({ granted: true });
  await scheduleImpulseReminder('alice', 'purchase', '2027-01-01T00:00:00Z');
  expect(api.scheduleNotificationAsync.mock.calls[0][0].content).toEqual({
    title: '48h cool-down complete',
    body: 'Open Vaulta to review your decision.',
    data: { screen: 'impulse-vault', uid: 'alice' },
  });
});

test('only opt-in can request permission and schedules the bill on the monthly channel', async () => {
  await expect(setReminder('a', 'rent', 4, true)).rejects.toThrow();
  expect(api.requestPermissionsAsync).not.toHaveBeenCalled();
  api.requestPermissionsAsync.mockResolvedValue({ granted: true });
  await setReminder('a', 'rent', 4, true, true);
  expect(api.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(api.scheduleNotificationAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      identifier: 'vaulta-bills-a-rent',
      trigger: { type: 'monthly', day: 4, hour: 9, minute: 0, channelId: 'vaulta-bills' },
    }),
  );
});
test('denial offers app settings without prompting again and handles unavailable settings', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openSettings').mockRejectedValue(Error('unavailable'));
  api.getPermissionsAsync.mockResolvedValue({ status: 'denied', canAskAgain: true });
  await setReminder('a', 'rent', 4, true, true).catch(reminderHelp);
  expect(api.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(api.scheduleNotificationAsync).not.toHaveBeenCalled();
  const button = alert.mock.calls[0][2]?.find((b) => b.text === 'Open app settings');
  await button?.onPress?.();
  expect(alert.mock.calls[1][0]).toBe('Open Settings manually');
});
test('blocked channel prevents scheduling but never prevents stopping a reminder', async () => {
  api.setNotificationChannelAsync.mockResolvedValue({ importance: 2 });
  await expect(setReminder('a', 'rent', 4, true, true)).rejects.toThrow();
  await setReminder('a', 'rent', 4, false);
  expect(api.getPermissionsAsync).not.toHaveBeenCalled();
  expect(api.cancelScheduledNotificationAsync).toHaveBeenCalledWith('vaulta-bills-a-rent');
});


test('auto-capture confirmation uses its Android channel and preserves paise', async () => {
  api.requestPermissionsAsync.mockResolvedValue({ granted: true });
  expect(await autoCaptureAlertsEnabled(true)).toBe(true);
  expect(api.setNotificationChannelAsync.mock.invocationCallOrder[0])
    .toBeLessThan(api.requestPermissionsAsync.mock.invocationCallOrder[0]);
  api.getPermissionsAsync.mockResolvedValue({ granted: true });
  await notifyAutoCaptured('alice', 'tx', 'expense', 335226, 'Amazon Pay on Delivery', 'Shopping', 'SMS');
  expect(api.scheduleNotificationAsync).toHaveBeenCalledWith({
    trigger: { channelId: 'vaulta-auto-capture' },
    content: {
      title: 'Auto-added ₹3,352.26 · Amazon Pay on Delivery',
      body: 'Shopping · SMS · Tap to edit or undo',
      data: { screen: 'auto-capture', uid: 'alice', txId: 'tx' },
    },
  });
});

test('auto-capture does not prompt from background delivery', async () => {
  await notifyAutoCaptured('alice', 'tx', 'transfer', 60000, 'ICCL - Mutual Funds', null, 'SMS');
  expect(api.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(api.scheduleNotificationAsync).not.toHaveBeenCalled();
});
