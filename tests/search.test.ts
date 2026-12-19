import type { Entry } from '../src/services/model';
import { filterTransactions } from '../src/services/search';

const mk = (over: Partial<Entry>): Entry => ({
  type: 'expense',
  amountPaise: 50000,
  monthKey: '2026-12',
  note: '',
  occurredAt: '2026-12-10T10:00:00.000Z',
  accountId: 'acc_upi',
  categoryId: 'cat_food',
  toAccountId: null,
  recurringId: null,
  deletedAt: null,
  ...over,
});

const catName = (id: string | null) => (id === 'cat_food' ? 'Food' : 'Travel');
const accName = (id: string | null) => (id === 'acc_upi' ? 'UPI Lite' : 'Cash');

test('filterTransactions supports cross-month queries, amount range, and saved presets', () => {
  const rows = [
    { id: 'nov', data: mk({ monthKey: '2026-11', occurredAt: '2026-11-20T10:00:00.000Z', amountPaise: 250000, note: 'Hotel #goa', accountId: 'acc_cash' }) },
    { id: 'dec', data: mk({ amountPaise: 20000, note: 'Tea via GPay' }) },
    { id: 'cb', data: mk({ type: 'income', amountPaise: 5000, note: 'Reward', linkedExpenseId: 'dec' }) },
  ];

  expect(filterTransactions(rows, { preset: 'big' }, catName, accName).map((r) => r.id)).toEqual(['nov']);
  expect(filterTransactions(rows, { preset: 'upi' }, catName, accName).map((r) => r.id)).toEqual(['dec', 'cb']);
  expect(filterTransactions(rows, { preset: 'cashback' }, catName, accName).map((r) => r.id)).toEqual(['cb']);
  expect(filterTransactions(rows, { preset: 'tagged' }, catName, accName).map((r) => r.id)).toEqual(['nov']);
  expect(filterTransactions(rows, { query: '#goa' }, catName, accName).map((r) => r.id)).toEqual(['nov']);
  expect(filterTransactions(rows, { minPaise: 100000, maxPaise: 300000 }, catName, accName).map((r) => r.id)).toEqual(['nov']);
});
