import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Firestore } from 'firebase/firestore';
import { Cache } from '../src/services/cache';
import { summarizeHeatmap } from '../src/services/heatmap';
import { Ledger } from '../src/services/ledger';
import { localDate, seeds, type Entry } from '../src/services/model';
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

function makeEntry(overrides: Partial<Entry>): Entry {
  return {
    type: 'expense',
    amountPaise: 10_000,
    accountId: 'account_0',
    toAccountId: null,
    categoryId: 'category_0',
    note: 'Coffee',
    occurredAt: new Date(2026, 11, 1, 12, 0, 0).toISOString(),
    monthKey: '2026-12',
    recurringId: null,
    deletedAt: null,
    ...overrides,
  };
}

describe('no-spend heatmap math', () => {
  test('classifies no-spend, within-limit, over-limit, future days, streaks, and 7-column weeks', () => {
    const records = [
      // Day 2: ₹300 within ₹1,000/day limit (total ₹31,000 / 31 = ₹1,000/day)
      {
        id: 'tx_2',
        data: makeEntry({
          amountPaise: 30_000,
          occurredAt: new Date(2026, 11, 2, 12, 0, 0).toISOString(),
        }),
      },
      // Day 3: ₹1,500 over ₹1,000/day limit
      {
        id: 'tx_3',
        data: makeEntry({
          amountPaise: 150_000,
          occurredAt: new Date(2026, 11, 3, 12, 0, 0).toISOString(),
        }),
      },
      // Day 10: ₹1,000 exact daily limit -> within-limit
      {
        id: 'tx_10',
        data: makeEntry({
          amountPaise: 100_000,
          occurredAt: new Date(2026, 11, 10, 12, 0, 0).toISOString(),
        }),
      },
    ];

    const summary = summarizeHeatmap({
      period: '2026-12',
      daysInMonth: 31,
      today: '2026-12-18',
      totalLimitPaise: 3_100_000, // ₹31,000 -> ₹1,000/day (100_000 paise)
      records,
    });

    expect(summary.dailyLimitPaise).toBe(100_000);
    expect(summary.elapsedDays).toBe(18);
    expect(summary.days).toHaveLength(31);

    // Dec 1, 2026 is Tuesday (weekday = 2) -> 2 leading nulls + 31 days = 33 -> padded to 35 (5 weeks)
    expect(summary.weeks).toHaveLength(5);
    expect(summary.weeks[0][0]).toBeNull();
    expect(summary.weeks[0][1]).toBeNull();
    expect(summary.weeks[0][2]?.day).toBe(1);
    for (const row of summary.weeks) {
      expect(row).toHaveLength(7);
    }

    // Day 1: no-spend
    expect(summary.days[0].status).toBe('no-spend');
    expect(summary.days[0].statusLabel).toBe('No spend');
    // Day 2: within-limit
    expect(summary.days[1].status).toBe('within-limit');
    expect(summary.days[1].overByPaise).toBe(0);
    // Day 3: over-limit by ₹500
    expect(summary.days[2].status).toBe('over-limit');
    expect(summary.days[2].overByPaise).toBe(50_000);
    // Day 10: exact limit -> within-limit
    expect(summary.days[9].status).toBe('within-limit');
    // Day 18: today -> no-spend + isToday
    expect(summary.days[17].isToday).toBe(true);
    expect(summary.days[17].status).toBe('no-spend');
    // Day 19..31: future
    expect(summary.days[18].status).toBe('future');
    expect(summary.days[30].status).toBe('future');

    // Out of 18 elapsed days: 3 spent days (2, 3, 10) -> 15 no-spend, 2 within, 1 over
    expect(summary.noSpendCount).toBe(15);
    expect(summary.withinLimitCount).toBe(2);
    expect(summary.overLimitCount).toBe(1);
    expect(summary.noSpendRatePct).toBe(Math.round((15 / 18) * 100));
    // Days 11..18 = 8 consecutive no-spend days -> current & best streak = 8
    expect(summary.currentNoSpendStreak).toBe(8);
    expect(summary.bestNoSpendStreak).toBe(8);
    expect(summary.totalSpentPaise).toBe(280_000);
    expect(summary.avgSpendDayPaise).toBe(Math.round(280_000 / 3));
  });

  test('ignores income, transfers, soft-deleted rows, and applies cashback net adjustments', () => {
    const records = [
      {
        id: 'tx_income',
        data: makeEntry({
          type: 'income',
          amountPaise: 500_000,
          occurredAt: new Date(2026, 11, 1, 12, 0, 0).toISOString(),
        }),
      },
      {
        id: 'tx_transfer',
        data: makeEntry({
          type: 'transfer',
          toAccountId: 'account_1',
          categoryId: null,
          amountPaise: 500_000,
          occurredAt: new Date(2026, 11, 2, 12, 0, 0).toISOString(),
        }),
      },
      {
        id: 'tx_deleted',
        data: makeEntry({
          amountPaise: 500_000,
          deletedAt: 1700000000000,
          occurredAt: new Date(2026, 11, 3, 12, 0, 0).toISOString(),
        }),
      },
      // Day 4: ₹1,500 expense reduced to ₹800 via cashback -> within ₹1,000 limit
      {
        id: 'tx_cb_within',
        data: makeEntry({
          amountPaise: 150_000,
          occurredAt: new Date(2026, 11, 4, 12, 0, 0).toISOString(),
        }),
      },
      // Day 5: ₹500 expense 100% refunded via cashback -> ₹0 -> no-spend
      {
        id: 'tx_cb_zero',
        data: makeEntry({
          amountPaise: 50_000,
          occurredAt: new Date(2026, 11, 5, 12, 0, 0).toISOString(),
        }),
      },
    ];

    const netExpenseById = new Map<string, { netPaise: number }>([
      ['tx_cb_within', { netPaise: 80_000 }],
      ['tx_cb_zero', { netPaise: 0 }],
    ]);

    const summary = summarizeHeatmap({
      period: '2026-12',
      daysInMonth: 31,
      today: '2026-12-06',
      totalLimitPaise: 3_100_000,
      records,
      netExpenseById,
    });

    expect(summary.days[0].status).toBe('no-spend');
    expect(summary.days[1].status).toBe('no-spend');
    expect(summary.days[2].status).toBe('no-spend');
    expect(summary.days[3].status).toBe('within-limit');
    expect(summary.days[3].spentPaise).toBe(80_000);
    expect(summary.days[4].status).toBe('no-spend');
    expect(summary.days[4].spentPaise).toBe(0);
    expect(summary.days[4].txCount).toBe(1);
    expect(summary.overLimitCount).toBe(0);
  });

  test('handles past month, future month, and no-budget month cleanly', () => {
    const past = summarizeHeatmap({
      period: '2026-11',
      daysInMonth: 30,
      today: '2026-12-18',
      totalLimitPaise: 0,
      records: [
        {
          id: 'tx_nov_1',
          data: makeEntry({
            monthKey: '2026-11',
            amountPaise: 250_000,
            occurredAt: new Date(2026, 10, 5, 12, 0, 0).toISOString(),
          }),
        },
      ],
    });
    expect(past.elapsedDays).toBe(30);
    expect(past.dailyLimitPaise).toBeNull();
    expect(past.days[4].status).toBe('within-limit'); // without daily limit, spend days are gold
    expect(past.overLimitCount).toBe(0);
    expect(past.noSpendCount).toBe(29);

    const future = summarizeHeatmap({
      period: '2027-01',
      daysInMonth: 31,
      today: '2026-12-18',
      totalLimitPaise: 3_100_000,
      records: [],
    });
    expect(future.elapsedDays).toBe(0);
    expect(future.noSpendCount).toBe(0);
    expect(future.noSpendRatePct).toBe(0);
    expect(future.currentNoSpendStreak).toBe(0);
    expect(future.bestNoSpendStreak).toBe(0);
    expect(future.days.every((d) => d.status === 'future')).toBe(true);
  });
});

describe('heatmap summary integration with SQLite cache and ledger', () => {
  let db: SQLiteDatabase;
  let cache: Cache;
  let ledger: Ledger;
  let seq = 0;

  beforeEach(() => {
    seq = 0;
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 18, 12, 0, 0));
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

  test('view(cache) populates heatmap from saved budgets and expenses', () => {
    const period = cache.period;
    const food = cache.list('categories').find((c) => c.data.kind === 'expense')!;
    const account = cache.list('accounts').find((a) => !a.data.isArchived)!;

    ledger.save(
      'budgets',
      { monthKey: period, categoryId: food.id, limitPaise: 3_100_000 }, // ₹1,000/day
      `${period}_${food.id}`,
    );

    ledger.save('transactions', {
      type: 'expense',
      amountPaise: 200_000, // ₹2,000 -> over daily limit on Dec 17
      accountId: account.id,
      toAccountId: null,
      categoryId: food.id,
      note: 'Groceries',
      occurredAt: new Date(2026, 11, 17, 12, 0, 0).toISOString(),
      monthKey: period,
      recurringId: null,
      deletedAt: null,
    });

    const summary = view(cache);
    expect(summary.heatmap.dailyLimitPaise).toBe(100_000);
    expect(summary.heatmap.overLimitCount).toBe(1);
    expect(summary.heatmap.noSpendCount).toBe(17);
    expect(summary.heatmap.currentNoSpendStreak).toBe(1);
    expect(summary.heatmap.bestNoSpendStreak).toBe(16);
    expect(summary.heatmap.days[16].status).toBe('over-limit');
    expect(summary.heatmap.days[17].status).toBe('no-spend');
  });
});
