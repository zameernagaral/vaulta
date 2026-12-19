import { summarizeCashback } from './cashback';
import { summarizeHeatmap } from './heatmap';
import { localDate, type Entry } from './model';
import { money } from './summary';

export const WRAPPED_NOTIFICATION_TITLE = 'Monthly Money Wrapped';
export const WRAPPED_NOTIFICATION_BODY = 'Your 4-card recap for last month is ready.';

export type WrappedCardId =
  | 'top-category'
  | 'no-spend-streak'
  | 'saved-vs-last-month'
  | 'biggest-expense';

export const WRAPPED_CARDS: readonly { id: WrappedCardId; title: string; indexLabel: string }[] = [
  { id: 'top-category', title: 'Top Category', indexLabel: '1 of 4' },
  { id: 'no-spend-streak', title: 'Longest No-Spend Streak', indexLabel: '2 of 4' },
  { id: 'saved-vs-last-month', title: 'Saved vs. Last Month', indexLabel: '3 of 4' },
  { id: 'biggest-expense', title: 'Biggest Single Expense', indexLabel: '4 of 4' },
];

export type WrappedTopCategory = {
  categoryId: string;
  name: string;
  amountPaise: number;
  sharePct: number;
  txCount: number;
  runnerUpName: string | null;
  runnerUpPaise: number;
};

export type WrappedNoSpendStreak = {
  bestDays: number;
  noSpendCount: number;
  elapsedDays: number;
  noSpendRatePct: number;
  startDate: string | null;
  endDate: string | null;
  rangeLabel: string | null;
};

export type WrappedSavedComparison = {
  prevPeriod: string;
  prevMonthAvailable: boolean;
  prevHasData: boolean;
  mode: 'savings' | 'spend-delta';
  currentValuePaise: number;
  prevValuePaise: number;
  deltaPaise: number;
  deltaPct: number | null;
  direction: 'up' | 'down' | 'flat' | 'no-baseline';
};

export type WrappedBiggestExpense = {
  id: string;
  amountPaise: number;
  grossPaise: number;
  cashbackPaise: number;
  categoryName: string;
  accountName: string;
  note: string;
  date: string;
  dateLabel: string;
  shareOfMonthPct: number;
};

export type WrappedSummary = {
  period: string;
  periodLabel: string;
  daysInMonth: number;
  isCurrentMonth: boolean;
  isFirstDayBanner: boolean;
  hasActivity: boolean;
  expenseCount: number;
  totalNetExpensePaise: number;
  totalNetIncomePaise: number;
  topCategory: WrappedTopCategory | null;
  noSpendStreak: WrappedNoSpendStreak;
  savedVsLastMonth: WrappedSavedComparison;
  biggestExpense: WrappedBiggestExpense | null;
};

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function isFirstOfMonth(today = localDate()): boolean {
  return Number(today.slice(8, 10)) === 1;
}

export function shiftPeriod(period: string, by: number): string {
  const [year, m] = period.split('-').map(Number);
  return localDate(new Date(year, m - 1 + by, 1)).slice(0, 7);
}

export function defaultWrappedPeriod(selectedPeriod: string, today = localDate()): string {
  const currentMonth = today.slice(0, 7);
  if (selectedPeriod < currentMonth) return selectedPeriod;
  return shiftPeriod(currentMonth, -1);
}

export function formatMonthLabel(period: string): string {
  const [year, m] = period.split('-').map(Number);
  const name = MONTH_SHORT[(m ?? 1) - 1] ?? 'Jan';
  return `${name} ${year}`;
}

export function formatShortDate(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  const name = MONTH_SHORT[(m ?? 1) - 1] ?? 'Jan';
  return `${name} ${d ?? 1}`;
}

function summarizeMonthRecords(
  records: readonly { id: string; data: Entry }[],
  account: (id: string | null) => string,
  resolve: (id: string) => string,
  category: (id: string | null) => string,
) {
  const active = records.filter((r) => !r.data.deletedAt);
  const cashback = summarizeCashback(active, account, resolve, category);
  return { active, cashback };
}

export function summarizeWrapped(input: {
  period: string;
  today?: string;
  records: readonly { id: string; data: Entry }[];
  previousRecords: readonly { id: string; data: Entry }[] | null;
  account: (id: string | null) => string;
  resolve: (id: string) => string;
  category: (id: string | null) => string;
}): WrappedSummary {
  const today = input.today ?? localDate();
  const [year, m] = input.period.split('-').map(Number);
  const daysInMonth = Math.max(1, new Date(year, m, 0).getDate());
  const isCurrentMonth = input.period === today.slice(0, 7);
  const isFirstDayBanner = isFirstOfMonth(today);

  const { active: activeRecords, cashback } = summarizeMonthRecords(
    input.records,
    input.account,
    input.resolve,
    input.category,
  );

  const totalNetExpensePaise = cashback.netExpensePaise;
  const totalNetIncomePaise = cashback.netIncomePaise;
  const hasActivity = activeRecords.length > 0;

  // Card 1: Top Category (net spend after cashback, redirects resolved)
  const catGross = new Map<string, number>();
  const catCount = new Map<string, number>();
  let expenseCount = 0;
  for (const { data: t } of activeRecords) {
    if (t.type !== 'expense' || !t.categoryId) continue;
    expenseCount += 1;
    const resolvedId = input.resolve(t.categoryId);
    catGross.set(resolvedId, (catGross.get(resolvedId) ?? 0) + t.amountPaise);
    catCount.set(resolvedId, (catCount.get(resolvedId) ?? 0) + 1);
  }

  const rankedCategories: { categoryId: string; name: string; amountPaise: number; txCount: number }[] = [];
  for (const [categoryId, gross] of catGross) {
    const saved = cashback.byCategory.get(categoryId) ?? 0;
    const amountPaise = Math.max(0, gross - saved);
    if (amountPaise <= 0) continue;
    rankedCategories.push({
      categoryId,
      name: input.category(categoryId),
      amountPaise,
      txCount: catCount.get(categoryId) ?? 0,
    });
  }
  rankedCategories.sort((a, b) => {
    if (b.amountPaise !== a.amountPaise) return b.amountPaise - a.amountPaise;
    return a.name.localeCompare(b.name);
  });

  const top = rankedCategories[0];
  const runnerUp = rankedCategories[1];
  const topCategory: WrappedTopCategory | null = top
    ? {
        categoryId: top.categoryId,
        name: top.name,
        amountPaise: top.amountPaise,
        sharePct:
          totalNetExpensePaise > 0
            ? Math.round((top.amountPaise / totalNetExpensePaise) * 100)
            : 0,
        txCount: top.txCount,
        runnerUpName: runnerUp ? runnerUp.name : null,
        runnerUpPaise: runnerUp ? runnerUp.amountPaise : 0,
      }
    : null;

  // Card 2: Longest No-Spend Streak with exact date range
  const heatmap = summarizeHeatmap({
    period: input.period,
    daysInMonth,
    today,
    totalLimitPaise: 0,
    records: activeRecords,
    netExpenseById: cashback.byExpense,
  });

  let bestLen = 0;
  let bestStart: string | null = null;
  let bestEnd: string | null = null;
  let runLen = 0;
  let runStart: string | null = null;
  for (let i = 0; i < heatmap.elapsedDays; i += 1) {
    const day = heatmap.days[i];
    if (day?.status === 'no-spend') {
      if (runLen === 0) runStart = day.date;
      runLen += 1;
      if (runLen > bestLen) {
        bestLen = runLen;
        bestStart = runStart;
        bestEnd = day.date;
      }
    } else {
      runLen = 0;
      runStart = null;
    }
  }

  const rangeLabel =
    bestLen <= 0 || !bestStart || !bestEnd
      ? null
      : bestStart === bestEnd
        ? formatShortDate(bestStart)
        : `${formatShortDate(bestStart)} – ${formatShortDate(bestEnd)}`;

  const noSpendStreak: WrappedNoSpendStreak = {
    bestDays: heatmap.bestNoSpendStreak,
    noSpendCount: heatmap.noSpendCount,
    elapsedDays: heatmap.elapsedDays,
    noSpendRatePct: heatmap.noSpendRatePct,
    startDate: bestStart,
    endDate: bestEnd,
    rangeLabel,
  };

  // Card 3: Saved vs. Last Month
  const prevPeriod = shiftPeriod(input.period, -1);
  let savedVsLastMonth: WrappedSavedComparison;
  if (input.previousRecords === null) {
    savedVsLastMonth = {
      prevPeriod,
      prevMonthAvailable: false,
      prevHasData: false,
      mode: 'savings',
      currentValuePaise: totalNetIncomePaise - totalNetExpensePaise,
      prevValuePaise: 0,
      deltaPaise: 0,
      deltaPct: null,
      direction: 'no-baseline',
    };
  } else {
    const { active: prevActive, cashback: prevCashback } = summarizeMonthRecords(
      input.previousRecords,
      input.account,
      input.resolve,
      input.category,
    );
    const prevNetIncomePaise = prevCashback.netIncomePaise;
    const prevNetExpensePaise = prevCashback.netExpensePaise;
    const prevHasData = prevActive.some((r) => r.data.type !== 'transfer');

    if (totalNetIncomePaise > 0 || prevNetIncomePaise > 0) {
      const currentValuePaise = totalNetIncomePaise - totalNetExpensePaise;
      const prevValuePaise = prevNetIncomePaise - prevNetExpensePaise;
      const deltaPaise = currentValuePaise - prevValuePaise;
      const deltaPct =
        prevHasData && prevValuePaise !== 0
          ? Math.round((deltaPaise / Math.abs(prevValuePaise)) * 100)
          : null;
      savedVsLastMonth = {
        prevPeriod,
        prevMonthAvailable: true,
        prevHasData,
        mode: 'savings',
        currentValuePaise,
        prevValuePaise,
        deltaPaise,
        deltaPct,
        direction: !prevHasData ? 'no-baseline' : deltaPaise > 0 ? 'up' : deltaPaise < 0 ? 'down' : 'flat',
      };
    } else {
      const currentValuePaise = totalNetExpensePaise;
      const prevValuePaise = prevNetExpensePaise;
      const deltaPaise = prevNetExpensePaise - totalNetExpensePaise;
      const deltaPct =
        prevHasData && prevNetExpensePaise > 0
          ? Math.round((deltaPaise / prevNetExpensePaise) * 100)
          : null;
      savedVsLastMonth = {
        prevPeriod,
        prevMonthAvailable: true,
        prevHasData,
        mode: 'spend-delta',
        currentValuePaise,
        prevValuePaise,
        deltaPaise,
        deltaPct,
        direction: !prevHasData ? 'no-baseline' : deltaPaise > 0 ? 'up' : deltaPaise < 0 ? 'down' : 'flat',
      };
    }
  }

  // Card 4: Biggest Single Expense (net after linked cashback)
  type ExpenseCandidate = {
    id: string;
    netPaise: number;
    grossPaise: number;
    cashbackPaise: number;
    occurredAt: string;
    data: Entry;
  };
  let bestExpense: ExpenseCandidate | null = null;
  let bestPositiveExpense: ExpenseCandidate | null = null;

  for (const { id, data: t } of activeRecords) {
    if (t.type !== 'expense') continue;
    const link = cashback.byExpense.get(id);
    const netPaise = Math.max(0, link?.netPaise ?? t.amountPaise);
    const cashbackPaise = link?.appliedPaise ?? 0;
    const candidate: ExpenseCandidate = {
      id,
      netPaise,
      grossPaise: t.amountPaise,
      cashbackPaise,
      occurredAt: t.occurredAt,
      data: t,
    };

    const isBetter = (cur: ExpenseCandidate | null, next: ExpenseCandidate) => {
      if (!cur) return true;
      if (next.netPaise !== cur.netPaise) return next.netPaise > cur.netPaise;
      return next.occurredAt.localeCompare(cur.occurredAt) > 0;
    };

    if (netPaise > 0 && isBetter(bestPositiveExpense, candidate)) {
      bestPositiveExpense = candidate;
    }
    if (isBetter(bestExpense, candidate)) {
      bestExpense = candidate;
    }
  }

  const chosen = bestPositiveExpense ?? bestExpense;
  const biggestExpense: WrappedBiggestExpense | null = chosen
    ? (() => {
        const date = localDate(new Date(chosen.occurredAt));
        return {
          id: chosen.id,
          amountPaise: chosen.netPaise,
          grossPaise: chosen.grossPaise,
          cashbackPaise: chosen.cashbackPaise,
          categoryName: input.category(chosen.data.categoryId),
          accountName: input.account(chosen.data.accountId),
          note: chosen.data.note.trim(),
          date,
          dateLabel: formatShortDate(date),
          shareOfMonthPct:
            totalNetExpensePaise > 0
              ? Math.round((chosen.netPaise / totalNetExpensePaise) * 100)
              : 0,
        };
      })()
    : null;

  return {
    period: input.period,
    periodLabel: formatMonthLabel(input.period),
    daysInMonth,
    isCurrentMonth,
    isFirstDayBanner,
    hasActivity,
    expenseCount,
    totalNetExpensePaise,
    totalNetIncomePaise,
    topCategory,
    noSpendStreak,
    savedVsLastMonth,
    biggestExpense,
  };
}

/** Plain-text monthly recap suitable for Share sheet or clipboard copy. */
export function formatWrappedShareText(summary: WrappedSummary): string {
  const lines = [`MyMoneyZ · ${summary.periodLabel} Wrapped`];
  if (summary.topCategory) {
    lines.push(
      `• Top category: ${summary.topCategory.name} (${money(summary.topCategory.amountPaise)}, ${summary.topCategory.sharePct}%)`,
    );
  }
  lines.push(
    `• Best no-spend streak: ${summary.noSpendStreak.bestDays} ${summary.noSpendStreak.bestDays === 1 ? 'day' : 'days'} (${summary.noSpendStreak.noSpendCount}/${summary.noSpendStreak.elapsedDays} days ₹0)`,
  );
  if (summary.savedVsLastMonth.prevMonthAvailable && summary.savedVsLastMonth.prevHasData) {
    const prevLabel = formatMonthLabel(summary.savedVsLastMonth.prevPeriod);
    const sign =
      summary.savedVsLastMonth.deltaPaise > 0
        ? '+'
        : summary.savedVsLastMonth.deltaPaise < 0
          ? '−'
          : '';
    lines.push(
      `• Vs ${prevLabel}: ${sign}${money(Math.abs(summary.savedVsLastMonth.deltaPaise))}`,
    );
  }
  if (summary.biggestExpense) {
    lines.push(
      `• Biggest expense: ${summary.biggestExpense.categoryName} · ${money(summary.biggestExpense.amountPaise)} (${summary.biggestExpense.dateLabel})`,
    );
  }
  return lines.join('\n');
}
