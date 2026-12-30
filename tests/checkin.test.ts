import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Firestore } from 'firebase/firestore';
import { Alert } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Cache } from '../src/services/cache';
import {
  CHECKIN_NOTIFICATION_BODY,
  CHECKIN_NOTIFICATION_TITLE,
  formatCheckinTime,
  parseCheckinTime,
  shiftCheckinTime,
  summarizeCheckin,
} from '../src/services/checkin';
import { Ledger } from '../src/services/ledger';
import { localDate, models, seeds } from '../src/services/model';
import {
  checkinReminderHelp,
  checkinReminderKey,
  clearReminders,
  getCheckinReminder,
  impulseReminderKey,
  reminderKey,
  setCheckinReminder,
} from '../src/services/reminders';
import { view } from '../src/services/summary';

let mockSeq = 0;
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: () => ({ id: 'doc_' + ++mockSeq }),
}));

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5, NONE: 2 },
  SchedulableTriggerInputTypes: { MONTHLY: 'monthly', DATE: 'date', DAILY: 'daily' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
}));

const api = jest.requireMock('expo-notifications');

function database() {
  const sql = new DatabaseSync(':memory:');
  type Params = Array<string | number>;
  return {
    execSync: (s: string) => sql.exec(s),
    runSync: (s: string, ...args: Params) => sql.prepare(s).run(...args),
    getAllSync: (s: string, ...args: Params) => sql.prepare(s).all(...args),
    getFirstSync: (s: string, ...args: Params) => sql.prepare(s).get(...args),
    withTransactionSync(fn: () => void) {
      sql.exec('BEGIN');
      try {
        fn();
        sql.exec('COMMIT');
      } catch (e) {
        sql.exec('ROLLBACK');
        throw e;
      }
    },
    closeSync: () => sql.close(),
  } as unknown as SQLiteDatabase;
}

const beforeTen = new Date(2026, 11, 19, 20, 15, 0);
const period = localDate(beforeTen).slice(0, 7);
const rows = seeds(1).map((r) => ({ ...r, date: '', previous: null, revision: 'seed' }));
let db: SQLiteDatabase;
let cache: Cache;
let ledger: Ledger;

beforeEach(() => {
  jest.clearAllMocks();
  mockSeq = 0;
  api.setNotificationChannelAsync.mockResolvedValue({ importance: 5 });
  api.getPermissionsAsync.mockResolvedValue({
    status: 'undetermined',
    granted: false,
    canAskAgain: true,
  });
  api.requestPermissionsAsync.mockResolvedValue({ granted: true });
  api.scheduleNotificationAsync.mockResolvedValue('ok');
  api.cancelScheduledNotificationAsync.mockResolvedValue(undefined);
  api.getAllScheduledNotificationsAsync.mockResolvedValue([]);

  db = database();
  cache = new Cache(db, 'alice', period);
  cache.refresh(rows);
  ledger = new Ledger({} as Firestore, cache, jest.fn());
});

afterEach(() => {
  jest.useRealTimers();
  db.closeSync();
  jest.restoreAllMocks();
});

test('parseCheckinTime and formatCheckinTime validate HH:MM strings', () => {
  expect(parseCheckinTime('22:00')).toEqual({ hour: 22, minute: 0 });
  expect(parseCheckinTime('00:05')).toEqual({ hour: 0, minute: 5 });
  expect(parseCheckinTime('23:59')).toEqual({ hour: 23, minute: 59 });
  expect(parseCheckinTime('24:00')).toBeNull();
  expect(parseCheckinTime('9:00')).toBeNull();
  expect(parseCheckinTime('')).toBeNull();
  expect(parseCheckinTime(null)).toBeNull();

  expect(formatCheckinTime('22:00')).toBe('10:00 PM');
  expect(formatCheckinTime('00:00')).toBe('12:00 AM');
  expect(formatCheckinTime('12:30')).toBe('12:30 PM');
  expect(formatCheckinTime('bad')).toBe('Off');
  expect(formatCheckinTime(null)).toBe('Off');

  expect(shiftCheckinTime('22:00', 15)).toBe('22:15');
  expect(shiftCheckinTime('22:00', -15)).toBe('21:45');
  expect(shiftCheckinTime('23:50', 15)).toBe('00:05');
  expect(shiftCheckinTime('00:05', -15)).toBe('23:50');
});

test('summarizeCheckin computes today totals, deleted filter, streak, and next fire label', () => {
  jest.useFakeTimers({ now: beforeTen });
  const afterTen = new Date(2026, 11, 19, 22, 30, 0);
  const todayStr = localDate(beforeTen);

  ledger.setDailyReminderTime('22:00');
  const profile = cache.list('profile')[0].data;
  cache.save('profile', 'settings', { ...profile, streakCount: 4, lastLogDate: todayStr }, 'rev_s');

  ledger.save(
    'transactions',
    models.transactions.parse({
      type: 'expense',
      amountPaise: 18000,
      accountId: 'account_2',
      toAccountId: null,
      categoryId: 'category_1',
      note: 'Tea',
      occurredAt: new Date(2026, 11, 19, 11, 0, 0).toISOString(),
      monthKey: '2026-12',
      recurringId: null,
      deletedAt: null,
    }),
    'tx_1',
  );
  ledger.save(
    'transactions',
    models.transactions.parse({
      type: 'income',
      amountPaise: 50000,
      accountId: 'account_1',
      toAccountId: null,
      categoryId: 'category_12',
      note: 'Refund',
      occurredAt: new Date(2026, 11, 19, 14, 0, 0).toISOString(),
      monthKey: '2026-12',
      recurringId: null,
      deletedAt: null,
    }),
    'tx_2',
  );
  ledger.save(
    'transactions',
    models.transactions.parse({
      type: 'expense',
      amountPaise: 99900,
      accountId: 'account_0',
      toAccountId: null,
      categoryId: 'category_0',
      note: 'Deleted',
      occurredAt: new Date(2026, 11, 19, 15, 0, 0).toISOString(),
      monthKey: '2026-12',
      recurringId: null,
      deletedAt: Date.now(),
    }),
    'tx_del',
  );

  const evening = summarizeCheckin(cache, beforeTen);
  expect(evening).toEqual({
    enabled: true,
    time: '22:00',
    formattedTime: '10:00 PM',
    nextFireLabel: 'Tonight at 10:00 PM',
    todayCount: 2,
    todayExpensePaise: 18000,
    todayIncomePaise: 50000,
    loggedToday: true,
    streak: 4,
  });

  const late = summarizeCheckin(cache, afterTen);
  expect(late.nextFireLabel).toBe('Tomorrow at 10:00 PM');

  expect(view(cache).checkin.time).toBe('22:00');
});

test('setCheckinReminder gates permission on ask, schedules DAILY quick-add notification, and cancels cleanly', async () => {
  await expect(setCheckinReminder('alice', '22:00', false)).rejects.toThrow();
  expect(api.requestPermissionsAsync).not.toHaveBeenCalled();

  const scheduled = await setCheckinReminder('alice', '22:00', true);
  expect(scheduled).toBe(true);
  expect(api.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(api.setNotificationChannelAsync).toHaveBeenCalledWith('vaulta-checkin', {
    name: 'Daily check-in',
    importance: 5,
  });
  expect(api.scheduleNotificationAsync).toHaveBeenCalledWith({
    identifier: 'vaulta-checkin-alice',
    content: {
      title: CHECKIN_NOTIFICATION_TITLE,
      body: CHECKIN_NOTIFICATION_BODY,
      data: { screen: 'quick-add', source: 'checkin', uid: 'alice' },
    },
    trigger: {
      type: 'daily',
      channelId: 'vaulta-checkin',
      hour: 22,
      minute: 0,
    },
  });

  const cancelled = await setCheckinReminder('alice', null, false);
  expect(cancelled).toBe(false);
  expect(api.cancelScheduledNotificationAsync).toHaveBeenCalledWith('vaulta-checkin-alice');
});

test('blocked channel rejects scheduling and checkinReminderHelp prompts settings', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  api.setNotificationChannelAsync.mockResolvedValue({ importance: 2 });

  await expect(setCheckinReminder('alice', '22:00', true).catch(checkinReminderHelp)).resolves.toBeUndefined();
  expect(alert).toHaveBeenCalledWith(
    'Android settings',
    expect.stringContaining('Daily check-in'),
    expect.any(Array),
  );
  expect(api.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('getCheckinReminder and clearReminders include daily check-in notifications', async () => {
  api.getAllScheduledNotificationsAsync.mockResolvedValue([
    { identifier: reminderKey('alice', 'rent') },
    { identifier: impulseReminderKey('alice', 'imp_1') },
    { identifier: checkinReminderKey('alice') },
    { identifier: checkinReminderKey('bob') },
  ]);

  await expect(getCheckinReminder('alice')).resolves.toBe(true);
  await clearReminders('alice');

  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(3);
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('vaulta-bills-alice-rent');
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('vaulta-impulse-alice-imp_1');
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('vaulta-checkin-alice');
});

test('Ledger.setDailyReminderTime persists to profile settings and skips no-op updates', () => {
  ledger.setDailyReminderTime('22:00');
  expect(cache.list('profile')[0].data.dailyReminderTime).toBe('22:00');
  expect(cache.next()?.change.id).toBe('settings');

  const pendingBefore = cache.next();
  ledger.setDailyReminderTime('22:00');
  expect(cache.next()).toEqual(pendingBefore);

  ledger.setDailyReminderTime(null);
  expect(cache.list('profile')[0].data.dailyReminderTime).toBeNull();
});
