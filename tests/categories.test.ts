import {
  CATEGORY_ICONS,
  CATEGORY_THEMES,
  filterAndSortCategories,
  normalizeCategoryIcon,
  normalizeCategoryTheme,
  resolveCategoryVisual,
  summarizeCategories,
} from '../src/services/categories';
import { seeds } from '../src/services/model';
import { view } from '../src/services/summary';

function makeMockCache(extra: { kind: string; id: string; data: any }[] = []) {
  const rows = [...seeds(1), ...extra];
  return {
    uid: 'alice',
    period: '2026-12',
    ready: true,
    pendingIds: () => new Set<string>(),
    list: (kind: string) => rows.filter((r) => r.kind === kind),
    transactionsFor: () => [],
  } as any;
}

test('resolveCategoryVisual infers icons and themes for legacy seeded categories', () => {
  const food = resolveCategoryVisual({
    name: 'Food & Dining',
    kind: 'expense',
    icon: 'sell',
    color: 'metal',
  });
  expect(food.icon).toBe('food');
  expect(food.theme.id).toBe('amber');

  const salary = resolveCategoryVisual({
    name: 'Salary',
    kind: 'income',
    icon: 'sell',
    color: 'metal',
  });
  expect(salary.icon).toBe('salary');
  expect(salary.theme.id).toBe('gold');

  const custom = resolveCategoryVisual({
    name: 'My Custom',
    kind: 'expense',
    icon: 'health',
    color: 'emerald',
  });
  expect(custom.icon).toBe('health');
  expect(custom.theme.id).toBe('emerald');
});

test('normalize helpers fall back cleanly on unknown values', () => {
  expect(normalizeCategoryIcon('travel')).toBe('travel');
  expect(normalizeCategoryIcon('unknown')).toBe('tag');
  expect(normalizeCategoryTheme('cobalt')).toBe('cobalt');
  expect(normalizeCategoryTheme('unknown')).toBe('gold');
  expect(CATEGORY_ICONS.length).toBeGreaterThanOrEqual(12);
  expect(CATEGORY_THEMES.length).toBe(6);
});

test('summarizeCategories computes expense totals, budgets, shares, and templates', () => {
  const cache = makeMockCache([
    {
      kind: 'categories',
      id: 'cat_rent',
      data: {
        name: 'Rent',
        kind: 'expense',
        icon: 'bills',
        color: 'cobalt',
        usageCount: 5,
        isSystem: false,
      },
    },
    {
      kind: 'transactions',
      id: 'tx_1',
      data: {
        type: 'expense',
        amountPaise: 50000,
        accountId: 'account_0',
        toAccountId: null,
        categoryId: 'category_0',
        note: 'Lunch',
        occurredAt: '2026-12-05T12:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
    {
      kind: 'transactions',
      id: 'tx_2',
      data: {
        type: 'expense',
        amountPaise: 150000,
        accountId: 'account_0',
        toAccountId: null,
        categoryId: 'cat_rent',
        note: 'Dec rent',
        occurredAt: '2026-12-02T12:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
    {
      kind: 'budgets',
      id: '2026-12_category_0',
      data: {
        monthKey: '2026-12',
        categoryId: 'category_0',
        limitPaise: 100000,
      },
    },
  ]);

  const summary = view(cache);
  const hub = summarizeCategories(summary, 'expense');

  expect(hub.monthTotalPaise).toBe(200000);
  expect(hub.customCount).toBe(1);
  expect(hub.activeThisMonthCount).toBe(2);
  expect(hub.topCategory?.id).toBe('cat_rent');
  // Rent already exists so it should not appear in availableTemplates
  expect(hub.availableTemplates.some((t) => t.name === 'Rent')).toBe(false);
  expect(hub.availableTemplates.some((t) => t.name === 'Gym & Fitness')).toBe(true);

  const food = hub.items.find((i) => i.id === 'category_0')!;
  expect(food.monthTotalPaise).toBe(50000);
  expect(food.monthCount).toBe(1);
  expect(food.budgetPct).toBe(50);
  expect(food.sharePct).toBe(25);
});

test('filterAndSortCategories supports search and sort modes', () => {
  const summary = view(
    makeMockCache([
      {
        kind: 'transactions',
        id: 'tx_food',
        data: {
          type: 'expense',
          amountPaise: 80000,
          accountId: 'account_0',
          toAccountId: null,
          categoryId: 'category_0',
          note: 'Dinner',
          occurredAt: '2026-12-05T12:00:00.000Z',
          monthKey: '2026-12',
          recurringId: null,
          deletedAt: null,
        },
      },
    ]),
  );
  const hub = summarizeCategories(summary, 'expense');

  const searched = filterAndSortCategories(hub.items, 'grocer', 'usage');
  expect(searched.map((i) => i.data.name)).toEqual(['Groceries']);

  const byMonth = filterAndSortCategories(hub.items, '', 'month');
  expect(byMonth[0].data.name).toBe('Food & Dining');

  const byName = filterAndSortCategories(hub.items, '', 'name');
  expect(byName[0].data.name).toBe('Bills & Recharge');
});
