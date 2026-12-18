import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Cache } from '../src/services/cache';
import { localDate, models, seeds } from '../src/services/model';
import { isAccountProtected, summarizeSpendable, withProtectedFlag } from '../src/services/spendable';
import { parseExpense } from '../src/services/spending';
import { view } from '../src/services/summary';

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
const period = localDate().slice(0, 7);
const rows = seeds(1).map((r) => ({ ...r, date: '', previous: null, revision: 'seed' }));

beforeEach(() => {
  db = database();
  cache = new Cache(db, 'alice', period);
  cache.refresh(rows);
});

afterEach(() => db.closeSync());

test('default seeds flag Indian Bank EF and Investment as protected and others as spendable', () => {
  const accounts = cache.list('accounts');
  const byName = new Map(accounts.map((a) => [a.data.name, a.data]));

  expect(byName.get('Indian Bank EF')?.isProtected).toBe(true);
  expect(byName.get('Investment')?.isProtected).toBe(true);
  for (const name of ['Cash', 'Savings', 'UPI Lite', 'Amazon Pay', 'Payzapp Wallet']) {
    expect(byName.get(name)?.isProtected).toBe(false);
  }
});

test('legacy accounts without isProtected default by type and explicit overrides win', () => {
  expect(isAccountProtected({ type: 'emergency' })).toBe(true);
  expect(isAccountProtected({ type: 'investment' })).toBe(true);
  expect(isAccountProtected({ type: 'bank' })).toBe(false);
  expect(isAccountProtected({ type: 'cash' })).toBe(false);
  expect(isAccountProtected({ type: 'wallet' })).toBe(false);

  expect(isAccountProtected({ type: 'emergency', isProtected: false })).toBe(false);
  expect(isAccountProtected({ type: 'bank', isProtected: true })).toBe(true);

  const legacyAccount = models.accounts.parse({
    name: 'Legacy EF',
    type: 'emergency',
    openingBalance: 10000,
    balance: 10000,
    accentTheme: 'emerald-vault',
    sortOrder: 8,
    isArchived: false,
  });
  expect(legacyAccount.isProtected).toBeUndefined();
  expect(isAccountProtected(legacyAccount)).toBe(true);
});

test('summarizeSpendable and view(cache).spendable exclude protected and archived accounts accurately', () => {
  const accounts = cache.list('accounts');
  const cash = accounts.find((a) => a.id === 'account_0')!;
  const savings = accounts.find((a) => a.id === 'account_1')!;
  const ef = accounts.find((a) => a.id === 'account_5')!;
  const investment = accounts.find((a) => a.id === 'account_6')!;

  cache.save('accounts', cash.id, { ...cash.data, openingBalance: 500000, balance: 500000 }, 'rev1');
  cache.save('accounts', savings.id, { ...savings.data, openingBalance: 1000000, balance: 1000000 }, 'rev2');
  cache.save('accounts', ef.id, { ...ef.data, openingBalance: 5000000, balance: 5000000 }, 'rev3');
  cache.save(
    'accounts',
    investment.id,
    { ...investment.data, openingBalance: 2500000, balance: 2500000, isArchived: true },
    'rev4',
  );

  const summary = view(cache);
  expect(summary.spendable.spendableBalancePaise).toBe(1500000);
  expect(summary.spendable.protectedBalancePaise).toBe(5000000);
  expect(summary.spendable.netWorthPaise).toBe(6500000);
  expect(summary.spendable.spendableCount).toBe(5);
  expect(summary.spendable.protectedCount).toBe(1);

  const direct = summarizeSpendable(cache.list('accounts'));
  expect(direct.netWorthPaise).toBe(6500000);
});

test('transferring from Savings to Indian Bank EF reduces spendable cash without changing net worth', () => {
  const savings = cache.list('accounts').find((a) => a.id === 'account_1')!;
  const ef = cache.list('accounts').find((a) => a.id === 'account_5')!;

  cache.save('accounts', savings.id, { ...savings.data, openingBalance: 2000000, balance: 2000000 }, 's1');
  cache.save('accounts', ef.id, { ...ef.data, openingBalance: 5000000, balance: 5000000 }, 's2');

  const base = parseExpense('5000 snacks savings', cache);
  cache.save(
    'transactions',
    'tx_transfer',
    { ...base, type: 'transfer', categoryId: null, toAccountId: ef.id, note: 'EF top-up' },
    's3',
  );

  const summary = view(cache);
  expect(summary.spendable.spendableBalancePaise).toBe(1500000);
  expect(summary.spendable.protectedBalancePaise).toBe(5500000);
  expect(summary.spendable.netWorthPaise).toBe(7000000);
});

test('toggling isProtected persists across Cache reopen, queues change, and updates summary', () => {
  const savings = cache.list('accounts').find((a) => a.id === 'account_1')!;
  cache.save('accounts', savings.id, { ...savings.data, openingBalance: 1000000, balance: 1000000 }, 'r1');
  cache.save('accounts', savings.id, withProtectedFlag(cache.list('accounts').find((a) => a.id === 'account_1')!.data, true), 'r2');

  const reopened = new Cache(db, 'alice', period);
  const updatedSavings = reopened.list('accounts').find((a) => a.id === 'account_1')!;
  expect(updatedSavings.data.isProtected).toBe(true);
  expect(view(reopened).spendable.spendableBalancePaise).toBe(0);
  expect(view(reopened).spendable.protectedBalancePaise).toBe(1000000);

  const first = reopened.next()!;
  reopened.acknowledge(first.seq);
  const second = reopened.next()!;
  expect(second.change).toMatchObject({
    kind: 'accounts',
    id: 'account_1',
    previous: 'r1',
    data: { isProtected: true },
  });
});
