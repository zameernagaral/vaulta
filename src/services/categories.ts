import type { Data } from './model';
import type { Summary } from './summary';

export type CategoryThemeId = 'gold' | 'amber' | 'emerald' | 'cobalt' | 'coral' | 'titanium';

export type CategoryIconId =
  | 'food'
  | 'coffee'
  | 'groceries'
  | 'transport'
  | 'bills'
  | 'shopping'
  | 'health'
  | 'entertainment'
  | 'subscriptions'
  | 'travel'
  | 'gifts'
  | 'salary'
  | 'cashback'
  | 'tag';

export type CategorySort = 'usage' | 'month' | 'name';

export type CategoryThemeSpec = {
  id: CategoryThemeId;
  label: string;
  accentDark: string;
  accentLight: string;
  rimStops: readonly [string, string, string, string];
  faceStops: readonly [string, string, string, string];
  glyphColor: string;
};

export const CATEGORY_THEMES: readonly CategoryThemeSpec[] = [
  {
    id: 'gold',
    label: 'Brushed Gold',
    accentDark: '#E8C574',
    accentLight: '#8A6314',
    rimStops: ['#6B4610', '#F8DF95', '#8C5D18', '#E5BF69'],
    faceStops: ['#FFF3C4', '#E8C574', '#F6D889', '#B98229'],
    glyphColor: '#2B1B04',
  },
  {
    id: 'amber',
    label: 'Warm Amber',
    accentDark: '#FFB85C',
    accentLight: '#9A4E00',
    rimStops: ['#6D3408', '#FFD492', '#8B4510', '#F0A444'],
    faceStops: ['#FFE7BF', '#F8B456', '#FFC878', '#B86212'],
    glyphColor: '#2A1202',
  },
  {
    id: 'emerald',
    label: 'Vault Mint',
    accentDark: '#6FE0B0',
    accentLight: '#146B49',
    rimStops: ['#124B36', '#9AF0CA', '#1D6A4E', '#57C999'],
    faceStops: ['#D6FCEB', '#67D4A6', '#8EE8C1', '#217E5A'],
    glyphColor: '#07271B',
  },
  {
    id: 'cobalt',
    label: 'Steel Cobalt',
    accentDark: '#82B6FF',
    accentLight: '#1E5299',
    rimStops: ['#18345C', '#B6D5FF', '#284E82', '#6CA4F2'],
    faceStops: ['#DFEEFF', '#78AFFA', '#9FC7FF', '#2B5B9C'],
    glyphColor: '#091A33',
  },
  {
    id: 'coral',
    label: 'Rose Coral',
    accentDark: '#FF958C',
    accentLight: '#A8322C',
    rimStops: ['#6E211D', '#FFC1BB', '#8F312B', '#F0837A'],
    faceStops: ['#FFE0DD', '#F68D84', '#FFABA4', '#B23E37'],
    glyphColor: '#2E0A08',
  },
  {
    id: 'titanium',
    label: 'Titanium',
    accentDark: '#C2CBD8',
    accentLight: '#495362',
    rimStops: ['#2B3340', '#D7DFEB', '#434E5F', '#9BA6B8'],
    faceStops: ['#EFF3F9', '#A8B3C4', '#CBD4E2', '#5A6678'],
    glyphColor: '#121822',
  },
] as const;

export const CATEGORY_ICONS: readonly { id: CategoryIconId; label: string }[] = [
  { id: 'food', label: 'Dining' },
  { id: 'coffee', label: 'Snacks' },
  { id: 'groceries', label: 'Groceries' },
  { id: 'transport', label: 'Transport' },
  { id: 'bills', label: 'Bills' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'health', label: 'Health' },
  { id: 'entertainment', label: 'Fun' },
  { id: 'subscriptions', label: 'Subs' },
  { id: 'travel', label: 'Travel' },
  { id: 'gifts', label: 'Gifts' },
  { id: 'salary', label: 'Income' },
  { id: 'cashback', label: 'Rewards' },
  { id: 'tag', label: 'General' },
] as const;

export type CategoryTemplate = {
  name: string;
  kind: 'expense' | 'income';
  icon: CategoryIconId;
  color: CategoryThemeId;
};

export const CATEGORY_TEMPLATES: readonly CategoryTemplate[] = [
  { name: 'Rent', kind: 'expense', icon: 'bills', color: 'cobalt' },
  { name: 'Gym & Fitness', kind: 'expense', icon: 'health', color: 'emerald' },
  { name: 'Coffee', kind: 'expense', icon: 'coffee', color: 'amber' },
  { name: 'Education', kind: 'expense', icon: 'subscriptions', color: 'gold' },
  { name: 'Pets', kind: 'expense', icon: 'gifts', color: 'coral' },
  { name: 'Home Care', kind: 'expense', icon: 'shopping', color: 'titanium' },
  { name: 'Bonus', kind: 'income', icon: 'cashback', color: 'gold' },
  { name: 'Side Hustle', kind: 'income', icon: 'salary', color: 'emerald' },
  { name: 'Rental Income', kind: 'income', icon: 'bills', color: 'cobalt' },
  { name: 'Gifts Received', kind: 'income', icon: 'gifts', color: 'amber' },
] as const;

const THEME_BY_ID = new Map<string, CategoryThemeSpec>(CATEGORY_THEMES.map((t) => [t.id, t]));
const ICON_IDS = new Set<string>(CATEGORY_ICONS.map((i) => i.id));

const DEFAULT_VISUAL_BY_NAME: Record<string, { icon: CategoryIconId; color: CategoryThemeId }> = {
  'food & dining': { icon: 'food', color: 'amber' },
  'snacks & tea': { icon: 'coffee', color: 'gold' },
  groceries: { icon: 'groceries', color: 'emerald' },
  'transport & fuel': { icon: 'transport', color: 'cobalt' },
  'bills & recharge': { icon: 'bills', color: 'amber' },
  shopping: { icon: 'shopping', color: 'coral' },
  'health & pharmacy': { icon: 'health', color: 'coral' },
  entertainment: { icon: 'entertainment', color: 'cobalt' },
  subscriptions: { icon: 'subscriptions', color: 'titanium' },
  travel: { icon: 'travel', color: 'emerald' },
  'gifts & family': { icon: 'gifts', color: 'gold' },
  'other expense': { icon: 'tag', color: 'titanium' },
  salary: { icon: 'salary', color: 'gold' },
  freelance: { icon: 'salary', color: 'emerald' },
  'refund & cashback': { icon: 'cashback', color: 'amber' },
  'dividends & interest': { icon: 'cashback', color: 'cobalt' },
  'other income': { icon: 'tag', color: 'titanium' },
};

export function normalizeCategoryTheme(color?: string | null): CategoryThemeId {
  if (color && THEME_BY_ID.has(color)) return color as CategoryThemeId;
  return 'gold';
}

export function normalizeCategoryIcon(icon?: string | null): CategoryIconId {
  if (icon && ICON_IDS.has(icon)) return icon as CategoryIconId;
  return 'tag';
}

export function getCategoryTheme(id: CategoryThemeId): CategoryThemeSpec {
  return THEME_BY_ID.get(id) ?? CATEGORY_THEMES[0];
}

export function resolveCategoryVisual(
  cat: Pick<Data<'categories'>, 'name' | 'kind' | 'icon' | 'color'>,
): { icon: CategoryIconId; theme: CategoryThemeSpec } {
  const inferred = DEFAULT_VISUAL_BY_NAME[cat.name.trim().toLowerCase()];
  const hasExplicitIcon = ICON_IDS.has(cat.icon);
  const hasExplicitTheme = THEME_BY_ID.has(cat.color);
  const icon: CategoryIconId = hasExplicitIcon
    ? (cat.icon as CategoryIconId)
    : inferred?.icon ?? (cat.kind === 'income' ? 'salary' : 'tag');
  const themeId: CategoryThemeId = hasExplicitTheme
    ? (cat.color as CategoryThemeId)
    : inferred?.color ?? (cat.kind === 'income' ? 'gold' : 'titanium');
  return { icon, theme: getCategoryTheme(themeId) };
}

export type CategoryInsight = {
  id: string;
  data: Data<'categories'>;
  icon: CategoryIconId;
  theme: CategoryThemeSpec;
  monthTotalPaise: number;
  monthCount: number;
  budgetLimitPaise: number;
  budgetPct: number | null;
  sharePct: number;
  isTopUsed: boolean;
};

export type CategoryHubSummary = {
  kind: 'expense' | 'income';
  items: CategoryInsight[];
  totalCategories: number;
  customCount: number;
  activeThisMonthCount: number;
  monthTotalPaise: number;
  topCategory: CategoryInsight | null;
  distribution: { id: string; name: string; sharePct: number; theme: CategoryThemeSpec }[];
  availableTemplates: CategoryTemplate[];
};

export function summarizeCategories(
  s: Pick<Summary, 'categories' | 'records' | 'spent' | 'limits' | 'resolve'>,
  kind: 'expense' | 'income',
): CategoryHubSummary {
  const ofKind = s.categories.filter((c) => c.data.kind === kind);
  const monthCounts = new Map<string, number>();
  const incomeTotals = new Map<string, number>();

  const liveExpenses = new Map<string, number>();
  for (const { id, data: t } of s.records) {
    if (!t.deletedAt && t.type === 'expense') liveExpenses.set(id, t.amountPaise);
  }
  const appliedByExpense = new Map<string, number>();

  for (const { data: t } of s.records) {
    if (t.deletedAt || !t.categoryId) continue;
    const resolvedId = s.resolve(t.categoryId);
    if (kind === 'expense' && t.type === 'expense') {
      monthCounts.set(resolvedId, (monthCounts.get(resolvedId) ?? 0) + 1);
    } else if (kind === 'income' && t.type === 'income') {
      const expenseCap = t.linkedExpenseId ? liveExpenses.get(t.linkedExpenseId) : undefined;
      if (expenseCap === undefined) {
        // Regular income or orphaned cashback whose linked expense was deleted.
        monthCounts.set(resolvedId, (monthCounts.get(resolvedId) ?? 0) + 1);
        incomeTotals.set(resolvedId, (incomeTotals.get(resolvedId) ?? 0) + t.amountPaise);
      } else {
        const used = appliedByExpense.get(t.linkedExpenseId!) ?? 0;
        const applied = Math.min(t.amountPaise, Math.max(0, expenseCap - used));
        appliedByExpense.set(t.linkedExpenseId!, used + applied);
        const excess = t.amountPaise - applied;
        if (excess > 0) {
          monthCounts.set(resolvedId, (monthCounts.get(resolvedId) ?? 0) + 1);
          incomeTotals.set(resolvedId, (incomeTotals.get(resolvedId) ?? 0) + excess);
        }
      }
    }
  }

  let monthTotalPaise = 0;
  const rawItems = ofKind.map((row) => {
    const monthAmount =
      kind === 'expense' ? (s.spent.get(row.id) ?? 0) : (incomeTotals.get(row.id) ?? 0);
    monthTotalPaise += monthAmount;
    const budgetLimitPaise = kind === 'expense' ? (s.limits.get(row.id) ?? 0) : 0;
    const budgetPct =
      budgetLimitPaise > 0 ? Math.round((monthAmount / budgetLimitPaise) * 100) : null;
    const visual = resolveCategoryVisual(row.data);
    return {
      id: row.id,
      data: row.data,
      icon: visual.icon,
      theme: visual.theme,
      monthTotalPaise: monthAmount,
      monthCount: monthCounts.get(row.id) ?? 0,
      budgetLimitPaise,
      budgetPct,
      sharePct: 0,
      isTopUsed: false,
    };
  });

  const topUsageIds = new Set(
    [...rawItems]
      .filter((item) => item.data.usageCount > 0)
      .sort((a, b) => b.data.usageCount - a.data.usageCount)
      .slice(0, 3)
      .map((item) => item.id),
  );

  const items: CategoryInsight[] = rawItems.map((item) => ({
    ...item,
    sharePct: monthTotalPaise > 0 ? Math.round((item.monthTotalPaise / monthTotalPaise) * 100) : 0,
    isTopUsed: topUsageIds.has(item.id),
  }));

  const byMonthDesc = [...items].sort(
    (a, b) => b.monthTotalPaise - a.monthTotalPaise || b.data.usageCount - a.data.usageCount,
  );
  const topCategory =
    byMonthDesc.find((i) => i.monthTotalPaise > 0) ??
    [...items].sort((a, b) => b.data.usageCount - a.data.usageCount)[0] ??
    null;

  const distribution = byMonthDesc
    .filter((i) => i.monthTotalPaise > 0)
    .slice(0, 4)
    .map((i) => ({
      id: i.id,
      name: i.data.name,
      sharePct: Math.max(4, i.sharePct),
      theme: i.theme,
    }));

  const existingNames = new Set(ofKind.map((c) => c.data.name.trim().toLowerCase()));
  const availableTemplates = CATEGORY_TEMPLATES.filter(
    (t) => t.kind === kind && !existingNames.has(t.name.toLowerCase()),
  );

  return {
    kind,
    items,
    totalCategories: items.length,
    customCount: items.filter((i) => !i.data.isSystem).length,
    activeThisMonthCount: items.filter((i) => i.monthCount > 0 || i.monthTotalPaise > 0).length,
    monthTotalPaise,
    topCategory,
    distribution,
    availableTemplates,
  };
}

export function filterAndSortCategories(
  items: readonly CategoryInsight[],
  query: string,
  sort: CategorySort,
): CategoryInsight[] {
  const q = query.trim().toLowerCase();
  const filtered = q ? items.filter((i) => i.data.name.toLowerCase().includes(q)) : [...items];
  filtered.sort((a, b) => {
    if (sort === 'month') {
      return (
        b.monthTotalPaise - a.monthTotalPaise ||
        b.monthCount - a.monthCount ||
        a.data.name.localeCompare(b.data.name)
      );
    }
    if (sort === 'name') {
      return a.data.name.localeCompare(b.data.name);
    }
    return (
      b.data.usageCount - a.data.usageCount ||
      b.monthTotalPaise - a.monthTotalPaise ||
      a.data.name.localeCompare(b.data.name)
    );
  });
  return filtered;
}
