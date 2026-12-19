import * as Notifications from 'expo-notifications';
import type { Entry } from '../src/services/model';
import {
  clearReminders,
  getWrappedReminder,
  setWrappedReminder,
  wrappedReminderKey,
} from '../src/services/reminders';
import {
  WRAPPED_CARDS,
  WRAPPED_NOTIFICATION_BODY,
  WRAPPED_NOTIFICATION_TITLE,
  defaultWrappedPeriod,
  formatMonthLabel,
  formatShortDate,
  formatWrappedShareText,
  isFirstOfMonth,
  shiftPeriod,
  summarizeWrapped,
} from '../src/services/wrapped';

const categories: Record<string, string> = {
  cat_food: 'Food & Dining',
  cat_old_food: 'Old Food',
  cat_shop: 'Shopping',
  cat_travel: 'Travel',
  cat_alpha: 'Alpha',
  cat_beta: 'Beta',
  cat_salary: 'Salary',
  cat_cashback: 'Refund & Cashback',
};

const redirects: Record<string, string> = {
  cat_old_food: 'cat_food',
};

const accounts: Record<string, string> = {
  acc_upi: 'UPI Lite',
  acc_bank: 'Savings',
};

const resolve = (id: string) => redirects[id] ?? id;
const category = (id: string | null) => (id ? (categories[resolve(id)] ?? 'Other') : 'Transfer');
const account = (id: string | null) => (id ? (accounts[id] ?? 'Archived') : 'Archived');

function makeTx(
  id: string,
  overrides: Partial<Entry> & Pick<Entry, 'type' | 'amountPaise' | 'occurredAt' | 'monthKey'>,
): { id: string; data: Entry } {
  return {
    id,
    data: {
      accountId: 'acc_upi',
      toAccountId: null,
      categoryId: overrides.type === 'transfer' ? null : 'cat_food',
      note: '',
      recurringId: null,
      deletedAt: null,
      ...overrides,
    },
  };
}

function isoAt(date: string, hour = 12) {
  return new Date(`${date}T${String(hour).padStart(2, '0')}:00:00`).toISOString();
}

describe('wrapped date helpers', () => {
  it('exposes the 4 ordered recap cards', () => {
    expect(WRAPPED_CARDS.map((c) => c.id)).toEqual([
      'top-category',
      'no-spend-streak',
      'saved-vs-last-month',
      'biggest-expense',
    ]);
  });

  it('detects the 1st of month and shifts periods cleanly across years', () => {
    expect(isFirstOfMonth('2026-12-01')).toBe(true);
    expect(isFirstOfMonth('2026-12-02')).toBe(false);
    expect(shiftPeriod('2026-01', -1)).toBe('2025-12');
    expect(shiftPeriod('2026-12', 1)).toBe('2027-01');
    expect(formatMonthLabel('2026-11')).toBe('Nov 2026');
    expect(formatShortDate('2026-11-09')).toBe('Nov 9');
  });

  it('defaults to the most recently completed month when viewing current month', () => {
    expect(defaultWrappedPeriod('2026-12', '2026-12-01')).toBe('2026-11');
    expect(defaultWrappedPeriod('2026-12', '2026-12-19')).toBe('2026-11');
    expect(defaultWrappedPeriod('2026-09', '2026-12-19')).toBe('2026-09');
  });
});

describe('summarizeWrapped', () => {
  it('computes all 4 cards with cashback deductions, redirects, and savings delta', () => {
    const records = [
      makeTx('sal_nov', {
        type: 'income',
        amountPaise: 5000000,
        categoryId: 'cat_salary',
        accountId: 'acc_bank',
        occurredAt: isoAt('2026-11-01'),
        monthKey: '2026-11',
      }),
      makeTx('food_1', {
        type: 'expense',
        amountPaise: 100000,
        categoryId: 'cat_old_food',
        note: 'Team lunch',
        occurredAt: isoAt('2026-11-02'),
        monthKey: '2026-11',
      }),
      makeTx('cb_food_1', {
        type: 'income',
        amountPaise: 20000,
        categoryId: 'cat_cashback',
        linkedExpenseId: 'food_1',
        occurredAt: isoAt('2026-11-03'),
        monthKey: '2026-11',
      }),
      makeTx('shop_1', {
        type: 'expense',
        amountPaise: 150000,
        categoryId: 'cat_shop',
        note: 'Running shoes',
        occurredAt: isoAt('2026-11-10'),
        monthKey: '2026-11',
      }),
      makeTx('cb_shop_1', {
        type: 'income',
        amountPaise: 100000,
        categoryId: 'cat_cashback',
        linkedExpenseId: 'shop_1',
        occurredAt: isoAt('2026-11-11'),
        monthKey: '2026-11',
      }),
      makeTx('travel_1', {
        type: 'expense',
        amountPaise: 40000,
        categoryId: 'cat_travel',
        note: 'Airport cab',
        occurredAt: isoAt('2026-11-18'),
        monthKey: '2026-11',
      }),
      makeTx('deleted_big', {
        type: 'expense',
        amountPaise: 999900,
        categoryId: 'cat_travel',
        occurredAt: isoAt('2026-11-19'),
        monthKey: '2026-11',
        deletedAt: 123456,
      }),
      makeTx('xfer_1', {
        type: 'transfer',
        amountPaise: 800000,
        accountId: 'acc_bank',
        toAccountId: 'acc_upi',
        occurredAt: isoAt('2026-11-05'),
        monthKey: '2026-11',
      }),
    ];

    const previousRecords = [
      makeTx('sal_oct', {
        type: 'income',
        amountPaise: 5000000,
        categoryId: 'cat_salary',
        accountId: 'acc_bank',
        occurredAt: isoAt('2026-10-01'),
        monthKey: '2026-10',
      }),
      makeTx('food_oct', {
        type: 'expense',
        amountPaise: 500000,
        categoryId: 'cat_food',
        occurredAt: isoAt('2026-10-12'),
        monthKey: '2026-10',
      }),
    ];

    const result = summarizeWrapped({
      period: '2026-11',
      today: '2026-12-01',
      records,
      previousRecords,
      account,
      resolve,
      category,
    });

    expect(result.isFirstDayBanner).toBe(true);
    expect(result.isCurrentMonth).toBe(false);
    expect(result.hasActivity).toBe(true);
    // Net expense: Food 800 + Shopping 500 + Travel 400 = 1700 INR (170000 paise)
    expect(result.totalNetExpensePaise).toBe(170000);
    expect(result.totalNetIncomePaise).toBe(5000000);

    // Card 1: Top Category (old food redirected to Food & Dining)
    expect(result.topCategory).toEqual({
      categoryId: 'cat_food',
      name: 'Food & Dining',
      amountPaise: 80000,
      sharePct: 47,
      txCount: 1,
      runnerUpName: 'Shopping',
      runnerUpPaise: 50000,
    });

    // Card 2: Longest No-Spend Streak (Nov 19..30 = 12 days)
    expect(result.noSpendStreak.bestDays).toBe(12);
    expect(result.noSpendStreak.startDate).toBe('2026-11-19');
    expect(result.noSpendStreak.endDate).toBe('2026-11-30');
    expect(result.noSpendStreak.rangeLabel).toBe('Nov 19 – Nov 30');

    // Card 3: Saved vs Last Month (Nov 48,300 vs Oct 45,000 => +3,300)
    expect(result.savedVsLastMonth).toEqual({
      prevPeriod: '2026-10',
      prevMonthAvailable: true,
      prevHasData: true,
      mode: 'savings',
      currentValuePaise: 4830000,
      prevValuePaise: 4500000,
      deltaPaise: 330000,
      deltaPct: 7,
      direction: 'up',
    });

    // Card 4: Biggest Single Expense (Food 800 net after 200 cashback beats Shopping 500 net)
    expect(result.biggestExpense).toEqual({
      id: 'food_1',
      amountPaise: 80000,
      grossPaise: 100000,
      cashbackPaise: 20000,
      categoryName: 'Food & Dining',
      accountName: 'UPI Lite',
      note: 'Team lunch',
      date: '2026-11-02',
      dateLabel: 'Nov 2',
      shareOfMonthPct: 47,
    });
  });

  it('handles spend-delta mode when tracking expenses without income', () => {
    const records = [
      makeTx('exp_1', {
        type: 'expense',
        amountPaise: 60000,
        categoryId: 'cat_food',
        occurredAt: isoAt('2026-11-04'),
        monthKey: '2026-11',
      }),
    ];
    const previousRecords = [
      makeTx('exp_prev', {
        type: 'expense',
        amountPaise: 100000,
        categoryId: 'cat_food',
        occurredAt: isoAt('2026-10-04'),
        monthKey: '2026-10',
      }),
    ];

    const result = summarizeWrapped({
      period: '2026-11',
      today: '2026-12-01',
      records,
      previousRecords,
      account,
      resolve,
      category,
    });

    expect(result.savedVsLastMonth.mode).toBe('spend-delta');
    expect(result.savedVsLastMonth.deltaPaise).toBe(40000);
    expect(result.savedVsLastMonth.deltaPct).toBe(40);
    expect(result.savedVsLastMonth.direction).toBe('up');
  });

  it('tie-breaks categories alphabetically and biggest expense by latest timestamp', () => {
    const records = [
      makeTx('tx_beta', {
        type: 'expense',
        amountPaise: 50000,
        categoryId: 'cat_beta',
        occurredAt: isoAt('2026-11-02', 9),
        monthKey: '2026-11',
      }),
      makeTx('tx_alpha', {
        type: 'expense',
        amountPaise: 50000,
        categoryId: 'cat_alpha',
        occurredAt: isoAt('2026-11-05', 18),
        monthKey: '2026-11',
      }),
    ];

    const result = summarizeWrapped({
      period: '2026-11',
      today: '2026-11-05',
      records,
      previousRecords: null,
      account,
      resolve,
      category,
    });

    expect(result.topCategory?.name).toBe('Alpha');
    expect(result.topCategory?.runnerUpName).toBe('Beta');
    expect(result.biggestExpense?.id).toBe('tx_alpha');
    expect(result.savedVsLastMonth.prevMonthAvailable).toBe(false);
    expect(result.savedVsLastMonth.direction).toBe('no-baseline');
    expect(result.noSpendStreak.bestDays).toBe(2);
    expect(result.noSpendStreak.rangeLabel).toBe('Nov 3 – Nov 4');
  });

  it('returns empty state cleanly and treats cashback-zeroed days as no-spend', () => {
    const empty = summarizeWrapped({
      period: '2026-11',
      today: '2026-12-01',
      records: [],
      previousRecords: [],
      account,
      resolve,
      category,
    });

    expect(empty.hasActivity).toBe(false);
    expect(empty.topCategory).toBeNull();
    expect(empty.biggestExpense).toBeNull();
    expect(empty.noSpendStreak.bestDays).toBe(30);
    expect(empty.savedVsLastMonth.direction).toBe('no-baseline');

    const zeroed = summarizeWrapped({
      period: '2026-11',
      today: '2026-11-03',
      records: [
        makeTx('e1', {
          type: 'expense',
          amountPaise: 10000,
          categoryId: 'cat_food',
          occurredAt: isoAt('2026-11-02'),
          monthKey: '2026-11',
        }),
        makeTx('c1', {
          type: 'income',
          amountPaise: 10000,
          categoryId: 'cat_cashback',
          linkedExpenseId: 'e1',
          occurredAt: isoAt('2026-11-02'),
          monthKey: '2026-11',
        }),
      ],
      previousRecords: null,
      account,
      resolve,
      category,
    });

    expect(zeroed.noSpendStreak.bestDays).toBe(3);
    expect(zeroed.noSpendStreak.rangeLabel).toBe('Nov 1 – Nov 3');
  });

  it('formats a clean shareable monthly recap text', () => {
    const result = summarizeWrapped({
      period: '2026-11',
      today: '2026-12-01',
      records: [
        makeTx('food_1', {
          type: 'expense',
          amountPaise: 100000,
          categoryId: 'cat_food',
          occurredAt: isoAt('2026-11-02'),
          monthKey: '2026-11',
        }),
      ],
      previousRecords: [
        makeTx('food_oct', {
          type: 'expense',
          amountPaise: 150000,
          categoryId: 'cat_food',
          occurredAt: isoAt('2026-10-02'),
          monthKey: '2026-10',
        }),
      ],
      account,
      resolve,
      category,
    });

    const text = formatWrappedShareText(result);
    expect(text).toContain('MyMoneyZ · Nov 2026 Wrapped');
    expect(text).toContain('Top category: Food & Dining');
    expect(text).toContain('Best no-spend streak:');
    expect(text).toContain('Vs Oct 2026: +₹500');
    expect(text).toContain('Biggest expense: Food & Dining');
  });
});

describe('wrapped monthly reminder', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('schedules on the 1st of every month at 9:00 AM and clears cleanly', async () => {
    await expect(setWrappedReminder('alice', true, true)).resolves.toBe(true);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: wrappedReminderKey('alice'),
      content: {
        title: WRAPPED_NOTIFICATION_TITLE,
        body: WRAPPED_NOTIFICATION_BODY,
        data: { screen: 'money-wrapped', uid: 'alice' },
      },
      trigger: {
        type: 'monthly',
        channelId: 'vaulta-wrapped',
        day: 1,
        hour: 9,
        minute: 0,
      },
    });

    jest.spyOn(Notifications, 'getAllScheduledNotificationsAsync').mockResolvedValueOnce([
      { identifier: wrappedReminderKey('alice') } as Notifications.NotificationRequest,
    ]);
    await expect(getWrappedReminder('alice')).resolves.toBe(true);

    jest.spyOn(Notifications, 'getAllScheduledNotificationsAsync').mockResolvedValue([
      { identifier: wrappedReminderKey('alice') } as Notifications.NotificationRequest,
    ]);
    await clearReminders('alice');
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      wrappedReminderKey('alice'),
    );
  });

  it('cancels the reminder when disabled', async () => {
    await expect(setWrappedReminder('alice', false)).resolves.toBe(false);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      wrappedReminderKey('alice'),
    );
  });
});
