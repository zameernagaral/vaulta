import { csvText, filterRange, fullReportCsv, rupees } from '../src/services/export';
import { computeExpectedAccountBalance } from '../src/services/accounts';
import type { Entry } from '../src/services/model';

jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));

const base: Entry = {
  type: 'expense',
  amountPaise: 1200,
  monthKey: '2026-12',
  note: '=1,"tea"',
  occurredAt: '2026-12-18T12:00:00.000Z',
  accountId: 'a',
  categoryId: 'c',
  toAccountId: null,
  recurringId: null,
  deletedAt: null,
};

test('CSV is readable: names, rupees, header, no deleted rows, escaped and formula-safe', () => {
  const result = csvText(
    [
      { id: 'live', data: base },
      { id: 'deleted', data: { ...base, deletedAt: 1 } },
    ],
    { accounts: { a: 'UPI' }, categories: { c: 'Food' } },
  );
  const lines = result.replace('\ufeff', '').split('\r\n');
  expect(result.startsWith('\ufeff')).toBe(true);
  expect(lines).toHaveLength(2);
  expect(lines[0]).toContain('"Amount (INR)"');
  expect(lines[1]).toContain('"Expense","-12.00","UPI"');
  expect(lines[1]).toContain('"Food"');
  expect(lines[1]).toContain(`"'=1,""tea"""`);
  expect(result).not.toContain('deleted');
});

test('rupees formats paise exactly', () => {
  expect(rupees(5)).toBe('0.05');
  expect(rupees(-123456)).toBe('-1234.56');
});

test('filterRange keeps this month and 3 months', () => {
  const now = new Date(2026, 11, 19);
  const row = (iso: string) => ({ id: iso, data: { ...base, occurredAt: iso } });
  const rows = [row('2026-12-02T10:00:00'), row('2026-10-05T10:00:00'), row('2026-09-30T10:00:00')];
  expect(filterRange(rows, 'month', now)).toHaveLength(1);
  expect(filterRange(rows, 'quarter', now)).toHaveLength(2);
  expect(filterRange(rows, 'all', now)).toHaveLength(3);
});

test('fullReportCsv includes Executive Summary, Accounts, Category Analysis, Budgets, Goals, Bills, IOUs & Transactions', () => {
  const report = fullReportCsv(
    {
      accounts: [
        {
          id: 'a',
          data: {
            name: 'UPI Lite',
            type: 'wallet',
            openingBalance: 100000,
            balance: 98800,
            accentTheme: 'gold',
            sortOrder: 0,
            isArchived: false,
          },
        },
      ],
      categories: [
        {
          id: 'c',
          data: {
            name: 'Food',
            kind: 'expense',
            icon: 'u',
            color: '#fff',
            usageCount: 1,
            isSystem: true,
          },
        },
      ],
      transactions: [{ id: 't1', data: base }],
      budgets: [{ id: '2026-12_c', data: { monthKey: '2026-12', categoryId: 'c', limitPaise: 50000 } }],
      goals: [
        {
          id: 'g1',
          data: {
            title: 'Emergency Fund',
            targetPaise: 500000,
            savedPaise: 100000,
            targetDate: null,
            color: '#fff',
            icon: 'shield',
          },
        },
      ],
      recurring: [
        {
          id: 'r1',
          data: {
            title: 'Internet',
            type: 'expense',
            amountPaise: 99900,
            accountId: 'a',
            categoryId: 'c',
            dayOfMonth: 5,
            lastPaidMonth: null,
            isActive: true,
          },
        },
      ],
      ious: [],
    },
    { accounts: { a: 'UPI Lite' }, categories: { c: 'Food' } },
  );

  expect(report).toContain('=== VAULTA COMPLETE REPORT ===');
  expect(report).toContain('=== ACCOUNTS & BALANCES ===');
  expect(report).toContain('=== CATEGORY ANALYSIS ===');
  expect(report).toContain('=== MONTHLY BUDGETS ===');
  expect(report).toContain('=== SAVINGS GOALS ===');
  expect(report).toContain('=== RECURRING BILLS ===');
  expect(report).toContain('=== TRANSACTIONS ===');
  expect(report).toContain('"UPI Lite"');
  expect(report).toContain('"Emergency Fund"');
});

test('computeExpectedAccountBalance detects balance drift when transactions are empty', () => {
  expect(computeExpectedAccountBalance('a', 0, [], [])).toBe(0);
  expect(computeExpectedAccountBalance('a', 100000, [{ id: 't1', data: base }], [])).toBe(98800);
});
