import { localDate, type Entry } from './model';
import type { Cache } from './cache';
import { summarizeBurnRate } from './burnRate';
import { summarizeCashback } from './cashback';
import { summarizeCheckin } from './checkin';
import { summarizeHeatmap } from './heatmap';
import { summarizeImpulses } from './impulses';
import { summarizeIous } from './ious';
import { summarizeLiquidJars } from './liquidJars';
import { summarizeSpendable } from './spendable';
import { budgetHealth } from './spending';
import { summarizeWrapped } from './wrapped';

const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const inrPaise = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const money = (value: number) =>
  (Number.isInteger(value / 100) ? inrWhole : inrPaise).format(value / 100);
export function paise(input: string) {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!m) return NaN;
  const result = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(result) ? result : NaN;
}
export function shift(period: string, by: number) {
  const [year, m] = period.split('-').map(Number);
  return localDate(new Date(year, m - 1 + by, 1)).slice(0, 7);
}
export function entryView(cache: Cache) {
  const period = cache.period;
  const [year, m] = period.split('-').map(Number);
  const days = new Date(year, m, 0).getDate();
  const today = localDate();
  const current = period === today.slice(0, 7);
  const accounts = cache.list('accounts').sort((a, b) => a.data.sortOrder - b.data.sortOrder);
  const raw = cache.list('categories');
  const redirects = new Map(raw.map((c) => [c.id, c.data.redirect]));
  function resolve(id: string) {
    const start = id;
    const seen = new Set<string>([id]);
    for (let n = 0; n < raw.length; n++) {
      const target = redirects.get(id);
      if (!target) break;
      if (seen.has(target)) return start;
      seen.add(target);
      id = target;
    }
    return id;
  }
  // Redirects preserve old transaction references across months without rewriting history.
  const usage = new Map<string, number>();
  for (const row of raw) {
    const id = resolve(row.id);
    usage.set(id, (usage.get(id) ?? 0) + row.data.usageCount);
  }
  const categories = raw
    .filter((c) => !c.data.redirect)
    .map((c) => ({ ...c, data: { ...c.data, usageCount: usage.get(c.id) ?? 0 } }))
    .sort((a, b) => b.data.usageCount - a.data.usageCount);
  const rawNames = new Map(raw.map((row) => [row.id, row.data.name]));
  const categoryNames = new Map(categories.map(row => [row.id, row.data.name]));
  const accountNames = new Map(accounts.map(row => [row.id, row.data.name]));
  const category = (id: string | null) => {
    if (!id) return 'Transfer';
    const resolved = resolve(id);
    return categoryNames.get(resolved) ?? rawNames.get(resolved) ?? 'Transfer';
  };
  const account = (id: string | null) => (id === null ? undefined : accountNames.get(id)) ?? 'Archived';
  const records = cache
    .list('transactions')
    .filter((r) => !r.data.deletedAt)
    .sort((a, b) => b.data.occurredAt.localeCompare(a.data.occurredAt));
  const limits = new Map<string, number>(),
    spent = new Map<string, number>();
  let limit = 0;
  for (const { data: b } of cache.list('budgets')) {
    const id = resolve(b.categoryId);
    limits.set(id, (limits.get(id) ?? 0) + b.limitPaise);
    limit += b.limitPaise;
  }
  for (const { data: t } of records) {
    if (t.type === 'expense') {
      const id = resolve(t.categoryId!);
      spent.set(id, (spent.get(id) ?? 0) + t.amountPaise);
    }
  }
  const cashback = summarizeCashback(records, account, resolve, category);
  for (const [id, savedPaise] of cashback.byCategory) {
    spent.set(id, Math.max(0, (spent.get(id) ?? 0) - savedPaise));
  }
  const income = cashback.netIncomePaise;
  const expense = cashback.netExpensePaise;
  return {
    accounts, active: accounts.filter((a) => !a.data.isArchived), categories, category,
    account, records, spent, limits, expense, income, limit, resolve, current, period, days,
    today, cashback,
  };
}

export function recordsView(cache: Cache) {
  const entry = entryView(cache);
  const { today, current, days, limit, expense } = entry;
  const profile = cache.list('profile')[0]?.data;
  const streak =
    profile?.lastLogDate && Date.parse(today) - Date.parse(profile.lastLogDate) <= 86400000
      ? profile.streakCount
      : 0;
  const daysLeft = current ? Math.max(1, days - Number(today.slice(-2)) + 1) : 0;
  const safe = current && limit > 0 ? Math.floor((limit - expense) / daysLeft) : null;
  return { ...entry, streak, safe, spendable: summarizeSpendable(entry.accounts) };
}

function budgetBurnRate(entry: ReturnType<typeof entryView>) {
  const { period, days, today, limit, expense, categories, limits, spent } = entry;
  return summarizeBurnRate({
    period,
    daysInMonth: days,
    today,
    totalLimitPaise: limit,
    totalSpentPaise: expense,
    categories: categories
      .filter((c) => c.data.kind === 'expense' && (limits.get(c.id) ?? 0) > 0)
      .map((c) => ({
        id: c.id,
        name: c.data.name,
        limitPaise: limits.get(c.id) ?? 0,
        spentPaise: spent.get(c.id) ?? 0,
      })),
  });
}

export function budgetView(cache: Cache) {
  const entry = entryView(cache);
  return { ...entry, burnRate: budgetBurnRate(entry) };
}

export function recordsInsights(cache: Cache, entry: ReturnType<typeof recordsView>) {
  const { period, days, today, limit, expense, current, records, cashback } = entry;
  const safe = budgetHealth(
    limit,
    expense,
    current ? days - Number(today.slice(-2)) + 1 : days,
  ).safeToday;
  const ious = summarizeIous(cache);
  const impulses = summarizeImpulses(cache);
  const burnRate = budgetBurnRate(entry);
  const heatmap = summarizeHeatmap({
    period,
    daysInMonth: days,
    today,
    totalLimitPaise: limit,
    records,
    netExpenseById: cashback.byExpense,
  });
  const checkin = summarizeCheckin(cache);
  return { ...entry, safe, ious, impulses, burnRate, heatmap, checkin };
}

export function view(cache: Cache) {
  const insights = recordsInsights(cache, recordsView(cache));
  const { today, period, records, account, resolve, category } = insights;
  const liquidJars = summarizeLiquidJars(cache.list('goals'), today, insights.accounts);
  const prevRecords =
    typeof cache.transactionsFor === 'function' ? cache.transactionsFor(shift(period, -1)) : null;
  const wrapped = summarizeWrapped({
    period,
    today,
    records,
    previousRecords: prevRecords,
    account,
    resolve,
    category,
  });
  return { ...insights, liquidJars, wrapped };
}
export type Summary = ReturnType<typeof view>;
export function crossesLimit(s: Pick<Summary, 'resolve' | 'limits' | 'spent'>, t: Entry, old?: Entry) {
  if (t.type !== 'expense' || !t.categoryId) return false;
  const id = s.resolve(t.categoryId);
  const cap = s.limits.get(id),
    before = s.spent.get(id) ?? 0;
  const removed = old?.categoryId && s.resolve(old.categoryId) === id ? old.amountPaise : 0;
  return !!cap && before < cap && before - removed + t.amountPaise >= cap;
}
