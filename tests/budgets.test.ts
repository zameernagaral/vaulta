import {
  budgetHealthLabel,
  buildBudgetInsights,
  classifyBudgetHealth,
  computeBudgetOverview,
  computeQuickAdjustLimit,
  filterAndSortBudgets,
  suggestBudgetPresets,
} from '../src/services/budgets';
import { seeds } from '../src/services/model';
import { view } from '../src/services/summary';
import type { Cache } from '../src/services/cache';

function makeCache(
  extra: { kind: string; id: string; data: Record<string, unknown> }[] = [],
  period = '2026-12',
): Cache {
  const rows = [...seeds(1).map((r) => ({ ...r })), ...extra];
  return {
    uid: 'alice',
    period,
    ready: true,
    pendingIds: () => new Set(),
    list: (kind: string) => rows.filter((r) => r.kind === kind),
  } as unknown as Cache;
}

describe('budgets service', () => {
  test('classifyBudgetHealth and labels handle all 4 states', () => {
    expect(classifyBudgetHealth(0, 0)).toBe('unset');
    expect(classifyBudgetHealth(50_000, 100_000)).toBe('healthy');
    expect(classifyBudgetHealth(80_000, 100_000)).toBe('near');
    expect(classifyBudgetHealth(100_000, 100_000)).toBe('over');
    expect(classifyBudgetHealth(140_000, 100_000)).toBe('over');

    expect(budgetHealthLabel('healthy')).toBe('On track');
    expect(budgetHealthLabel('near')).toBe('Near limit');
    expect(budgetHealthLabel('over')).toBe('Over limit');
    expect(budgetHealthLabel('unset')).toBe('No limit');
  });

  test('suggestBudgetPresets returns sorted unique presets adapting to spend', () => {
    expect(suggestBudgetPresets(0)).toEqual([100_000, 250_000, 500_000, 1_000_000]);
    const presets = suggestBudgetPresets(320_000);
    expect(presets).toHaveLength(4);
    expect(presets[0]).toBeLessThan(presets[1]);
    expect(new Set(presets).size).toBe(4);
    expect(presets.some((p) => p >= 350_000)).toBe(true);
  });

  test('computeQuickAdjustLimit clamps to minimum ₹500', () => {
    expect(computeQuickAdjustLimit(200_000, 50_000)).toBe(250_000);
    expect(computeQuickAdjustLimit(200_000, -50_000)).toBe(150_000);
    expect(computeQuickAdjustLimit(60_000, -50_000)).toBe(50_000);
  });

  test('buildBudgetInsights, filterAndSortBudgets, and computeBudgetOverview prioritize alerts', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-16T12:00:00.000Z'));

    const cache = makeCache([
      { kind: 'budgets', id: '2026-12_category_0', data: { monthKey: '2026-12', categoryId: 'category_0', limitPaise: 300_000 } },
      { kind: 'budgets', id: '2026-12_category_1', data: { monthKey: '2026-12', categoryId: 'category_1', limitPaise: 500_000 } },
      { kind: 'budgets', id: '2026-12_category_2', data: { monthKey: '2026-12', categoryId: 'category_2', limitPaise: 400_000 } },
      {
        kind: 'transactions',
        id: 'tx_1',
        data: {
          type: 'expense',
          amountPaise: 360_000,
          accountId: 'account_0',
          categoryId: 'category_0',
          note: 'Groceries',
          occurredAt: '2026-12-10T10:00:00.000Z',
          deletedAt: null,
        },
      },
      {
        kind: 'transactions',
        id: 'tx_2',
        data: {
          type: 'expense',
          amountPaise: 430_000,
          accountId: 'account_0',
          categoryId: 'category_1',
          note: 'Metro',
          occurredAt: '2026-12-11T10:00:00.000Z',
          deletedAt: null,
        },
      },
      {
        kind: 'transactions',
        id: 'tx_3',
        data: {
          type: 'expense',
          amountPaise: 100_000,
          accountId: 'account_0',
          categoryId: 'category_2',
          note: 'Coffee',
          occurredAt: '2026-12-12T10:00:00.000Z',
          deletedAt: null,
        },
      },
    ]);

    const s = view(cache);
    const insights = buildBudgetInsights(s);
    const overview = computeBudgetOverview(s, insights);

    expect(overview.totalLimitPaise).toBe(1_200_000);
    expect(overview.totalSpentPaise).toBe(890_000);
    expect(overview.remainingPaise).toBe(310_000);
    expect(overview.budgetedCount).toBe(3);
    expect(overview.attentionCount).toBe(2);

    const sortedAll = filterAndSortBudgets(insights, 'all');
    expect(sortedAll[0].id).toBe('category_0'); // over limit first
    expect(sortedAll[0].health).toBe('over');
    expect(sortedAll[1].id).toBe('category_1'); // near limit second
    expect(sortedAll[1].health).toBe('near');
    expect(sortedAll[2].id).toBe('category_2'); // healthy third

    const activeOnly = filterAndSortBudgets(insights, 'active');
    expect(activeOnly).toHaveLength(3);

    const attentionOnly = filterAndSortBudgets(insights, 'attention');
    expect(attentionOnly.map((i) => i.id)).toEqual(['category_0', 'category_1']);

    jest.useRealTimers();
  });
});
