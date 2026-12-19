import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Firestore } from 'firebase/firestore';
import { Cache } from '../src/services/cache';
import {
  bestExpenseMatchForCashback,
  createLinkedCashback,
  isCashbackAccount,
  isCashbackCandidate,
  linkCashbackToExpense,
  suggestExpensesForCashback,
  summarizeCashback,
} from '../src/services/cashback';
import { csvText } from '../src/services/export';
import { Ledger } from '../src/services/ledger';
import { localDate, models, seeds, type Entry } from '../src/services/model';
import { parseExpense } from '../src/services/spending';
import { view } from '../src/services/summary';

jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));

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

let db: SQLiteDatabase;
let cache: Cache;
let ledger: Ledger;
let seq = 0;
const period = localDate().slice(0, 7);
const rows = seeds(1).map((r) => ({ ...r, date: '', previous: null, revision: 'seed' }));

function makeLedger(c: Cache) {
  const instance = new Ledger({} as Firestore, c, () => {});
  (instance as unknown as { newId: () => string }).newId = () => 'id_' + ++seq;
  return instance;
}

beforeEach(() => {
  seq = 0;
  db = database();
  cache = new Cache(db, 'alice', period);
  cache.refresh(rows);
  ledger = makeLedger(cache);
});

afterEach(() => db.closeSync());

test('Zod schema accepts linkedExpenseId on income, rejects on expense/transfer, and stays backwards-compatible', () => {
  const baseExpense = {
    type: 'expense' as const,
    amountPaise: 50000,
    accountId: 'account_3',
    toAccountId: null,
    categoryId: 'category_5',
    note: 'Headphones',
    occurredAt: new Date().toISOString(),
    monthKey: period,
    recurringId: null,
    deletedAt: null,
  };
  expect(models.transactions.parse(baseExpense).linkedExpenseId).toBeUndefined();
  expect(() =>
    models.transactions.parse({ ...baseExpense, linkedExpenseId: 'exp_1' }),
  ).toThrow();

  expect(() =>
    models.transactions.parse({
      type: 'transfer',
      amountPaise: 10000,
      accountId: 'account_1',
      toAccountId: 'account_3',
      categoryId: null,
      note: 'Topup',
      occurredAt: new Date().toISOString(),
      monthKey: period,
      recurringId: null,
      linkedExpenseId: 'exp_1',
      deletedAt: null,
    }),
  ).toThrow();

  const linkedIncome = models.transactions.parse({
    type: 'income',
    amountPaise: 5000,
    accountId: 'account_3',
    toAccountId: null,
    categoryId: 'category_14',
    note: 'Amazon Pay cashback',
    occurredAt: new Date().toISOString(),
    monthKey: period,
    recurringId: null,
    linkedExpenseId: 'exp_1',
    deletedAt: null,
  });
  expect(linkedIncome.linkedExpenseId).toBe('exp_1');
});

test('linking Amazon Pay cashback reduces net expense, net income, and category spent while preserving net worth and balances', () => {
  const amazonPay = cache.list('accounts').find((a) => a.data.name === 'Amazon Pay')!;
  const savings = cache.list('accounts').find((a) => a.data.name === 'Savings')!;
  const shopping = cache.list('categories').find((c) => c.data.name === 'Shopping')!;
  const cashbackCat = cache.list('categories').find((c) => c.data.name === 'Refund & Cashback')!;
  const salaryCat = cache.list('categories').find((c) => c.data.name === 'Salary')!;

  const expense = parseExpense('1000 shopping amazon pay', cache);
  cache.save('transactions', 'exp_1', expense, 'r1');

  cache.save(
    'transactions',
    'inc_salary',
    {
      type: 'income',
      amountPaise: 500000,
      accountId: savings.id,
      toAccountId: null,
      categoryId: salaryCat.id,
      note: 'Salary',
      occurredAt: new Date().toISOString(),
      monthKey: period,
      recurringId: null,
      deletedAt: null,
    },
    'r2',
  );

  cache.save(
    'transactions',
    'cb_1',
    {
      type: 'income',
      amountPaise: 15000,
      accountId: amazonPay.id,
      toAccountId: null,
      categoryId: cashbackCat.id,
      note: '5% Amazon Pay cashback',
      occurredAt: new Date().toISOString(),
      monthKey: period,
      recurringId: null,
      linkedExpenseId: 'exp_1',
      deletedAt: null,
    },
    'r3',
  );

  const summary = view(cache);
  expect(summary.cashback.grossExpensePaise).toBe(100000);
  expect(summary.cashback.netExpensePaise).toBe(85000);
  expect(summary.cashback.grossIncomePaise).toBe(515000);
  expect(summary.cashback.netIncomePaise).toBe(500000);
  expect(summary.expense).toBe(85000);
  expect(summary.income).toBe(500000);
  expect(summary.income - summary.expense).toBe(515000 - 100000);
  expect(summary.spent.get(shopping.id)).toBe(85000);
  expect(summary.cashback.byExpense.get('exp_1')).toMatchObject({
    appliedPaise: 15000,
    netPaise: 85000,
  });

  // Physical wallet balances reflect real money movement (-1000 + 150 = -850)
  const updatedAmazonPay = cache.list('accounts').find((a) => a.id === amazonPay.id)!;
  expect(updatedAmazonPay.data.balance).toBe(-85000);
  const updatedSavings = cache.list('accounts').find((a) => a.id === savings.id)!;
  expect(updatedSavings.data.balance).toBe(500000);
});

test('multiple cashbacks stack and excess cashback clamps net expense at zero leaving excess as net income', () => {
  const payzapp = cache.list('accounts').find((a) => a.data.name === 'Payzapp Wallet')!;
  const bills = cache.list('categories').find((c) => c.data.name === 'Bills & Recharge')!;
  const cashbackCat = cache.list('categories').find((c) => c.data.name === 'Refund & Cashback')!;

  cache.save(
    'transactions',
    'exp_bill',
    {
      type: 'expense',
      amountPaise: 50000,
      accountId: payzapp.id,
      toAccountId: null,
      categoryId: bills.id,
      note: 'Broadband',
      occurredAt: '2026-12-01T10:00:00.000Z',
      monthKey: period,
      recurringId: null,
      deletedAt: null,
    },
    'r1',
  );
  cache.save(
    'transactions',
    'cb_a',
    {
      type: 'income',
      amountPaise: 30000,
      accountId: payzapp.id,
      toAccountId: null,
      categoryId: cashbackCat.id,
      note: 'Payzapp CashPoints',
      occurredAt: '2026-12-02T10:00:00.000Z',
      monthKey: period,
      recurringId: null,
      linkedExpenseId: 'exp_bill',
      deletedAt: null,
    },
    'r2',
  );
  cache.save(
    'transactions',
    'cb_b',
    {
      type: 'income',
      amountPaise: 35000,
      accountId: payzapp.id,
      toAccountId: null,
      categoryId: cashbackCat.id,
      note: 'Bonus voucher',
      occurredAt: '2026-12-03T10:00:00.000Z',
      monthKey: period,
      recurringId: null,
      linkedExpenseId: 'exp_bill',
      deletedAt: null,
    },
    'r3',
  );

  const summary = view(cache);
  expect(summary.expense).toBe(0);
  expect(summary.spent.get(bills.id)).toBe(0);
  expect(summary.income).toBe(15000);
  expect(summary.cashback.byExpense.get('exp_bill')).toMatchObject({
    cashbackPaise: 65000,
    appliedPaise: 50000,
    netPaise: 0,
    cashbackIds: ['cb_a', 'cb_b'],
  });
  expect(summary.cashback.byCashback.get('cb_a')).toEqual({
    expenseId: 'exp_bill',
    appliedPaise: 30000,
    excessPaise: 0,
  });
  expect(summary.cashback.byCashback.get('cb_b')).toEqual({
    expenseId: 'exp_bill',
    appliedPaise: 20000,
    excessPaise: 15000,
  });
});

test('soft-deleting a linked expense reverts the cashback to unlinked income gracefully', () => {
  const amazonPay = cache.list('accounts').find((a) => a.data.name === 'Amazon Pay')!;
  const cashbackCat = cache.list('categories').find((c) => c.data.name === 'Refund & Cashback')!;
  const expense = parseExpense('500 groceries amazon pay', cache);
  cache.save('transactions', 'exp_groc', expense, 'r1');
  cache.save(
    'transactions',
    'cb_groc',
    {
      type: 'income',
      amountPaise: 5000,
      accountId: amazonPay.id,
      toAccountId: null,
      categoryId: cashbackCat.id,
      note: 'Grocery cashback',
      occurredAt: new Date().toISOString(),
      monthKey: period,
      recurringId: null,
      linkedExpenseId: 'exp_groc',
      deletedAt: null,
    },
    'r2',
  );

  expect(view(cache).expense).toBe(45000);
  cache.save('transactions', 'exp_groc', { ...expense, deletedAt: 12345 }, 'r3');

  const after = view(cache);
  expect(after.expense).toBe(0);
  expect(after.income).toBe(5000);
  expect(after.cashback.totalLinkedPaise).toBe(0);
  expect(after.cashback.unlinkedCandidates.map((c) => c.id)).toEqual(['cb_groc']);
});

test('linkCashbackToExpense and createLinkedCashback persist across Cache reopen and queue sync payloads', () => {
  const payzapp = cache.list('accounts').find((a) => a.data.name === 'Payzapp Wallet')!;
  const amazonPay = cache.list('accounts').find((a) => a.data.name === 'Amazon Pay')!;
  const cashbackCat = cache.list('categories').find((c) => c.data.name === 'Refund & Cashback')!;

  const exp = parseExpense('800 dining payzapp wallet', cache);
  ledger.save('transactions', exp, 'exp_din');

  const createdId = createLinkedCashback(ledger, {
    amountPaise: 8000,
    accountId: payzapp.id,
    categoryId: cashbackCat.id,
    expenseId: 'exp_din',
    note: 'Payzapp dining reward',
    monthKey: period,
  });

  ledger.save(
    'transactions',
    {
      type: 'income',
      amountPaise: 4000,
      accountId: amazonPay.id,
      toAccountId: null,
      categoryId: cashbackCat.id,
      note: 'Amazon Pay offer',
      occurredAt: new Date().toISOString(),
      monthKey: period,
      recurringId: null,
      deletedAt: null,
    },
    'cb_unlinked',
  );

  expect(view(cache).cashback.unlinkedCandidates.map((r) => r.id)).toEqual(['cb_unlinked']);
  linkCashbackToExpense(ledger, 'cb_unlinked', 'exp_din');

  const reopened = new Cache(db, 'alice', period);
  const summary = view(reopened);
  expect(summary.expense).toBe(68000);
  expect(summary.cashback.totalLinkedPaise).toBe(12000);
  expect(summary.cashback.byExpense.get('exp_din')?.cashbackIds).toContain(createdId);

  const queued: Array<{ id: string; linkedExpenseId?: string | null }> = [];
  for (;;) {
    const next = reopened.next();
    if (!next) break;
    if (next.change.kind === 'transactions') {
      const data = next.change.data as Entry;
      queued.push({ id: next.change.id, linkedExpenseId: data.linkedExpenseId });
    }
    reopened.acknowledge(next.seq);
  }
  expect(queued).toContainEqual({ id: createdId, linkedExpenseId: 'exp_din' });
  expect(queued).toContainEqual({ id: 'cb_unlinked', linkedExpenseId: 'exp_din' });
});

test('suggestExpensesForCashback prioritizes expenses covering the cashback and csvText exports linkedExpenseId', () => {
  expect(isCashbackAccount('Amazon Pay')).toBe(true);
  expect(isCashbackAccount('Payzapp Wallet')).toBe(true);
  expect(isCashbackAccount('Cash')).toBe(false);

  const base: Entry = {
    type: 'expense',
    amountPaise: 20000,
    accountId: 'account_3',
    toAccountId: null,
    categoryId: 'category_0',
    note: 'Coffee',
    occurredAt: '2026-12-10T10:00:00.000Z',
    monthKey: period,
    recurringId: null,
    deletedAt: null,
  };
  const big: Entry = {
    ...base,
    amountPaise: 100000,
    note: 'Order',
    occurredAt: '2026-12-08T10:00:00.000Z',
  };
  const linked: Entry = {
    type: 'income',
    amountPaise: 50000,
    accountId: 'account_3',
    toAccountId: null,
    categoryId: 'category_14',
    note: 'Cashback',
    occurredAt: '2026-12-11T10:00:00.000Z',
    monthKey: period,
    recurringId: null,
    linkedExpenseId: 'exp_big',
    deletedAt: null,
  };

  expect(isCashbackCandidate({ ...linked, linkedExpenseId: null }, 'Cash', 'Other Income')).toBe(
    true,
  );

  const records = [
    { id: 'exp_small', data: base },
    { id: 'exp_big', data: big },
  ];
  const emptySummary = summarizeCashback(
    records,
    () => 'Amazon Pay',
    (id) => id,
    () => 'Shopping',
  );
  const ranked = suggestExpensesForCashback(50000, records, emptySummary.byExpense);
  expect(ranked.map((r) => r.id)).toEqual(['exp_big', 'exp_small']);

  const csv = csvText([
    { id: 'exp_big', data: big },
    { id: 'cb_1', data: linked },
  ]);
  expect(csv.split('\r\n')[0]).toContain('linkedExpenseId');
  expect(csv).toContain('exp_big');
});

test('bestExpenseMatchForCashback ranks same-wallet recent expenses first and returns matchReason', () => {
  const walletExpense: Entry = {
    type: 'expense',
    amountPaise: 100000,
    accountId: 'account_3',
    toAccountId: null,
    categoryId: 'category_5',
    note: 'Amazon order',
    occurredAt: '2026-12-10T10:00:00.000Z',
    monthKey: period,
    recurringId: null,
    deletedAt: null,
  };
  const otherExpense: Entry = {
    ...walletExpense,
    accountId: 'account_4',
    note: 'Dinner',
    occurredAt: '2026-12-11T10:00:00.000Z',
  };
  const cb: Entry = {
    type: 'income',
    amountPaise: 20000,
    accountId: 'account_3',
    toAccountId: null,
    categoryId: 'category_14',
    note: 'Amazon Pay cashback',
    occurredAt: '2026-12-12T10:00:00.000Z',
    monthKey: period,
    recurringId: null,
    deletedAt: null,
  };
  const records = [
    { id: 'exp_other', data: otherExpense },
    { id: 'exp_wallet', data: walletExpense },
  ];
  const summary = summarizeCashback(records, () => 'Amazon Pay', (id) => id, () => 'Shopping');
  const best = bestExpenseMatchForCashback(cb, records, summary.byExpense);
  expect(best?.id).toBe('exp_wallet');
  expect(best?.matchReason).toBe('Same wallet');
});
