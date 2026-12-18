import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Cache } from '../src/services/cache';
import { localDate, seeds, models } from '../src/services/model';
import { budgetHealth, parseExpense } from '../src/services/spending';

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
let db: SQLiteDatabase, cache: Cache;
const period = localDate().slice(0, 7);
const rows = seeds(1).map((r) => ({ ...r, date: '', previous: null, revision: 'seed' }));
beforeEach(() => {
  db = database();
  cache = new Cache(db, 'alice', period);
  cache.refresh(rows);
});
afterEach(() => db.closeSync());
test('a failed v1 migration rolls back and can be retried without losing existing tables', () => {
  const fresh = database();
  try {
    fresh.execSync('CREATE TABLE pending (existing TEXT)');
    expect(() => new Cache(fresh, 'alice', period)).toThrow(/pending/);
    expect(fresh.getFirstSync('PRAGMA user_version')).toEqual({ user_version: 0 });
    expect(fresh.getAllSync("SELECT name FROM sqlite_master WHERE type='table'")).toEqual([
      { name: 'pending' },
    ]);
    fresh.execSync('ALTER TABLE pending RENAME TO existing');
    new Cache(fresh, 'alice', period);
    expect(fresh.getFirstSync('PRAGMA user_version')).toEqual({ user_version: 1 });
    expect(fresh.getFirstSync('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
    expect(fresh.getFirstSync('PRAGMA integrity_check')).toEqual({ integrity_check: 'ok' });
  } finally {
    fresh.closeSync();
  }
});
test('cache migration is repeatable, UID isolated, and wipe removes pending changes', () => {
  cache.save('transactions', 'a', parseExpense('180 snacks upi lite', cache), 'first');
  const again = new Cache(db, 'alice', period);
  const bob = new Cache(db, 'bob', period);
  expect(again.next()?.change.id).toBe('a');
  expect(bob.next()).toBeNull();
  expect(bob.ready).toBe(false);
  expect(bob.list('transactions')).toEqual([]);
  bob.refresh(rows);
  again.clear();
  expect(cache.ready).toBe(false);
  expect(cache.next()).toBeNull();
  expect(bob.list('accounts')).toHaveLength(7);
  db.execSync('PRAGMA user_version=2');
  expect(() => new Cache(db, 'alice', period)).toThrow('Newer cache');
});
test('offline create, edit and soft deletion update balances and queue in order', () => {
  const expense = parseExpense('180.05 snacks upi lite', cache);
  const balance = () =>
    cache.list('accounts').find((a) => a.id === expense.accountId)!.data.balance;
  cache.save('transactions', 'tx', expense, 'a');
  expect(balance()).toBe(-18005);
  cache.save('transactions', 'tx', { ...expense, amountPaise: 500 }, 'b');
  cache.refresh(rows);
  expect(balance()).toBe(-500);
  cache.save('transactions', 'tx', { ...expense, deletedAt: 1 }, 'c');
  expect(balance()).toBe(0);
  for (const revision of ['a', 'b', 'c']) {
    const item = cache.next()!;
    expect(item.change.revision).toBe(revision);
    cache.acknowledge(item.seq);
  }
  expect(cache.next()).toBeNull();
});
test('invalid relation rolls back derived writes, and corrupt refresh preserves rows', () => {
  const expense = parseExpense('1200 petrol cash', cache);
  expect(() =>
    cache.save('transactions', 'tx', { ...expense, categoryId: 'missing' }, 'x'),
  ).toThrow();
  expect(cache.next()).toBeNull();
  expect(cache.list('accounts').every((a) => !a.data.balance)).toBe(true);
  expect(() => cache.refresh([{ ...rows[0], data: {} }])).toThrow();
  expect(cache.list('categories')).toHaveLength(17);
  expect(() =>
    models.transactions.parse({
      ...expense,
      type: 'transfer',
      toAccountId: expense.accountId,
      categoryId: null,
    }),
  ).toThrow();
});
test.each([
  '0 snacks cash',
  '-1 petrol cash',
  '1.333 snacks cash',
  '80 snacks unknown',
  '99999999999999999 snacks cash',
])('reject %s', (s) => {
  expect(() => parseExpense(s, cache)).toThrow();
});
test('budget caps, thresholds, and division use whole paise', () => {
  expect(budgetHealth(100, 80, 3)).toEqual({ safeToday: 6, level: 'near' });
  expect(budgetHealth(100, 110, 1)).toEqual({ safeToday: 0, level: 'reached' });
  expect(() => budgetHealth(10, 0, 0)).toThrow();
});

import { crossesLimit, shift, view, paise } from '../src/services/summary';
test('transfers preserve totals and pending IDs, thresholds fire only on crossing', () => {
  const expense = parseExpense('180 snacks upi lite', cache);
  cache.save(
    'budgets',
    period + '_category_1',
    { monthKey: period, categoryId: 'category_1', limitPaise: 18000 },
    'limit',
  );
  expect(crossesLimit(view(cache), expense)).toBe(true);
  cache.save('transactions', 'log', expense, 'expense');
  cache.save(
    'transactions',
    'transfer',
    { ...expense, type: 'transfer', categoryId: null, toAccountId: 'account_0' },
    'move',
  );
  const summary = view(cache);
  expect(summary.expense).toBe(18000);
  expect(summary.income).toBe(0);
  expect(summary.safe).toBe(0);
  expect(summary.streak).toBe(1);
  expect(crossesLimit(summary, expense)).toBe(false);
  expect(cache.pendingIds()).toEqual(new Set(['log', 'transfer']));
  expect(shift('2026-01', -1)).toBe('2025-12');
  expect(paise('1.09')).toBe(109);
  expect(paise('1.001')).toBeNaN();
});
test('category reassignment resolves historical entries and limits without rewriting history', () => {
  const category = { ...cache.list('categories')[0].data, name: 'Tea', isSystem: false };
  cache.save('categories', 'tea', category, 'create');
  cache.save(
    'transactions',
    'tx',
    { ...parseExpense('10 snacks cash', cache), categoryId: 'tea' },
    'record',
  );
  cache.save(
    'budgets',
    period + '_tea',
    { monthKey: period, categoryId: 'tea', limitPaise: 3000 },
    'budget',
  );
  cache.save('categories', 'tea', { ...category, usageCount: 1, redirect: 'category_1' }, 'move');
  const summary = view(cache);
  expect(summary.category('tea')).toBe('Snacks & Tea');
  expect(summary.spent.get('category_1')).toBe(1000);
  expect(summary.limits.get('category_1')).toBe(3000);
  expect(summary.categories.some((c) => c.id === 'tea')).toBe(false);
});

test('offline theme choices survive reopening and preserve the streak', () => {
  cache.save('transactions', 'a', parseExpense('180 snacks upi lite', cache), 'first');
  const profile = cache.list('profile')[0].data;
  cache.save('profile', 'settings', { ...profile, theme: 'dark' }, 'second');
  const reopened = new Cache(db, 'alice', period);
  expect(reopened.list('profile')[0].data).toEqual({ ...profile, theme: 'dark' });
  reopened.acknowledge(reopened.next()!.seq);
  expect(reopened.next()?.change).toMatchObject({
    kind: 'profile',
    previous: 'first',
    data: { theme: 'dark' },
  });
});
