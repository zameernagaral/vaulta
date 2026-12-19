import { AppState, Share } from 'react-native';
import * as Notifications from 'expo-notifications';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';
import type { Entry } from '../src/services/model';
import { wrappedReminderKey } from '../src/services/reminders';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockSelection = jest.fn(async () => {});
const mockNotification = jest.fn(async (_type?: unknown) => {});
let mockReduced = false;

jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light' },
  notificationAsync: (type: unknown) => mockNotification(type),
  selectionAsync: () => mockSelection(),
}));

const mockGyroRemove = jest.fn();
const mockGyroAvailable = jest.fn(async () => true);
const mockGyroSetInterval = jest.fn();
const mockGyroAddListener = jest.fn(() => ({ remove: mockGyroRemove }));

jest.mock('expo-sensors', () => ({
  Gyroscope: {
    isAvailableAsync: () => mockGyroAvailable(),
    setUpdateInterval: (ms: number) => mockGyroSetInterval(ms),
    addListener: () => mockGyroAddListener(),
  },
}));

type MockRow = { kind: string; id: string; data: Record<string, unknown> };
let mockRows: MockRow[] = [];
const mockMonthTransactions = jest.fn<Promise<{ id: string; data: Entry }[]>, [string]>();

jest.mock('../src/services/session', () => ({
  useFirebaseSession: () => ({
    access: 'active',
    theme: 'automatic',
    unlock: jest.fn(async () => {}),
    ledger: {
      online: true,
      save: jest.fn(),
      setTheme: jest.fn(),
      monthTransactions: (period: string) => mockMonthTransactions(period),
      cache: {
        uid: 'alice',
        period: '2026-12',
        pendingIds: () => new Set(),
        ready: true,
        list: (kind: string) => mockRows.filter((r) => r.kind === kind),
        transactionsFor: (period: string) =>
          mockRows.filter((r) => r.kind === 'transactions' && r.data.monthKey === period),
      },
      status: '',
      sync: jest.fn(),
    },
  }),
}));

function isoAt(date: string, hour = 12) {
  return new Date(`${date}T${String(hour).padStart(2, '0')}:00:00`).toISOString();
}

function novOctTransactions(): Record<string, { id: string; data: Entry }[]> {
  return {
    '2026-11': [
      {
        id: 'sal_nov',
        data: {
          type: 'income',
          amountPaise: 5000000,
          accountId: 'account_1',
          toAccountId: null,
          categoryId: 'category_12',
          note: 'Monthly salary',
          occurredAt: isoAt('2026-11-01'),
          monthKey: '2026-11',
          recurringId: null,
          deletedAt: null,
        },
      },
      {
        id: 'food_nov',
        data: {
          type: 'expense',
          amountPaise: 120000,
          accountId: 'account_2',
          toAccountId: null,
          categoryId: 'category_0',
          note: 'Dinner party',
          occurredAt: isoAt('2026-11-05'),
          monthKey: '2026-11',
          recurringId: null,
          deletedAt: null,
        },
      },
      {
        id: 'cb_nov',
        data: {
          type: 'income',
          amountPaise: 20000,
          accountId: 'account_2',
          toAccountId: null,
          categoryId: 'category_14',
          note: 'Cashback',
          occurredAt: isoAt('2026-11-06'),
          monthKey: '2026-11',
          recurringId: null,
          linkedExpenseId: 'food_nov',
          deletedAt: null,
        },
      },
      {
        id: 'shop_nov',
        data: {
          type: 'expense',
          amountPaise: 50000,
          accountId: 'account_0',
          toAccountId: null,
          categoryId: 'category_5',
          note: 'Desk lamp',
          occurredAt: isoAt('2026-11-08'),
          monthKey: '2026-11',
          recurringId: null,
          deletedAt: null,
        },
      },
    ],
    '2026-10': [
      {
        id: 'sal_oct',
        data: {
          type: 'income',
          amountPaise: 5000000,
          accountId: 'account_1',
          toAccountId: null,
          categoryId: 'category_12',
          note: 'Salary',
          occurredAt: isoAt('2026-10-01'),
          monthKey: '2026-10',
          recurringId: null,
          deletedAt: null,
        },
      },
      {
        id: 'exp_oct',
        data: {
          type: 'expense',
          amountPaise: 300000,
          accountId: 'account_1',
          toAccountId: null,
          categoryId: 'category_0',
          note: 'Groceries bulk',
          occurredAt: isoAt('2026-10-10'),
          monthKey: '2026-10',
          recurringId: null,
          deletedAt: null,
        },
      },
    ],
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  AppState.currentState = 'active';
  mockReduced = false;
  mockGyroAvailable.mockResolvedValue(true);
  jest.spyOn(Reanimated, 'useReducedMotion').mockImplementation(() => mockReduced);
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: MockRow) => ({ ...r }));
  const map = novOctTransactions();
  mockMonthTransactions.mockImplementation(async (period: string) => map[period] ?? []);
});

describe('Money Wrapped UI', () => {
  it('renders minimalist 4-card story with exact INR values and Hick’s Law controls', async () => {
    await renderRouter('app', { initialUrl: '/money-wrapped?period=2026-11' });

    await waitFor(() => {
      expect(screen.getByText('TOP CATEGORY')).toBeTruthy();
      expect(screen.getByText('Food & Dining')).toBeTruthy();
      expect(screen.getByText('67% of monthly spend')).toBeTruthy();
    });
    expect(screen.getAllByText('₹1,000').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByLabelText('Previous card')).toBeNull();
    expect(screen.getByText('Next')).toBeTruthy();

    await fireEvent.press(screen.getByText('Next'));
    await waitFor(() => {
      expect(screen.getByText('NO-SPEND STREAK')).toBeTruthy();
      expect(screen.getByText('22 days')).toBeTruthy();
      expect(screen.getByText('Nov 9 – Nov 30')).toBeTruthy();
      expect(screen.getByLabelText('Previous card')).toBeTruthy();
    });
    expect(mockSelection).toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Card 3: Saved vs. Last Month'));
    await waitFor(() => {
      expect(screen.getByText('VS. OCT 2026')).toBeTruthy();
      expect(screen.getByText('+₹1,500')).toBeTruthy();
      expect(screen.getByText('Saved more than Oct 2026')).toBeTruthy();
    });

    await fireEvent.press(screen.getByText('Next'));
    await waitFor(() => {
      expect(screen.getByText('BIGGEST EXPENSE')).toBeTruthy();
      expect(screen.getByText('Food & Dining · Dinner party')).toBeTruthy();
      expect(screen.getByText('Nov 5 · −₹200 cashback')).toBeTruthy();
      expect(screen.getByText('Done')).toBeTruthy();
    });

    await fireEvent.press(screen.getByLabelText('Previous card'));
    await waitFor(() => expect(screen.getByText('Next')).toBeTruthy());
  });

  it('switches months cleanly via the minimalist month strip', async () => {
    await renderRouter('app', { initialUrl: '/money-wrapped?period=2026-11' });

    await waitFor(() => expect(screen.getByText('Nov 2026')).toBeTruthy());
    await fireEvent.press(screen.getByLabelText('Previous month'));

    await waitFor(() => {
      expect(screen.getByText('Oct 2026')).toBeTruthy();
      expect(mockMonthTransactions).toHaveBeenCalledWith('2026-10');
    });
    expect(mockSelection).toHaveBeenCalled();
  });

  it('shows offline baseline gracefully on Card 3 when previous month fails to load', async () => {
    const map = novOctTransactions();
    mockMonthTransactions.mockImplementation(async (period: string) => {
      if (period === '2026-10') throw new Error('Reconnect');
      return map[period] ?? [];
    });

    await renderRouter('app', { initialUrl: '/money-wrapped?period=2026-11' });

    await waitFor(() => expect(screen.getByText('TOP CATEGORY')).toBeTruthy());
    await fireEvent.press(screen.getByLabelText('Card 3: Saved vs. Last Month'));
    await waitFor(() => {
      expect(screen.getByText('Offline')).toBeTruthy();
      expect(screen.getByText('Oct 2026 is offline')).toBeTruthy();
    });
  });

  it('toggles the quiet 1st-of-month alert switch and fires success haptic', async () => {
    await renderRouter('app', { initialUrl: '/money-wrapped?period=2026-11' });

    await waitFor(() => expect(screen.getByText('1st-of-month alert: Off')).toBeTruthy());
    await fireEvent.press(screen.getByRole('switch', { name: '1st-of-month alert: Off' }));

    await waitFor(() => {
      expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          identifier: wrappedReminderKey('alice'),
          trigger: expect.objectContaining({ type: 'monthly', day: 1, hour: 9, minute: 0 }),
        }),
      );
      expect(screen.getByText('1st-of-month alert: On')).toBeTruthy();
    });
    expect(mockNotification).toHaveBeenCalledWith('success');

    await fireEvent.press(screen.getByRole('switch', { name: '1st-of-month alert: On' }));
    await waitFor(() => {
      expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
        wrappedReminderKey('alice'),
      );
      expect(screen.getByText('1st-of-month alert: Off')).toBeTruthy();
    });
  });

  it('shows minimalist empty state and offline retry state cleanly', async () => {
    mockMonthTransactions.mockResolvedValue([]);
    await renderRouter('app', { initialUrl: '/money-wrapped?period=2026-08' });

    await waitFor(() => {
      expect(screen.getByText('Nothing in Aug 2026')).toBeTruthy();
      expect(screen.getByText('Log entry')).toBeTruthy();
      expect(screen.getByText('Check previous month')).toBeTruthy();
    });

    mockMonthTransactions.mockRejectedValueOnce(new Error('Offline'));
    await fireEvent.press(screen.getByLabelText('Check previous month'));

    await waitFor(() => {
      expect(screen.getByText('Offline or uncached')).toBeTruthy();
      expect(screen.getByText('Retry')).toBeTruthy();
    });

    const map = novOctTransactions();
    mockMonthTransactions.mockImplementation(async (period: string) => map[period] ?? []);
    await fireEvent.press(screen.getByText('Retry'));

    await waitFor(() => expect(screen.getByText('Nothing in Jul 2026')).toBeTruthy());
  });

  it('disables gyroscope listener when reduced motion is enabled', async () => {
    mockReduced = true;
    await renderRouter('app', { initialUrl: '/money-wrapped?period=2026-11' });

    await waitFor(() => expect(screen.getByText('TOP CATEGORY')).toBeTruthy());
    expect(mockGyroAddListener).not.toHaveBeenCalled();
  });

  it('shows the Monthly Wrapped entry card on the Analysis tab', async () => {
    mockRows.push({
      kind: 'transactions',
      id: 'dec_food',
      data: {
        type: 'expense',
        amountPaise: 45000,
        accountId: 'account_2',
        toAccountId: null,
        categoryId: 'category_0',
        note: 'Lunch',
        occurredAt: isoAt('2026-12-03'),
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    });

    await renderRouter('app', { initialUrl: '/(tabs)/analysis' });

    await waitFor(() => {
      expect(screen.getByText('Monthly Wrapped')).toBeTruthy();
      expect(screen.getByLabelText('Open Monthly Money Wrapped recap')).toBeTruthy();
    });
  });

  it('keeps cards 1–3 clutter-free, supports 3D spin tap, and reveals Share recap on Card 4', async () => {
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction } as never);

    await renderRouter('app', { initialUrl: '/money-wrapped?period=2026-11' });

    await waitFor(() => {
      expect(screen.getByText('TOP CATEGORY')).toBeTruthy();
    });

    // Hick's Law: Share is hidden until the user finishes the recap on Card 4
    expect(screen.queryByLabelText('Share monthly wrapped recap')).toBeNull();

    const spinButtons = screen.getAllByLabelText('Spin 3D model');
    await fireEvent.press(spinButtons[0]);
    expect(mockSelection).toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Card 4: Biggest Single Expense'));
    await waitFor(() => {
      expect(screen.getByLabelText('Share monthly wrapped recap')).toBeTruthy();
    });

    await fireEvent.press(screen.getByLabelText('Share monthly wrapped recap'));
    await waitFor(() => {
      expect(shareSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Nov 2026 Money Wrapped',
          message: expect.stringContaining('MyMoneyZ · Nov 2026 Wrapped'),
        }),
      );
      expect(screen.getByText('Recap ready to share.')).toBeTruthy();
    });
    shareSpy.mockRestore();
  });
});
