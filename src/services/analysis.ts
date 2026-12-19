import { localDate } from './model';
import { money, type Summary } from './summary';

export const ANALYSIS_MODES = [
  'Expense Overview',
  'Income Overview',
  'Expense Flow',
  'Income Flow',
  'Account Analysis',
] as const;

export type AnalysisMode = (typeof ANALYSIS_MODES)[number];

export type AnalysisTone = 'champagne' | 'amber' | 'coral' | 'secondary';

export type AnalysisRow = {
  id: string;
  label: string;
  shortLabel: string;
  amountPaise: number;
  absPaise: number;
  sharePct: number;
  savedPaise: number;
  budgetLimitPaise: number;
  overBudget: boolean;
  nearBudget: boolean;
  txCount: number;
  isPositive: boolean;
};

export type SpendingLeak = {
  id: string;
  rank: number;
  name: string;
  amountPaise: number;
  sharePct: number;
  budgetLimitPaise: number;
  overBudget: boolean;
  savedPaise: number;
};

export type AnalysisSnapshot = {
  mode: AnalysisMode;
  isFlow: boolean;
  isAccount: boolean;
  isExpenseMode: boolean;
  isIncomeMode: boolean;
  rows: AnalysisRow[];
  totalPaise: number;
  netFlowPaise: number;
  savingsRatePct: number | null;
  avgPerEntryPaise: number;
  peakRow: AnalysisRow | null;
  maxAbsPaise: number;
  leaks: SpendingLeak[];
  headline: string;
  badgeLabel: string;
  tone: AnalysisTone;
};

const SHORT_MONTHS = [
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
];

/**
 * Formats an ISO date (YYYY-MM-DD) into a compact human label like "14 Dec".
 */
export function formatFlowDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!Number.isFinite(day) || monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${day} ${SHORT_MONTHS[monthIdx]}`;
}

/**
 * Formats an ISO date (YYYY-MM-DD) into just the day number for compact 3D bars.
 */
export function formatFlowDayNumber(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const day = Number(parts[2]);
  return Number.isFinite(day) ? String(day) : isoDate;
}

/**
 * Pure, cashback-aware analysis engine for the Analysis tab.
 * Preserves exact net-spend semantics for Expense/Income and physical net flow for Accounts.
 */
export function buildAnalysisSnapshot(s: Summary, mode: AnalysisMode): AnalysisSnapshot {
  const isFlow = mode.endsWith('Flow');
  const isAccount = mode === 'Account Analysis';
  const isExpenseMode = mode.startsWith('Expense');
  const isIncomeMode = mode.startsWith('Income');

  const values = new Map<string, number>();
  const counts = new Map<string, number>();

  if (!isFlow && !isAccount && isExpenseMode) {
    for (const [id, n] of s.spent) {
      if (n > 0) values.set(id, n);
    }
    for (const { id: txId, data: t } of s.records) {
      if (t.type !== 'expense' || !t.categoryId) continue;
      const netAmount = s.cashback.byExpense.get(txId)?.netPaise ?? t.amountPaise;
      if (netAmount <= 0) continue;
      const key = s.resolve(t.categoryId);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  } else {
    for (const { id: txId, data: t } of s.records) {
      if (isAccount) {
        values.set(
          t.accountId,
          (values.get(t.accountId) ?? 0) + (t.type === 'income' ? 1 : -1) * t.amountPaise,
        );
        counts.set(t.accountId, (counts.get(t.accountId) ?? 0) + 1);
        if (t.toAccountId) {
          values.set(t.toAccountId, (values.get(t.toAccountId) ?? 0) + t.amountPaise);
          counts.set(t.toAccountId, (counts.get(t.toAccountId) ?? 0) + 1);
        }
      } else if (t.type === (isIncomeMode ? 'income' : 'expense')) {
        const netAmount =
          t.type === 'expense'
            ? (s.cashback.byExpense.get(txId)?.netPaise ?? t.amountPaise)
            : s.cashback.byCashback.has(txId)
              ? s.cashback.byCashback.get(txId)!.excessPaise
              : t.amountPaise;
        if (netAmount <= 0) continue;
        const key = isFlow ? localDate(new Date(t.occurredAt)) : s.resolve(t.categoryId!);
        values.set(key, (values.get(key) ?? 0) + netAmount);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }

  const sortedEntries = [...values].sort(([a, x], [b, y]) =>
    isFlow ? a.localeCompare(b) : Math.abs(y) - Math.abs(x),
  );

  // For overview modes, sort descending by actual value; for account analysis keep value desc
  if (!isFlow) {
    sortedEntries.sort(([, x], [, y]) => y - x);
  }

  const totalAbs = sortedEntries.reduce((sum, [, v]) => sum + Math.abs(v), 0);
  const maxAbsPaise = Math.max(1, ...sortedEntries.map(([, v]) => Math.abs(v)));

  const rows: AnalysisRow[] = sortedEntries.map(([id, amountPaise]) => {
    const absPaise = Math.abs(amountPaise);
    const sharePct = totalAbs > 0 ? (absPaise * 100) / totalAbs : 0;
    const savedPaise =
      isExpenseMode && !isFlow && !isAccount ? (s.cashback.byCategory.get(id) ?? 0) : 0;
    const budgetLimitPaise =
      isExpenseMode && !isFlow && !isAccount ? (s.limits.get(id) ?? 0) : 0;
    const overBudget = budgetLimitPaise > 0 && amountPaise >= budgetLimitPaise;
    const nearBudget =
      budgetLimitPaise > 0 && !overBudget && amountPaise / budgetLimitPaise >= 0.8;

    return {
      id,
      label: isFlow ? formatFlowDate(id) : isAccount ? s.account(id) : s.category(id),
      shortLabel: isFlow
        ? formatFlowDayNumber(id)
        : isAccount
          ? s.account(id)
          : s.category(id),
      amountPaise,
      absPaise,
      sharePct,
      savedPaise,
      budgetLimitPaise,
      overBudget,
      nearBudget,
      txCount: counts.get(id) ?? 0,
      isPositive: amountPaise >= 0,
    };
  });

  const totalExpensePaise = [...s.spent.values()].reduce((sum, v) => sum + Math.max(0, v), 0);
  const leaks: SpendingLeak[] = [...s.spent]
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, amountPaise], idx) => {
      const budgetLimitPaise = s.limits.get(id) ?? 0;
      return {
        id,
        rank: idx + 1,
        name: s.category(id),
        amountPaise,
        sharePct: totalExpensePaise > 0 ? Math.round((amountPaise * 100) / totalExpensePaise) : 0,
        budgetLimitPaise,
        overBudget: budgetLimitPaise > 0 && amountPaise >= budgetLimitPaise,
        savedPaise: s.cashback.byCategory.get(id) ?? 0,
      };
    });

  const netFlowPaise = s.income - s.expense;
  const savingsRatePct =
    s.income > 0 ? Math.round(((s.income - s.expense) / s.income) * 100) : null;

  const peakRow =
    rows.length === 0
      ? null
      : rows.reduce((best, item) => (item.absPaise > best.absPaise ? item : best), rows[0]);

  const avgPerEntryPaise = rows.length > 0 ? Math.round(totalAbs / rows.length) : 0;

  let headline = `No entries logged for ${s.period}`;
  let badgeLabel = mode.toUpperCase();
  let tone: AnalysisTone = 'champagne';

  if (rows.length > 0 && peakRow) {
    if (isExpenseMode && !isFlow) {
      headline = `${peakRow.label} leads at ${Math.round(peakRow.sharePct)}% of spending`;
      if (s.limit > 0 && s.expense >= s.limit) {
        badgeLabel = 'OVER BUDGET';
        tone = 'coral';
      } else if (s.limit > 0 && s.expense / s.limit >= 0.8) {
        badgeLabel = 'NEAR BUDGET';
        tone = 'amber';
      } else if (savingsRatePct !== null && savingsRatePct >= 20) {
        badgeLabel = `SAVED ${savingsRatePct}%`;
        tone = 'champagne';
      } else {
        badgeLabel = `${rows.length} ${rows.length === 1 ? 'CATEGORY' : 'CATEGORIES'}`;
        tone = 'champagne';
      }
    } else if (isIncomeMode && !isFlow) {
      headline = `${peakRow.label} brings ${Math.round(peakRow.sharePct)}% of income`;
      badgeLabel =
        savingsRatePct !== null && savingsRatePct >= 0
          ? `KEPT ${savingsRatePct}%`
          : `${rows.length} ${rows.length === 1 ? 'SOURCE' : 'SOURCES'}`;
      tone = 'champagne';
    } else if (isFlow && isExpenseMode) {
      headline = `Peak spend ${money(peakRow.amountPaise)} on ${peakRow.label} · Avg ${money(avgPerEntryPaise)}/day`;
      badgeLabel = `${rows.length} ACTIVE ${rows.length === 1 ? 'DAY' : 'DAYS'}`;
      tone = s.limit > 0 && s.expense >= s.limit ? 'coral' : 'amber';
    } else if (isFlow && isIncomeMode) {
      headline = `Top inflow ${money(peakRow.amountPaise)} on ${peakRow.label}`;
      badgeLabel = `${rows.length} INFLOW ${rows.length === 1 ? 'DAY' : 'DAYS'}`;
      tone = 'champagne';
    } else if (isAccount) {
      const sign = netFlowPaise >= 0 ? '+' : '−';
      headline = `Net flow ${sign}${money(Math.abs(netFlowPaise))} across ${rows.length} ${rows.length === 1 ? 'account' : 'accounts'}`;
      badgeLabel = netFlowPaise >= 0 ? 'NET POSITIVE' : 'NET OUTFLOW';
      tone = netFlowPaise >= 0 ? 'champagne' : 'coral';
    }
  } else {
    badgeLabel = 'QUIET MONTH';
    tone = 'secondary';
  }

  return {
    mode,
    isFlow,
    isAccount,
    isExpenseMode,
    isIncomeMode,
    rows,
    totalPaise: totalAbs,
    netFlowPaise,
    savingsRatePct,
    avgPerEntryPaise,
    peakRow,
    maxAbsPaise,
    leaks,
    headline,
    badgeLabel,
    tone,
  };
}
