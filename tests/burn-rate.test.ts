import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Firestore } from 'firebase/firestore';
import { Cache } from '../src/services/cache';
import {
  computePaceItem,
  formatRunwayLabel,
  getMonthClock,
  simulateDailyPace,
  summarizeBurnRate,
} from '../src/services/burnRate';
import { Ledger } from '../src/services/ledger';
import { localDate, seeds } from '../src/services/model';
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

describe('burn-rate math', () => {
  test('flags Day 18 of 31 (58%) with 74% Food budget used as critical burning fast', () => {
    const clock = getMonthClock('2026-12', 31, '2026-12-18');
    expect(clock).toEqual({
      period: '2026-12',
      kind: 'current',
      dayOfMonth: 18,
      daysInMonth: 31,
      daysRemaining: 14,
      elapsedPct: 58,
      elapsedRatio: 18 / 31,
    });

    const item = computePaceItem({
      id: 'cat_food',
      name: 'Food',
      limitPaise: 1_000_000, // ₹10,000
      spentPaise: 740_000, // ₹7,400 (74%)
      clock,
    });

    expect(item.usedPct).toBe(74);
    expect(item.elapsedPct).toBe(58);
    expect(item.deltaPct).toBe(16);
    expect(item.status).toBe('critical');
    expect(item.statusLabel).toBe('Burning fast');
    expect(item.headline).toBe('Day 18 of 31 (58%), 74% of Food budget used');
    expect(item.dailyBurnPaise).toBe(Math.round(740_000 / 18));
    expect(item.idealDailyPaise).toBe(Math.round(1_000_000 / 31));
    expect(item.safeDailyPaise).toBe(Math.floor(260_000 / 14));
    expect(item.projectedMonthEndPaise).toBe(Math.round((740_000 / 18) * 31));
    expect(item.projectedOverrunPaise).toBe(item.projectedMonthEndPaise - 1_000_000);
    expect(item.projectedDaysUntilEmpty).toBe(Math.floor(260_000 / item.dailyBurnPaise));
  });

  test('classifies on-track, fast, and over statuses accurately', () => {
    const clock = getMonthClock('2026-12', 31, '2026-12-18');

    const onTrack = computePaceItem({
      id: 'c1',
      name: 'Groceries',
      limitPaise: 1_000_000,
      spentPaise: 450_000, // 45% vs 58%
      clock,
    });
    expect(onTrack.status).toBe('on-track');
    expect(onTrack.statusLabel).toBe('On pace');
    expect(onTrack.deltaPct).toBe(-13);
    expect(onTrack.projectedOverrunPaise).toBe(0);

    const fast = computePaceItem({
      id: 'c2',
      name: 'Shopping',
      limitPaise: 1_000_000,
      spentPaise: 650_000, // 65% vs 58% (+7%)
      clock,
    });
    expect(fast.status).toBe('fast');
    expect(fast.statusLabel).toBe('Ahead of pace');
    expect(fast.deltaPct).toBe(7);

    const over = computePaceItem({
      id: 'c3',
      name: 'Bills',
      limitPaise: 500_000,
      spentPaise: 550_000, // 110%
      clock,
    });
    expect(over.status).toBe('over');
    expect(over.statusLabel).toBe('Limit reached');
    expect(over.projectedDaysUntilEmpty).toBe(0);
    expect(over.safeDailyPaise).toBe(0);
  });

  test('handles past and future months cleanly', () => {
    const pastClock = getMonthClock('2026-11', 30, '2026-12-18');
    expect(pastClock.kind).toBe('past');
    expect(pastClock.elapsedPct).toBe(100);
    expect(pastClock.daysRemaining).toBe(0);

    const pastUnder = computePaceItem({
      id: 'p1',
      name: 'Food',
      limitPaise: 500_000,
      spentPaise: 420_000,
      clock: pastClock,
    });
    expect(pastUnder.status).toBe('on-track');
    expect(pastUnder.headline).toBe('Month ended · 84% of Food budget used');
    expect(pastUnder.safeDailyPaise).toBe(0);

    const pastOver = computePaceItem({
      id: 'p2',
      name: 'Travel',
      limitPaise: 500_000,
      spentPaise: 510_000,
      clock: pastClock,
    });
    expect(pastOver.status).toBe('over');

    const futureClock = getMonthClock('2027-01', 31, '2026-12-18');
    expect(futureClock.kind).toBe('future');
    expect(futureClock.elapsedPct).toBe(0);

    const futureIdle = computePaceItem({
      id: 'f1',
      name: 'Food',
      limitPaise: 500_000,
      spentPaise: 0,
      clock: futureClock,
    });
    expect(futureIdle.status).toBe('on-track');
    expect(futureIdle.headline).toBe('Starts soon · 0% of Food budget used');

    const futureEarly = computePaceItem({
      id: 'f2',
      name: 'Food',
      limitPaise: 500_000,
      spentPaise: 50_000,
      clock: futureClock,
    });
    expect(futureEarly.status).toBe('fast');
    expect(futureEarly.paceRatio).toBe(Infinity);
  });

  test('sorts categories by urgency and picks worstCategory', () => {
    const summary = summarizeBurnRate({
      period: '2026-12',
      daysInMonth: 31,
      today: '2026-12-18',
      totalLimitPaise: 4_000_000,
      totalSpentPaise: 2_600_000,
      categories: [
        { id: 'c_ok', name: 'Bills', limitPaise: 1_000_000, spentPaise: 400_000 },
        { id: 'c_fast', name: 'Shopping', limitPaise: 1_000_000, spentPaise: 650_000 },
        { id: 'c_crit', name: 'Food', limitPaise: 1_000_000, spentPaise: 740_000 },
        { id: 'c_over', name: 'Travel', limitPaise: 1_000_000, spentPaise: 1_050_000 },
      ],
    });

    expect(summary.overall?.headline).toBe('Day 18 of 31 (58%), 65% of monthly budget used');
    expect(summary.overall?.status).toBe('fast');
    expect(summary.categories.map((c) => c.id)).toEqual(['c_over', 'c_crit', 'c_fast', 'c_ok']);
    expect(summary.worstCategory?.id).toBe('c_over');
    expect(summary.hotCategories.map((c) => c.id)).toEqual(['c_over', 'c_crit', 'c_fast']);
    expect(summary.fastCount).toBe(3);
    expect(summary.onTrackCount).toBe(1);
  });

  test('simulateDailyPace projects under-budget savings and over-budget warnings accurately', () => {
    const clock = getMonthClock('2026-12', 31, '2026-12-18');
    const item = computePaceItem({
      id: 'overall',
      name: 'Monthly',
      limitPaise: 1_000_000, // ₹10,000
      spentPaise: 740_000, // ₹7,400 (~₹411/day burn, 14 days left)
      clock,
      isOverall: true,
    });

    // Trimming ₹250/day drops daily spend to ~₹161/day -> finishes under budget
    const trimmed = simulateDailyPace(item, clock, -25_000);
    expect(trimmed.onBudget).toBe(true);
    expect(trimmed.projectedDeltaPaise).toBeGreaterThan(0);
    expect(trimmed.status).toBe('fast'); // ~97% used

    // Adding ₹100/day pushes projected spend well over budget
    const faster = simulateDailyPace(item, clock, 10_000);
    expect(faster.onBudget).toBe(false);
    expect(faster.projectedDeltaPaise).toBeLessThan(0);
    expect(faster.status).toBe('over');
  });

  test('formatRunwayLabel returns plain-English runway phrasing across states', () => {
    const clock = getMonthClock('2026-12', 31, '2026-12-18');
    const safe = computePaceItem({
      id: 'c1',
      name: 'Groceries',
      limitPaise: 1_000_000,
      spentPaise: 400_000,
      clock,
    });
    expect(formatRunwayLabel(safe, clock)).toBe('Lasts all month');

    const hot = computePaceItem({
      id: 'c2',
      name: 'Food',
      limitPaise: 1_000_000,
      spentPaise: 740_000,
      clock,
    });
    expect(formatRunwayLabel(hot, clock)).toBe('Runs out in 6 days');

    const over = computePaceItem({
      id: 'c3',
      name: 'Bills',
      limitPaise: 500_000,
      spentPaise: 550_000,
      clock,
    });
    expect(formatRunwayLabel(over, clock)).toBe('Limit reached');
  });
});

describe('burn-rate summary integration with cashback', () => {
  let db: SQLiteDatabase;
  let cache: Cache;
  let ledger: Ledger;
  let seq = 0;

  beforeEach(() => {
    seq = 0;
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));
    db = database();
    const period = localDate().slice(0, 7);
    cache = new Cache(db, 'alice', period);
    const rows = seeds(1).map((r) => ({ ...r, date: '', previous: null, revision: 'seed' }));
    cache.refresh(rows);
    ledger = new Ledger({} as Firestore, cache, () => {});
    (ledger as unknown as { newId: () => string }).newId = () => 'id_' + ++seq;
  });

  afterEach(() => {
    jest.useRealTimers();
    db.closeSync();
  });

  test('view(cache) computes burnRate and reflects cashback net-spend reduction', () => {
    const period = cache.period;
    const food = cache.list('categories').find((c) => c.data.name === 'Food' || c.data.name === 'Snacks & Tea')!;
    const cashbackCat = cache.list('categories').find((c) => c.data.kind === 'income')!;
    const amazonPay = cache.list('accounts').find((a) => a.data.name === 'Amazon Pay')!;

    ledger.save(
      'budgets',
      { monthKey: period, categoryId: food.id, limitPaise: 1_000_000 },
      `${period}_${food.id}`,
    );

    const expId = ledger.save('transactions', {
      type: 'expense',
      amountPaise: 800_000, // 80% before cashback -> critical
      accountId: amazonPay.id,
      toAccountId: null,
      categoryId: food.id,
      note: 'Dinner',
      occurredAt: '2026-12-18T10:00:00.000Z',
      monthKey: period,
      recurringId: null,
      deletedAt: null,
    });

    const beforeCashback = view(cache);
    expect(beforeCashback.burnRate.overall?.usedPct).toBe(80);
    expect(beforeCashback.burnRate.overall?.status).toBe('critical');

    // Linked ₹3,000 cashback brings net spend to ₹5,000 (50% < 58% -> on-track)
    ledger.save('transactions', {
      type: 'income',
      amountPaise: 300_000,
      accountId: amazonPay.id,
      toAccountId: null,
      categoryId: cashbackCat.id,
      note: 'Cashback',
      occurredAt: '2026-12-18T11:00:00.000Z',
      monthKey: period,
      recurringId: null,
      linkedExpenseId: expId,
      deletedAt: null,
    });

    const afterCashback = view(cache);
    expect(afterCashback.burnRate.overall?.usedPct).toBe(50);
    expect(afterCashback.burnRate.overall?.status).toBe('on-track');
    expect(afterCashback.burnRate.worstCategory).toBeNull();
  });
});
