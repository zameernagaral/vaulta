import type { Data } from '../src/services/model';
import { getDueSoonBills, monthlyFixedObligationsPaise } from '../src/services/subscriptions';

const bill = (over: Partial<Data<'recurring'>>): Data<'recurring'> => ({
  title: 'Netflix',
  type: 'expense',
  amountPaise: 64900,
  accountId: 'a1',
  categoryId: 'c1',
  dayOfMonth: 20,
  lastPaidMonth: null,
  isActive: true,
  ...over,
});

test('monthlyFixedObligationsPaise normalizes monthly, quarterly, and annual subscriptions', () => {
  const total = monthlyFixedObligationsPaise([
    { id: '1', data: bill({ amountPaise: 100000, frequency: 'monthly' }) },
    { id: '2', data: bill({ amountPaise: 300000, frequency: 'quarterly' }) },
    { id: '3', data: bill({ amountPaise: 1200000, frequency: 'annual' }) },
    { id: '4', data: bill({ amountPaise: 50000, isActive: false }) },
  ]);
  expect(total).toBe(300000);
});

test('getDueSoonBills returns unpaid bills due within 48h and excludes paid ones', () => {
  const due = getDueSoonBills(
    [
      { id: 'b1', data: bill({ title: 'Rent', dayOfMonth: 20 }) },
      { id: 'b2', data: bill({ title: 'Internet', dayOfMonth: 18 }) },
      { id: 'b3', data: bill({ title: 'Later', dayOfMonth: 28 }) },
      { id: 'b4', data: bill({ title: 'AlreadyPaid', dayOfMonth: 19, lastPaidMonth: '2026-12' }) },
    ],
    [],
    '2026-12',
    '2026-12-19',
  );
  expect(due.map((b) => b.title)).toEqual(['Internet', 'Rent']);
  expect(due[0].daysUntilDue).toBe(-1);
  expect(due[1].daysUntilDue).toBe(1);
});
