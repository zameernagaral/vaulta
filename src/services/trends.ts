import type { Data, Entry } from './model';

export type TrendWindow = 3 | 6 | 12;

export type MonthTrendPoint = {
  period: string;
  incomePaise: number;
  expensePaise: number;
  netPaise: number;
  netWorthPaise: number;
};

export type CategoryDrift = {
  categoryId: string;
  name: string;
  currentPaise: number;
  averagePriorPaise: number;
  deltaPaise: number;
  deltaPct: number;
};

export type MultiMonthTrends = {
  window: TrendWindow;
  points: MonthTrendPoint[];
  currentNetWorthPaise: number;
  netWorthChangePaise: number;
  averageExpensePaise: number;
  averageIncomePaise: number;
  drifts: CategoryDrift[];
};

function shiftPeriod(period: string, delta: number): string {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Builds 3M / 6M / 12M Income vs. Expense trends, Net Worth curve, and category drift alerts. */
export function buildMultiMonthTrends(
  transactions: readonly { id: string; data: Entry }[],
  accounts: readonly { id: string; data: Data<'accounts'> }[],
  endPeriod: string,
  window: TrendWindow,
  categoryName: (id: string | null) => string,
  resolveCategory: (id: string) => string = (id) => id,
): MultiMonthTrends {
  const periods = Array.from({ length: window }, (_, i) => shiftPeriod(endPeriod, -(window - 1 - i)));
  const periodSet = new Set(periods);
  const totals = new Map<string, { inc: number; exp: number }>(
    periods.map((p) => [p, { inc: 0, exp: 0 }]),
  );

  const currentCat = new Map<string, number>();
  const priorCat = new Map<string, number>();

  const activeTxs = transactions.filter(({ data: t }) => !t.deletedAt && periodSet.has(t.monthKey));
  const expenseById = new Map<string, Entry>();
  for (const row of activeTxs) {
    if (row.data.type === 'expense') expenseById.set(row.id, row.data);
  }
  const cashbackUsedByExpense = new Map<string, number>();

  for (const { data: t } of activeTxs) {
    const bucket = totals.get(t.monthKey)!;
    if (t.type === 'income') {
      if (t.linkedExpenseId && expenseById.has(t.linkedExpenseId)) {
        const exp = expenseById.get(t.linkedExpenseId)!;
        const already = cashbackUsedByExpense.get(t.linkedExpenseId) ?? 0;
        const applied = Math.min(t.amountPaise, Math.max(0, exp.amountPaise - already));
        cashbackUsedByExpense.set(t.linkedExpenseId, already + applied);
        const excess = t.amountPaise - applied;
        if (excess > 0) bucket.inc += excess;
        const expBucket = totals.get(exp.monthKey);
        if (expBucket && applied > 0) {
          expBucket.exp = Math.max(0, expBucket.exp - applied);
          if (exp.categoryId) {
            const cid = resolveCategory(exp.categoryId);
            const targetMap = exp.monthKey === endPeriod ? currentCat : priorCat;
            targetMap.set(cid, Math.max(0, (targetMap.get(cid) ?? 0) - applied));
          }
        }
      } else {
        bucket.inc += t.amountPaise;
      }
    } else if (t.type === 'expense') {
      bucket.exp += t.amountPaise;
      if (t.categoryId) {
        const cid = resolveCategory(t.categoryId);
        if (t.monthKey === endPeriod) {
          currentCat.set(cid, (currentCat.get(cid) ?? 0) + t.amountPaise);
        } else {
          priorCat.set(cid, (priorCat.get(cid) ?? 0) + t.amountPaise);
        }
      }
    }
  }

  const currentNetWorthPaise = accounts
    .filter((a) => !a.data.isArchived)
    .reduce((sum, a) => sum + a.data.balance, 0);

  // Walk backward from current net worth to reconstruct monthly net-worth curve.
  const reversed = [...periods].reverse();
  const worthByPeriod = new Map<string, number>();
  let running = currentNetWorthPaise;
  for (const p of reversed) {
    worthByPeriod.set(p, running);
    const { inc, exp } = totals.get(p)!;
    running -= inc - exp;
  }

  const points: MonthTrendPoint[] = periods.map((p) => {
    const { inc, exp } = totals.get(p)!;
    return {
      period: p,
      incomePaise: inc,
      expensePaise: exp,
      netPaise: inc - exp,
      netWorthPaise: worthByPeriod.get(p) ?? currentNetWorthPaise,
    };
  });

  const priorCount = Math.max(1, window - 1);
  const drifts: CategoryDrift[] = [];
  for (const [cid, cur] of currentCat) {
    const avgPrior = Math.round((priorCat.get(cid) ?? 0) / priorCount);
    if (avgPrior <= 0) continue;
    const deltaPaise = cur - avgPrior;
    const deltaPct = Math.round((deltaPaise / avgPrior) * 100);
    if (deltaPct >= 15) {
      drifts.push({
        categoryId: cid,
        name: categoryName(cid),
        currentPaise: cur,
        averagePriorPaise: avgPrior,
        deltaPaise,
        deltaPct,
      });
    }
  }
  drifts.sort((a, b) => b.deltaPaise - a.deltaPaise);

  const totalExp = points.reduce((s, p) => s + p.expensePaise, 0);
  const totalInc = points.reduce((s, p) => s + p.incomePaise, 0);

  return {
    window,
    points,
    currentNetWorthPaise,
    netWorthChangePaise:
      points.length > 1
        ? points[points.length - 1].netWorthPaise - points[0].netWorthPaise
        : 0,
    averageExpensePaise: Math.round(totalExp / window),
    averageIncomePaise: Math.round(totalInc / window),
    drifts: drifts.slice(0, 4),
  };
}
