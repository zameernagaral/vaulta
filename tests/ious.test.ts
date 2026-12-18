import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Firestore } from 'firebase/firestore';
import { Cache } from '../src/services/cache';
import {
  createSplitExpense,
  deleteIou,
  equalSplit,
  settleIou,
  summarizeIous,
} from '../src/services/ious';
import { Ledger } from '../src/services/ledger';
import { localDate, models, seeds } from '../src/services/model';
import { view } from '../src/services/summary';

let mockSeq = 0;
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: () => ({ id: 'doc_' + ++mockSeq }),
}));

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

const period = localDate().slice(0, 7);
const rows = seeds(1).map((r) => ({ ...r, date: '', previous: null, revision: 'seed' }));
let db: SQLiteDatabase;
let cache: Cache;
let ledger: Ledger;

beforeEach(() => {
  mockSeq = 0;
  db = database();
  cache = new Cache(db, 'alice', period);
  cache.refresh(rows);
  ledger = new Ledger({} as Firestore, cache, jest.fn());
});

afterEach(() => db.closeSync());

test('group meal ₹600 split: only ₹200 hits Food budget while ₹400 sits pending and settles to UPI/Cash', () => {
  // Set ₹1,000 Food & Dining budget (`category_0`)
  ledger.save(
    'budgets',
    { monthKey: period, categoryId: 'category_0', limitPaise: 100000 },
    period + '_category_0',
  );

  // Pay ₹600 from UPI Lite (`account_2`), my share ₹200, ₹400 owed by Friends
  const result = createSplitExpense(ledger, {
    totalPaise: 60000,
    mySharePaise: 20000,
    person: 'Friends',
    note: 'Group meal',
    accountId: 'account_2',
    categoryId: 'category_0',
    occurredAt: period + '-10T12:00:00.000Z',
    monthKey: period,
  });

  expect(result.owedPaise).toBe(40000);
  expect(result.mySharePaise).toBe(20000);
  expect(result.txId).toBeTruthy();

  const beforeSettle = view(cache);
  // Only ₹200 hits monthly expense & Food budget
  expect(beforeSettle.expense).toBe(20000);
  expect(beforeSettle.income).toBe(0);
  expect(beforeSettle.spent.get('category_0')).toBe(20000);
  // UPI Lite drops by full ₹600 (-20000 expense - 40000 pending IOU)
  expect(beforeSettle.accounts.find((a) => a.id === 'account_2')!.data.balance).toBe(-60000);
  expect(beforeSettle.ious.pending).toHaveLength(1);
  expect(beforeSettle.ious.pendingTotalPaise).toBe(40000);

  // One tap on "Settled" credits Cash (`account_0`) without inflating monthly income
  settleIou(ledger, result.iouId, 'account_0');
  const afterSettle = view(cache);
  expect(afterSettle.accounts.find((a) => a.id === 'account_2')!.data.balance).toBe(-60000);
  expect(afterSettle.accounts.find((a) => a.id === 'account_0')!.data.balance).toBe(40000);
  expect(afterSettle.income).toBe(0);
  expect(afterSettle.expense).toBe(20000);
  expect(afterSettle.ious.pending).toHaveLength(0);
  expect(afterSettle.ious.settled).toHaveLength(1);
  expect(afterSettle.ious.pendingTotalPaise).toBe(0);
});

test('settling back to the originating UPI Lite account restores its balance cleanly', () => {
  const { iouId } = createSplitExpense(ledger, {
    totalPaise: 60000,
    mySharePaise: 20000,
    person: 'Rohan',
    note: 'Lunch',
    accountId: 'account_2',
    categoryId: 'category_0',
    occurredAt: period + '-10T12:00:00.000Z',
    monthKey: period,
  });

  settleIou(ledger, iouId, 'account_2');
  const upi = cache.list('accounts').find((a) => a.id === 'account_2')!;
  expect(upi.data.balance).toBe(-20000);
});

test('100% paid-for-friend split creates no expense transaction and leaves budget untouched', () => {
  const result = createSplitExpense(ledger, {
    totalPaise: 40000,
    mySharePaise: 0,
    person: 'Asha',
    note: 'Movie ticket',
    accountId: 'account_0',
    categoryId: 'category_0',
    occurredAt: period + '-11T12:00:00.000Z',
    monthKey: period,
  });

  expect(result.txId).toBeNull();
  const s = view(cache);
  expect(s.records).toHaveLength(0);
  expect(s.expense).toBe(0);
  expect(s.accounts.find((a) => a.id === 'account_0')!.data.balance).toBe(-40000);

  settleIou(ledger, result.iouId, 'account_0');
  expect(cache.list('accounts').find((a) => a.id === 'account_0')!.data.balance).toBe(0);
});

test('soft-deleting a pending IOU reverses the owed deduction and removes it from lists', () => {
  const { iouId } = createSplitExpense(ledger, {
    totalPaise: 50000,
    mySharePaise: 25000,
    person: 'Kabir',
    note: 'Cab',
    accountId: 'account_2',
    categoryId: 'category_3',
    occurredAt: period + '-12T12:00:00.000Z',
    monthKey: period,
  });

  expect(cache.list('accounts').find((a) => a.id === 'account_2')!.data.balance).toBe(-50000);
  deleteIou(ledger, iouId);
  expect(cache.list('accounts').find((a) => a.id === 'account_2')!.data.balance).toBe(-25000);
  const summary = summarizeIous(cache);
  expect(summary.pending).toHaveLength(0);
  expect(summary.settled).toHaveLength(0);
  expect(summary.pendingTotalPaise).toBe(0);
});

test('invalid split inputs, double settle, and archived accounts throw and roll back cleanly', () => {
  expect(() =>
    createSplitExpense(ledger, {
      totalPaise: 50000,
      mySharePaise: 50000,
      person: 'Sam',
      note: '',
      accountId: 'account_0',
      categoryId: 'category_0',
      occurredAt: period + '-12T12:00:00.000Z',
      monthKey: period,
    }),
  ).toThrow('Your share must be less than the total.');

  expect(() =>
    createSplitExpense(ledger, {
      totalPaise: 50000,
      mySharePaise: 20000,
      person: '   ',
      note: '',
      accountId: 'account_0',
      categoryId: 'category_0',
      occurredAt: period + '-12T12:00:00.000Z',
      monthKey: period,
    }),
  ).toThrow('Enter who owes you.');

  const { iouId } = createSplitExpense(ledger, {
    totalPaise: 50000,
    mySharePaise: 20000,
    person: 'Sam',
    note: '',
    accountId: 'account_0',
    categoryId: 'category_0',
    occurredAt: period + '-12T12:00:00.000Z',
    monthKey: period,
  });

  // Archive account_1 and verify settle into archived account fails without modifying IOU
  const acc1 = cache.list('accounts').find((a) => a.id === 'account_1')!;
  ledger.save('accounts', { ...acc1.data, isArchived: true }, 'account_1');
  expect(() => settleIou(ledger, iouId, 'account_1')).toThrow('Select an active account.');

  // Direct cache.save to archived account also rolls back
  const existingIou = cache.list('ious').find((r) => r.id === iouId)!;
  expect(() =>
    cache.save(
      'ious',
      iouId,
      models.ious.parse({
        ...existingIou.data,
        status: 'settled',
        settledAccountId: 'account_1',
        settledAt: period + '-12T13:00:00.000Z',
      }),
      'bad_settle',
    ),
  ).toThrow('Account unavailable');
  expect(cache.list('ious').find((r) => r.id === iouId)!.data.status).toBe('pending');

  settleIou(ledger, iouId, 'account_0');
  expect(() => settleIou(ledger, iouId, 'account_0')).toThrow('IOU already settled.');
});

test('multi-person ₹600 ÷ 4 creates 3 independent IOUs and equalSplit distributes remainder paise', () => {
  expect(equalSplit(60000, 4)).toEqual({
    mySharePaise: 15000,
    shares: [15000, 15000, 15000],
  });
  expect(equalSplit(10000, 3)).toEqual({
    mySharePaise: 3333,
    shares: [3334, 3333],
  });

  const { mySharePaise, shares } = equalSplit(60000, 4);
  const res = createSplitExpense(ledger, {
    totalPaise: 60000,
    mySharePaise,
    splits: [
      { person: 'Rohan', owedPaise: shares[0] },
      { person: 'Priya', owedPaise: shares[1] },
      { person: 'Kabir', owedPaise: shares[2] },
    ],
    note: 'Dinner',
    accountId: 'account_2',
    categoryId: 'category_0',
    occurredAt: period + '-13T12:00:00.000Z',
    monthKey: period,
  });

  expect(res.iouIds).toHaveLength(3);
  const before = view(cache);
  expect(before.expense).toBe(15000);
  expect(before.spent.get('category_0')).toBe(15000);
  expect(before.accounts.find((a) => a.id === 'account_2')!.data.balance).toBe(-60000);
  expect(before.ious.pending).toHaveLength(3);
  expect(before.ious.pendingTotalPaise).toBe(45000);

  // Settling only Rohan credits Cash ₹150 while Priya and Kabir remain pending (₹300)
  settleIou(ledger, res.iouIds[0], 'account_0');
  const after = view(cache);
  expect(after.accounts.find((a) => a.id === 'account_0')!.data.balance).toBe(15000);
  expect(after.ious.pending).toHaveLength(2);
  expect(after.ious.settled).toHaveLength(1);
  expect(after.ious.pendingTotalPaise).toBe(30000);
});
