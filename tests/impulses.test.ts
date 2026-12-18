import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Firestore } from 'firebase/firestore';
import { Cache } from '../src/services/cache';
import {
  COOLDOWN_MS,
  cooldownProgress,
  createImpulse,
  deleteImpulse,
  markImpulseBought,
  skipImpulseToGoal,
  summarizeImpulses,
} from '../src/services/impulses';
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

test('schema rejects invalid expiry or mismatched status fields', () => {
  expect(() =>
    models.impulses.parse({
      title: 'Sneakers',
      amountPaise: 450000,
      note: '',
      categoryId: null,
      createdAt: '2026-12-10T10:00:00.000Z',
      expiresAt: '2026-12-10T10:00:00.000Z',
      status: 'cooling',
      goalId: null,
      resolvedAt: null,
      deletedAt: null,
    }),
  ).toThrow();

  expect(() =>
    models.impulses.parse({
      title: 'Sneakers',
      amountPaise: 450000,
      note: '',
      categoryId: null,
      createdAt: '2026-12-10T10:00:00.000Z',
      expiresAt: '2026-12-12T10:00:00.000Z',
      status: 'skipped',
      goalId: null,
      resolvedAt: '2026-12-12T11:00:00.000Z',
      deletedAt: null,
    }),
  ).toThrow();

  expect(() =>
    models.impulses.parse({
      title: 'Sneakers',
      amountPaise: 450000,
      note: '',
      categoryId: null,
      createdAt: '2026-12-10T10:00:00.000Z',
      expiresAt: '2026-12-12T10:00:00.000Z',
      status: 'cooling',
      goalId: 'goal_1',
      resolvedAt: null,
      deletedAt: null,
    }),
  ).toThrow();
});

test('createImpulse locks item for 48h in Cache and queues a pending sync change', () => {
  const now = new Date('2026-12-10T10:00:00.000Z');
  const created = createImpulse(ledger, {
    title: 'Sneakers',
    amountPaise: 450000,
    note: 'Sale pair',
    categoryId: 'category_5',
    now,
  });

  expect(created.data.status).toBe('cooling');
  expect(Date.parse(created.data.expiresAt) - Date.parse(created.data.createdAt)).toBe(COOLDOWN_MS);
  expect(cache.list('impulses')).toHaveLength(1);
  expect(cache.next()?.change.kind).toBe('impulses');
});

test('skipImpulseToGoal throws before 48h expires, then credits exact ₹ to Savings Goal after expiry', () => {
  const goalId = ledger.save('goals', {
    title: 'Emergency Fund',
    targetPaise: 1000000,
    savedPaise: 150000,
    targetDate: null,
    color: 'champagne',
    icon: 'savings',
  });

  const start = new Date('2026-12-10T10:00:00.000Z');
  const { id } = createImpulse(ledger, {
    title: 'Mechanical Keyboard',
    amountPaise: 325050,
    now: start,
  });

  expect(() =>
    skipImpulseToGoal(ledger, id, goalId, new Date(start.getTime() + COOLDOWN_MS - 1000)),
  ).toThrow('Wait for the 48h timer to finish before skipping.');

  const result = skipImpulseToGoal(ledger, id, goalId, new Date(start.getTime() + COOLDOWN_MS));
  expect(result.impulse.status).toBe('skipped');
  expect(result.impulse.goalId).toBe(goalId);
  expect(result.previousSavedPaise).toBe(150000);
  expect(result.newSavedPaise).toBe(475050);

  const updatedGoal = cache.list('goals').find((g) => g.id === goalId);
  expect(updatedGoal?.data.savedPaise).toBe(475050);
});

test('deleteImpulse reverses goal savedPaise delta if skipped item is removed', () => {
  const goalId = ledger.save('goals', {
    title: 'Travel Jar',
    targetPaise: 500000,
    savedPaise: 100000,
    targetDate: null,
    color: 'champagne',
    icon: 'savings',
  });

  const start = new Date('2026-12-10T10:00:00.000Z');
  const { id } = createImpulse(ledger, {
    title: 'Sneakers',
    amountPaise: 250000,
    now: start,
  });

  skipImpulseToGoal(ledger, id, goalId, new Date(start.getTime() + COOLDOWN_MS));
  expect(cache.list('goals').find((g) => g.id === goalId)?.data.savedPaise).toBe(350000);

  deleteImpulse(ledger, id);
  expect(cache.list('goals').find((g) => g.id === goalId)?.data.savedPaise).toBe(100000);
});

test('markImpulseBought marks item bought without touching Savings Goal balance', () => {
  const goalId = ledger.save('goals', {
    title: 'Gadget Fund',
    targetPaise: 500000,
    savedPaise: 50000,
    targetDate: null,
    color: 'champagne',
    icon: 'savings',
  });

  const start = new Date('2026-12-10T10:00:00.000Z');
  const { id } = createImpulse(ledger, {
    title: 'Late-night order',
    amountPaise: 42000,
    now: start,
  });

  const updated = markImpulseBought(ledger, id, new Date(start.getTime() + 3_600_000));
  expect(updated.status).toBe('bought');
  expect(updated.goalId).toBeNull();
  expect(cache.list('goals').find((g) => g.id === goalId)?.data.savedPaise).toBe(50000);
});

test('cooldownProgress formats hours+minutes, minutes, <1m, and Ready to decide', () => {
  const createdAt = '2026-12-10T10:00:00.000Z';
  const expiresAt = '2026-12-12T10:00:00.000Z';
  const endMs = Date.parse(expiresAt);

  expect(cooldownProgress({ createdAt, expiresAt }, endMs - (47 * 60 + 15) * 60_000).label).toBe(
    '47h 15m left',
  );
  expect(cooldownProgress({ createdAt, expiresAt }, endMs - 25 * 60_000).label).toBe('25m left');
  expect(cooldownProgress({ createdAt, expiresAt }, endMs - 30_000).label).toBe('<1m left');

  const ready = cooldownProgress({ createdAt, expiresAt }, endMs);
  expect(ready.isReady).toBe(true);
  expect(ready.progress).toBe(1);
  expect(ready.label).toBe('Ready to decide');
});

test('summarizeImpulses partitions buckets and integrates with view(cache)', () => {
  const goalId = ledger.save('goals', {
    title: 'Emergency Fund',
    targetPaise: 1000000,
    savedPaise: 0,
    targetDate: null,
    color: 'champagne',
    icon: 'savings',
  });

  const t0 = new Date('2026-12-01T10:00:00.000Z');
  const t1 = new Date('2026-12-05T10:00:00.000Z');
  const now = new Date('2026-12-06T12:00:00.000Z');

  const readyItem = createImpulse(ledger, { title: 'Headphones', amountPaise: 200000, now: t0 });
  const skippedItem = createImpulse(ledger, { title: 'Sneakers', amountPaise: 300000, now: t0 });
  skipImpulseToGoal(ledger, skippedItem.id, goalId, new Date(t0.getTime() + COOLDOWN_MS));

  const boughtItem = createImpulse(ledger, { title: 'Burger', amountPaise: 45000, now: t0 });
  markImpulseBought(ledger, boughtItem.id, t1);

  const coolingItem = createImpulse(ledger, { title: 'Watch', amountPaise: 500000, now: t1 });

  const summary = summarizeImpulses(cache, now.getTime());
  expect(summary.ready.map((r) => r.id)).toEqual([readyItem.id]);
  expect(summary.cooling.map((r) => r.id)).toEqual([coolingItem.id]);
  expect(summary.skipped.map((r) => r.id)).toEqual([skippedItem.id]);
  expect(summary.bought.map((r) => r.id)).toEqual([boughtItem.id]);
  expect(summary.totalSavedPaise).toBe(300000);
  expect(summary.coolingTotalPaise).toBe(700000);
  expect(summary.readyCount).toBe(1);
  expect(summary.coolingCount).toBe(1);
  expect(summary.skippedCount).toBe(1);

  const v = view(cache);
  expect(v.impulses.totalSavedPaise).toBe(300000);
});
