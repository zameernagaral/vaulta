import {
  buildAnalysisSnapshot,
  formatFlowDate,
  formatFlowDayNumber,
} from '../src/services/analysis';
import type { Cache } from '../src/services/cache';
import { seeds } from '../src/services/model';
import { view } from '../src/services/summary';

type SeedRow = { kind: string; id: string; data: Record<string, unknown> };

function makeSummary(extra: SeedRow[] = [], period = '2026-12') {
  const rows: SeedRow[] = [...(seeds(1) as unknown as SeedRow[]), ...extra];
  const cache = {
    uid: 'alice',
    period,
    ready: true,
    pendingIds: () => new Set<string>(),
    list: (kind: string) => rows.filter((r) => r.kind === kind),
  } as unknown as Cache;
  return view(cache);
}

describe('analysis service', () => {
  it('formats ISO flow dates into friendly short labels', () => {
    expect(formatFlowDate('2026-12-04')).toBe('4 Dec');
    expect(formatFlowDate('2026-01-19')).toBe('19 Jan');
    expect(formatFlowDayNumber('2026-12-04')).toBe('4');
  });

  it('returns quiet-month snapshot when no entries exist', () => {
    const s = makeSummary();
    const snap = buildAnalysisSnapshot(s, 'Expense Overview');
    expect(snap.rows).toHaveLength(0);
    expect(snap.leaks).toHaveLength(0);
    expect(snap.badgeLabel).toBe('QUIET MONTH');
    expect(snap.tone).toBe('secondary');
    expect(snap.headline).toContain('2026-12');
  });

  it('computes net-spend categories, savings rate, budget flags, and top 3 leaks', () => {
    const s = makeSummary([
      {
        kind: 'budgets',
        id: 'b_food',
        data: { categoryId: 'category_0', limitPaise: 50000, monthKey: '2026-12' },
      },
      {
        kind: 'transactions',
        id: 'inc_sal',
        data: {
          type: 'income',
          amountPaise: 500000,
          accountId: 'account_0',
          toAccountId: null,
          categoryId: 'category_8',
          note: 'Salary',
          occurredAt: '2026-12-01T10:00:00.000Z',
          monthKey: '2026-12',
          recurringId: null,
          deletedAt: null,
        },
      },
      {
        kind: 'transactions',
        id: 'exp_food',
        data: {
          type: 'expense',
          amountPaise: 60000,
          accountId: 'account_2',
          toAccountId: null,
          categoryId: 'category_0',
          note: 'Dinner',
          occurredAt: '2026-12-05T13:00:00.000Z',
          monthKey: '2026-12',
          recurringId: null,
          deletedAt: null,
        },
      },
      {
        kind: 'transactions',
        id: 'exp_snacks',
        data: {
          type: 'expense',
          amountPaise: 40000,
          accountId: 'account_2',
          toAccountId: null,
          categoryId: 'category_1',
          note: 'Tea',
          occurredAt: '2026-12-06T10:00:00.000Z',
          monthKey: '2026-12',
          recurringId: null,
          deletedAt: null,
        },
      },
    ]);

    const expSnap = buildAnalysisSnapshot(s, 'Expense Overview');
    expect(expSnap.totalPaise).toBe(100000);
    expect(expSnap.netFlowPaise).toBe(400000);
    expect(expSnap.savingsRatePct).toBe(80);
    expect(expSnap.rows[0].label).toBe('Food & Dining');
    expect(expSnap.rows[0].overBudget).toBe(true);
    expect(expSnap.rows[0].sharePct).toBeCloseTo(60, 1);
    expect(expSnap.leaks).toHaveLength(2);
    expect(expSnap.leaks[0].rank).toBe(1);
    expect(expSnap.leaks[0].overBudget).toBe(true);

    const flowSnap = buildAnalysisSnapshot(s, 'Expense Flow');
    expect(flowSnap.rows).toHaveLength(2);
    expect(flowSnap.peakRow?.amountPaise).toBe(60000);
    expect(flowSnap.headline).toContain('Peak spend');

    const accSnap = buildAnalysisSnapshot(s, 'Account Analysis');
    expect(accSnap.badgeLabel).toBe('NET POSITIVE');
    expect(accSnap.tone).toBe('champagne');
    expect(accSnap.rows.some((r) => r.amountPaise === -100000)).toBe(true);
  });
});
