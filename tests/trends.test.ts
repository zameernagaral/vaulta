import type { Data, Entry } from '../src/services/model';
import { buildMultiMonthTrends } from '../src/services/trends';

const tx = (over: Partial<Entry>): Entry => ({
  type: 'expense',
  amountPaise: 100000,
  monthKey: '2026-12',
  note: '',
  occurredAt: '2026-12-10T10:00:00.000Z',
  accountId: 'a1',
  categoryId: 'c_food',
  toAccountId: null,
  recurringId: null,
  deletedAt: null,
  ...over,
});

const acc: Data<'accounts'> = {
  name: 'Bank',
  type: 'bank',
  openingBalance: 1000000,
  balance: 1000000,
  accentTheme: 'gold',
  sortOrder: 0,
  isArchived: false,
};

test('buildMultiMonthTrends calculates 3M income/expense, net worth curve, and category drift', () => {
  const res = buildMultiMonthTrends(
    [
      { id: '1', data: tx({ monthKey: '2026-10', amountPaise: 100000 }) },
      { id: '2', data: tx({ monthKey: '2026-11', amountPaise: 100000 }) },
      { id: '3', data: tx({ monthKey: '2026-12', amountPaise: 160000 }) },
      { id: '4', data: tx({ monthKey: '2026-12', type: 'income', amountPaise: 300000, categoryId: 'c_sal' }) },
    ],
    [{ id: 'a1', data: acc }],
    '2026-12',
    3,
    (id) => (id === 'c_food' ? 'Food' : 'Salary'),
  );

  expect(res.points).toHaveLength(3);
  expect(res.points[2].incomePaise).toBe(300000);
  expect(res.points[2].expensePaise).toBe(160000);
  expect(res.currentNetWorthPaise).toBe(1000000);
  expect(res.drifts).toHaveLength(1);
  expect(res.drifts[0].name).toBe('Food');
  expect(res.drifts[0].deltaPct).toBe(60);
});
