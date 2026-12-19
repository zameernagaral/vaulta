import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import * as Notifications from 'expo-notifications';
import * as Reanimated from 'react-native-reanimated';
import { Alert } from 'react-native';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockSelection = jest.fn(async () => { });
const mockSuccess = jest.fn(async () => { });
jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  notificationAsync: () => mockSuccess(),
  selectionAsync: () => mockSelection(),
}));

const mockSetCheckinReminder = jest.fn(
  async (_uid: string, _time: string | null, _ask?: boolean) => true,
);
const mockCheckinReminderHelp = jest.fn((_error: unknown) => { });
jest.mock('../src/services/reminders', () => {
  const actual = jest.requireActual('../src/services/reminders');
  return {
    ...actual,
    setCheckinReminder: (uid: string, time: string | null, ask?: boolean) =>
      mockSetCheckinReminder(uid, time, ask),
    checkinReminderHelp: (error: unknown) => mockCheckinReminderHelp(error),
  };
});

let mockRows: { kind: string; id: string; data: Record<string, unknown> }[] = [];
let mockLastResponse: ReturnType<typeof Notifications.useLastNotificationResponse> = null;
const mockSetDailyReminderTime = jest.fn((time: string | null) => {
  const profile = mockRows.find((r) => r.kind === 'profile' && r.id === 'settings');
  if (profile) profile.data = { ...profile.data, dailyReminderTime: time };
});

jest.mock('../src/services/session', () => ({
  useFirebaseSession: () => ({
    access: 'active',
    theme: 'automatic',
    lockEnabled: false,
    unlock: jest.fn(async () => { }),
    toggleLock: jest.fn(async () => { }),
    signOut: jest.fn(async () => { }),
    erase: jest.fn(async () => { }),
    ledger: {
      online: true,
      save: jest.fn(),
      setTheme: jest.fn(),
      setDailyReminderTime: mockSetDailyReminderTime,
      cache: {
        uid: 'alice',
        period: '2026-12',
        pendingIds: () => new Set(),
        ready: true,
        list: (kind: string) => mockRows.filter((r) => r.kind === kind),
      },
      status: '',
      sync: jest.fn(),
    },
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockLastResponse = null;
  jest
    .spyOn(Notifications, 'useLastNotificationResponse')
    .mockImplementation(() => mockLastResponse);
  mockSetCheckinReminder.mockResolvedValue(true);
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: { kind: string; id: string; data: Record<string, unknown> }) => ({ ...r }));
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('daily-checkin enables 10 PM check-in, switches time preset, disables, and opens Quick Entry', async () => {
  await renderRouter('app', { initialUrl: '/daily-checkin' });
  expect(await screen.findByText('10 PM Check-In')).toBeTruthy();
  expect(screen.getByText("Log today's cash/UPI?")).toBeTruthy();

  await fireEvent.press(screen.getByText('Enable 10:00 PM check-in'));
  await waitFor(() => {
    expect(mockSetCheckinReminder).toHaveBeenCalledWith('alice', '22:00', true);
    expect(mockSetDailyReminderTime).toHaveBeenCalledWith('22:00');
    expect(mockSuccess).toHaveBeenCalled();
  });

  await fireEvent.press(screen.getByText('9:00 PM'));
  await waitFor(() => {
    expect(mockSetCheckinReminder).toHaveBeenCalledWith('alice', '21:00', true);
    expect(mockSetDailyReminderTime).toHaveBeenCalledWith('21:00');
  });

  await fireEvent.press(screen.getByText('Turn off check-in'));
  await waitFor(() => {
    expect(mockSetCheckinReminder).toHaveBeenCalledWith('alice', null, false);
    expect(mockSetDailyReminderTime).toHaveBeenCalledWith(null);
  });

  await fireEvent.press(screen.getByText('Log now →'));
  expect(await screen.findByText('10-second check-in')).toBeTruthy();
  expect(screen.getByText(/Nothing logged yet today/)).toBeTruthy();

  await fireEvent.press(screen.getByText('Dismiss'));
  expect(screen.queryByText('10-second check-in')).toBeNull();
});

test('daily-checkin shows inline alert and settings helper when notifications are blocked', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => { });
  mockSetCheckinReminder.mockRejectedValueOnce(new Error('blocked'));

  await renderRouter('app', { initialUrl: '/daily-checkin' });
  await fireEvent.press(await screen.findByText('Enable 10:00 PM check-in'));

  expect(await screen.findByText(/Notifications are blocked or unavailable/)).toBeTruthy();
  expect(mockCheckinReminderHelp).toHaveBeenCalled();
  expect(mockSetDailyReminderTime).not.toHaveBeenCalled();
});

test('tapping the 10 PM check-in notification routes straight to Quick Entry with banner', async () => {
  mockLastResponse = {
    actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
    notification: {
      date: Date.now(),
      request: {
        identifier: 'vaulta-checkin-alice',
        content: {
          title: '10-second check-in',
          subtitle: null,
          body: "Log today's cash/UPI?",
          data: { screen: 'quick-add', source: 'checkin', uid: 'alice' },
          sound: null,
        },
        trigger: { type: 'daily', hour: 22, minute: 0, channelId: 'vaulta-checkin' },
      },
    },
  } as unknown as ReturnType<typeof Notifications.useLastNotificationResponse>;

  await renderRouter('app');
  expect(await screen.findByText('10-second check-in')).toBeTruthy();
  expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
});

test('settings shows Daily check-in and navigates to /daily-checkin', async () => {
  await renderRouter('app', { initialUrl: '/settings' });
  expect(await screen.findByText('Daily check-in')).toBeTruthy();
  await fireEvent.press(screen.getByText('Set up 10 PM check-in'));
  expect(await screen.findByText('10 PM Check-In')).toBeTruthy();
});

test('minimalist Hick’s Law layout shows 3 choices, opens Quick Entry on preview tap, and honors reduced motion', async () => {
  jest.spyOn(Reanimated, 'useReducedMotion').mockImplementation(() => true);

  await renderRouter('app', { initialUrl: '/daily-checkin' });
  expect(await screen.findByText('9:00 PM')).toBeTruthy();
  expect(screen.getAllByText('10:00 PM').length).toBeGreaterThanOrEqual(1);
  expect(screen.getByText('11:00 PM')).toBeTruthy();
  expect(screen.queryByText('8:00 PM')).toBeNull();
  expect(screen.queryByText('10:30 PM')).toBeNull();
  expect(screen.queryByText('10-second routine')).toBeNull();

  await fireEvent.press(screen.getByText("Log today's cash/UPI?"));
  expect(await screen.findByText('10-second check-in')).toBeTruthy();
});

test('minimalist 3D stage keeps zero clutter and supports interactive 3D watch chime', async () => {
  await renderRouter('app', { initialUrl: '/daily-checkin' });
  expect(await screen.findByText('Off')).toBeTruthy();
  expect(screen.queryByText('TODAY')).toBeNull();
  expect(screen.queryByText('STREAK')).toBeNull();
  expect(screen.queryByText('FINE-TUNE')).toBeNull();

  await fireEvent.press(screen.getByLabelText('3D check-in watch set to 10:00 PM'));
  expect(await screen.findByText('Chime ready · Opens Quick Entry')).toBeTruthy();
});
