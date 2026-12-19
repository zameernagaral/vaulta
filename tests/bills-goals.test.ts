import {
  BILL_QUICK_TEMPLATES,
  createStarterBill,
  describeNextDueDate,
  formatOrdinalDay,
  inferBillEmblem,
  matchCategoryForBill,
  summarizeBills,
} from '../src/services/billsGoals';
import { reminderKey } from '../src/services/reminders';

describe('billsGoals service', () => {
  test('formatOrdinalDay handles 1st, 2nd, 3rd, teens, and 21st-31st', () => {
    expect(formatOrdinalDay(1)).toBe('1st');
    expect(formatOrdinalDay(2)).toBe('2nd');
    expect(formatOrdinalDay(3)).toBe('3rd');
    expect(formatOrdinalDay(4)).toBe('4th');
    expect(formatOrdinalDay(11)).toBe('11th');
    expect(formatOrdinalDay(12)).toBe('12th');
    expect(formatOrdinalDay(13)).toBe('13th');
    expect(formatOrdinalDay(21)).toBe('21st');
    expect(formatOrdinalDay(22)).toBe('22nd');
    expect(formatOrdinalDay(23)).toBe('23rd');
    expect(formatOrdinalDay(31)).toBe('31st');
  });

  test('summarizeBills classifies urgency, sorts overdue first, and computes totals', () => {
    const recurring = [
      {
        id: 'bill_paid',
        data: {
          title: 'Netflix',
          type: 'expense' as const,
          amountPaise: 64_900,
          accountId: 'acc_1',
          categoryId: 'cat_1',
          dayOfMonth: 2,
          lastPaidMonth: '2026-12',
          isActive: true,
        },
      },
      {
        id: 'bill_upcoming',
        data: {
          title: 'Gym',
          type: 'expense' as const,
          amountPaise: 150_000,
          accountId: 'acc_1',
          categoryId: 'cat_1',
          dayOfMonth: 25,
          lastPaidMonth: null,
          isActive: true,
        },
      },
      {
        id: 'bill_overdue',
        data: {
          title: 'Rent',
          type: 'expense' as const,
          amountPaise: 1_500_000,
          accountId: 'acc_1',
          categoryId: 'cat_1',
          dayOfMonth: 5,
          lastPaidMonth: null,
          isActive: true,
        },
      },
      {
        id: 'bill_today',
        data: {
          title: 'Wi-Fi',
          type: 'expense' as const,
          amountPaise: 99_900,
          accountId: 'acc_1',
          categoryId: 'cat_1',
          dayOfMonth: 10,
          lastPaidMonth: null,
          isActive: true,
        },
      },
      {
        id: 'bill_soon',
        data: {
          title: 'Phone',
          type: 'expense' as const,
          amountPaise: 39_900,
          accountId: 'acc_1',
          categoryId: 'cat_1',
          dayOfMonth: 12,
          lastPaidMonth: null,
          isActive: true,
        },
      },
      {
        id: 'bill_inactive',
        data: {
          title: 'Old Sub',
          type: 'expense' as const,
          amountPaise: 10_000,
          accountId: 'acc_1',
          categoryId: 'cat_1',
          dayOfMonth: 1,
          lastPaidMonth: null,
          isActive: false,
        },
      },
    ];

    const summary = summarizeBills({
      recurring,
      records: [],
      period: '2026-12',
      uid: 'u1',
      scheduledKeys: [reminderKey('u1', 'bill_today')],
      accountName: () => 'HDFC Bank',
      today: '2026-12-10',
    });

    expect(summary.items.map((i) => i.id)).toEqual([
      'bill_overdue',
      'bill_today',
      'bill_soon',
      'bill_upcoming',
      'bill_paid',
    ]);
    expect(summary.items[0].dueLabel).toBe('Overdue by 5d');
    expect(summary.items[1].dueLabel).toBe('Due today');
    expect(summary.items[1].hasReminder).toBe(true);
    expect(summary.items[2].dueLabel).toBe('Due in 2d');
    expect(summary.items[3].dueLabel).toBe('Due on 25th');
    expect(summary.items[4].dueLabel).toBe('Paid this month');

    expect(summary.paidCount).toBe(1);
    expect(summary.unpaidCount).toBe(4);
    expect(summary.overdueCount).toBe(1);
    expect(summary.dueSoonCount).toBe(2);
    expect(summary.completionPercent).toBe(20);
    expect(summary.headlineStatus).toBe('1 bill overdue');
  });

  test('createStarterBill produces valid recurring documents', () => {
    const rent = createStarterBill('rent', 'account_1', 'category_1');
    const wifi = createStarterBill('wifi', 'account_1', 'category_1');
    const recharge = createStarterBill('recharge', 'account_1', 'category_1');

    expect(rent.title).toBe('House Rent');
    expect(wifi.title).toBe('Wi-Fi Broadband');
    expect(recharge.title).toBe('Mobile Recharge');
    expect(rent.isActive).toBe(true);
  });

  test('inferBillEmblem maps common bill titles to 3D emblems', () => {
    expect(inferBillEmblem('House Rent')).toBe('home');
    expect(inferBillEmblem('Airtel Fiber Wi-Fi')).toBe('wifi');
    expect(inferBillEmblem('BESCOM Electricity')).toBe('bolt');
    expect(inferBillEmblem('Jio Postpaid')).toBe('phone');
    expect(inferBillEmblem('Netflix 4K')).toBe('play');
    expect(inferBillEmblem('Cult Fitness Gym')).toBe('dumbbell');
    expect(inferBillEmblem('Car Loan EMI')).toBe('card');
    expect(inferBillEmblem('Newspaper')).toBe('receipt');
  });

  test('matchCategoryForBill matches hints and falls back to first expense category', () => {
    const categories = [
      { id: 'c_sal', data: { name: 'Salary', kind: 'income' } },
      { id: 'c_food', data: { name: 'Food', kind: 'expense' } },
      { id: 'c_bills', data: { name: 'Bills', kind: 'expense' } },
    ];
    expect(matchCategoryForBill(['wifi', 'bill'], categories)).toBe('c_bills');
    expect(matchCategoryForBill(['unknown'], categories)).toBe('c_food');
    expect(matchCategoryForBill(['bill'], [])).toBe('');
    expect(BILL_QUICK_TEMPLATES.length).toBeGreaterThanOrEqual(5);
  });

  test('describeNextDueDate computes same-month, next-month, and short-month notes', () => {
    const todayHit = describeNextDueDate(19, '2026-12-19');
    expect(todayHit.daysAway).toBe(0);
    expect(todayHit.shortLabel).toBe('Due today');

    const tomorrowHit = describeNextDueDate(20, '2026-12-19');
    expect(tomorrowHit.daysAway).toBe(1);
    expect(tomorrowHit.shortLabel).toBe('Due tomorrow');

    const nextMonth = describeNextDueDate(5, '2026-12-19');
    expect(nextMonth.daysAway).toBe(17);
    expect(nextMonth.ordinal).toBe('5th');
    expect(nextMonth.shortMonthNote).toBe(false);

    const endMonth = describeNextDueDate(31, '2026-02-10');
    expect(endMonth.shortMonthNote).toBe(true);
    expect(endMonth.daysAway).toBe(18);
  });
});
