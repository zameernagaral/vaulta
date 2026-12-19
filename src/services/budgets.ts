import type { PaceItem } from './burnRate';
import { resolveCategoryVisual, type CategoryIconId, type CategoryThemeSpec } from './categories';
import type { budgetView } from './summary';

export type BudgetHealth = 'healthy' | 'near' | 'over' | 'unset';
export type BudgetFilter = 'all' | 'active' | 'attention';

export interface BudgetRecentTx {
  id: string;
  title: string;
  amountPaise: number;
  occurredAt: string;
}

export interface BudgetInsight {
  id: string;
  name: string;
  icon: CategoryIconId;
  theme: CategoryThemeSpec;
  limitPaise: number;
  spentPaise: number;
  remainingPaise: number;
  overPaise: number;
  usedPct: number;
  health: BudgetHealth;
  healthLabel: string;
  dailySafePaise: number;
  cashbackSavedPaise: number;
  pace: PaceItem | null;
  txCount: number;
  recentTxs: BudgetRecentTx[];
}

export interface BudgetOverview {
  totalLimitPaise: number;
  totalSpentPaise: number;
  remainingPaise: number;
  overPaise: number;
  usedPct: number;
  health: BudgetHealth;
  healthLabel: string;
  daysLeft: number;
  dailySafePaise: number;
  budgetedCount: number;
  attentionCount: number;
  unsetCount: number;
  totalCount: number;
}

export function classifyBudgetHealth(spentPaise: number, limitPaise: number): BudgetHealth {
  if (limitPaise <= 0) return 'unset';
  const pct = (spentPaise / limitPaise) * 100;
  if (pct >= 100) return 'over';
  if (pct >= 80) return 'near';
  return 'healthy';
}

export function budgetHealthLabel(health: BudgetHealth): string {
  switch (health) {
    case 'over':
      return 'Over limit';
    case 'near':
      return 'Near limit';
    case 'healthy':
      return 'On track';
    case 'unset':
      return 'No limit';
  }
}

export function computeDaysLeft(s: ReturnType<typeof budgetView>): number {
  const clock = s.burnRate.clock;
  if (clock.daysRemaining > 0) return clock.daysRemaining;
  return s.current ? 1 : Math.max(1, s.days);
}

export function suggestBudgetPresets(spentPaise: number): number[] {
  const base = [100_000, 250_000, 500_000, 1_000_000];
  if (spentPaise <= 0) return base;
  const step = spentPaise >= 500_000 ? 100_000 : 50_000;
  const nextCeil = Math.ceil((spentPaise * 1.15) / step) * step;
  const rounded = Math.max(50_000, nextCeil);
  const candidates = [rounded, Math.round((rounded * 1.5) / step) * step, ...base];
  const unique: number[] = [];
  for (const val of candidates) {
    if (val > 0 && !unique.includes(val)) unique.push(val);
    if (unique.length === 4) break;
  }
  return unique.sort((a, b) => a - b);
}

export function computeQuickAdjustLimit(currentLimitPaise: number, deltaPaise: number): number {
  return Math.max(50_000, currentLimitPaise + deltaPaise);
}

export function buildBudgetInsights(s: ReturnType<typeof budgetView>): BudgetInsight[] {
  const daysLeft = computeDaysLeft(s);
  const paceByCategory = new Map(s.burnRate.categories.map((p) => [p.id, p]));
  const recentByCategory = new Map<string, BudgetRecentTx[]>();
  const countByCategory = new Map<string, number>();

  for (const r of s.records) {
    if (r.data.type !== 'expense' || !r.data.categoryId) continue;
    const catId = s.resolve(r.data.categoryId);
    countByCategory.set(catId, (countByCategory.get(catId) ?? 0) + 1);
    const list = recentByCategory.get(catId) ?? [];
    if (list.length < 4) {
      const net = s.cashback.byExpense.get(r.id)?.netPaise ?? r.data.amountPaise;
      list.push({
        id: r.id,
        title: r.data.note.trim() || s.account(r.data.accountId),
        amountPaise: net,
        occurredAt: r.data.occurredAt,
      });
      recentByCategory.set(catId, list);
    }
  }

  return s.categories
    .filter((c) => c.data.kind === 'expense')
    .map((c) => {
      const limitPaise = s.limits.get(c.id) ?? 0;
      const spentPaise = s.spent.get(c.id) ?? 0;
      const remainingPaise = Math.max(0, limitPaise - spentPaise);
      const overPaise = Math.max(0, spentPaise - limitPaise);
      const usedPct = limitPaise > 0 ? Math.round((spentPaise / limitPaise) * 100) : 0;
      const health = classifyBudgetHealth(spentPaise, limitPaise);
      const visual = resolveCategoryVisual(c.data);
      return {
        id: c.id,
        name: c.data.name,
        icon: visual.icon,
        theme: visual.theme,
        limitPaise,
        spentPaise,
        remainingPaise,
        overPaise,
        usedPct,
        health,
        healthLabel: budgetHealthLabel(health),
        dailySafePaise: limitPaise > 0 ? Math.floor(remainingPaise / daysLeft) : 0,
        cashbackSavedPaise: s.cashback.byCategory.get(c.id) ?? 0,
        pace: paceByCategory.get(c.id) ?? null,
        txCount: countByCategory.get(c.id) ?? 0,
        recentTxs: recentByCategory.get(c.id) ?? [],
      };
    });
}

const HEALTH_PRIORITY: Record<BudgetHealth, number> = {
  over: 0,
  near: 1,
  healthy: 2,
  unset: 3,
};

export function filterAndSortBudgets(
  insights: BudgetInsight[],
  filter: BudgetFilter,
): BudgetInsight[] {
  const filtered = insights.filter((item) => {
    if (filter === 'active') return item.limitPaise > 0;
    if (filter === 'attention') {
      return (
        item.health === 'over' ||
        item.health === 'near' ||
        item.pace?.status === 'over' ||
        item.pace?.status === 'critical' ||
        item.pace?.status === 'fast'
      );
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    const pDiff = HEALTH_PRIORITY[a.health] - HEALTH_PRIORITY[b.health];
    if (pDiff !== 0) return pDiff;
    if (a.health !== 'unset') {
      const pctDiff = b.usedPct - a.usedPct;
      if (pctDiff !== 0) return pctDiff;
    }
    const spentDiff = b.spentPaise - a.spentPaise;
    if (spentDiff !== 0) return spentDiff;
    return a.name.localeCompare(b.name);
  });
}

export function computeBudgetOverview(s: ReturnType<typeof budgetView>, insights: BudgetInsight[]): BudgetOverview {
  const daysLeft = computeDaysLeft(s);
  const totalLimitPaise = s.limit;
  const totalSpentPaise = s.expense;
  const remainingPaise = Math.max(0, totalLimitPaise - totalSpentPaise);
  const overPaise = Math.max(0, totalSpentPaise - totalLimitPaise);
  const usedPct = totalLimitPaise > 0 ? Math.round((totalSpentPaise / totalLimitPaise) * 100) : 0;
  const health = classifyBudgetHealth(totalSpentPaise, totalLimitPaise);

  let budgetedCount = 0;
  let attentionCount = 0;
  let unsetCount = 0;
  for (const item of insights) {
    if (item.limitPaise > 0) budgetedCount += 1;
    else unsetCount += 1;
    if (
      item.health === 'over' ||
      item.health === 'near' ||
      item.pace?.status === 'over' ||
      item.pace?.status === 'critical' ||
      item.pace?.status === 'fast'
    ) {
      attentionCount += 1;
    }
  }

  return {
    totalLimitPaise,
    totalSpentPaise,
    remainingPaise,
    overPaise,
    usedPct,
    health,
    healthLabel: budgetHealthLabel(health),
    daysLeft,
    dailySafePaise: totalLimitPaise > 0 ? Math.floor(remainingPaise / daysLeft) : 0,
    budgetedCount,
    attentionCount,
    unsetCount,
    totalCount: insights.length,
  };
}
