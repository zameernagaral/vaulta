import type { Ledger } from './ledger';
import { models, type Entry } from './model';

export type CashbackExpenseLink = {
  expenseId: string;
  cashbackPaise: number;
  appliedPaise: number;
  netPaise: number;
  cashbackIds: string[];
};

export type CashbackIncomeLink = {
  expenseId: string;
  appliedPaise: number;
  excessPaise: number;
};

export type CashbackSummary = {
  grossExpensePaise: number;
  netExpensePaise: number;
  grossIncomePaise: number;
  netIncomePaise: number;
  totalLinkedPaise: number;
  linkedCount: number;
  byExpense: Map<string, CashbackExpenseLink>;
  byCashback: Map<string, CashbackIncomeLink>;
  byCategory: Map<string, number>;
  unlinkedCandidates: { id: string; data: Entry }[];
};

export type SuggestedExpense = {
  id: string;
  data: Entry;
  netPaise: number;
  matchScore: number;
  matchReason: string | null;
};

export function isCashbackAccount(name: string): boolean {
  return /amazon\s*pay|payzapp|cashback/i.test(name);
}

export function isCashbackCandidate(
  tx: Entry,
  accountName: string,
  categoryName: string,
): boolean {
  if (tx.type !== 'income' || tx.deletedAt) return false;
  return (
    isCashbackAccount(accountName) ||
    /cashback|refund/i.test(categoryName) ||
    /cashback/i.test(tx.note)
  );
}

export function summarizeCashback(
  records: { id: string; data: Entry }[],
  accountName: (id: string | null) => string,
  resolveCategory: (id: string) => string,
  categoryName: (id: string | null) => string,
): CashbackSummary {
  const active = records.filter((r) => !r.data.deletedAt);
  const expenses = new Map<string, { id: string; data: Entry }>();
  const linkedByExpense = new Map<string, { id: string; data: Entry }[]>();

  let grossExpensePaise = 0;
  let grossIncomePaise = 0;

  for (const row of active) {
    if (row.data.type === 'expense') {
      expenses.set(row.id, row);
      grossExpensePaise += row.data.amountPaise;
    } else if (row.data.type === 'income') {
      grossIncomePaise += row.data.amountPaise;
    }
  }

  for (const row of active) {
    const expenseId = row.data.linkedExpenseId;
    if (row.data.type === 'income' && expenseId && expenses.has(expenseId)) {
      const group = linkedByExpense.get(expenseId) ?? [];
      group.push(row);
      linkedByExpense.set(expenseId, group);
    }
  }

  const byExpense = new Map<string, CashbackExpenseLink>();
  const byCashback = new Map<string, CashbackIncomeLink>();
  const byCategory = new Map<string, number>();
  let totalLinkedPaise = 0;
  let linkedCount = 0;

  for (const [expenseId, group] of linkedByExpense) {
    const expense = expenses.get(expenseId)!;
    const sorted = [...group].sort(
      (a, b) => a.data.occurredAt.localeCompare(b.data.occurredAt) || a.id.localeCompare(b.id),
    );
    let remaining = expense.data.amountPaise;
    let cashbackPaise = 0;
    let appliedPaise = 0;
    const cashbackIds: string[] = [];

    for (const cb of sorted) {
      const applied = Math.min(remaining, cb.data.amountPaise);
      const excess = cb.data.amountPaise - applied;
      remaining -= applied;
      cashbackPaise += cb.data.amountPaise;
      appliedPaise += applied;
      cashbackIds.push(cb.id);
      byCashback.set(cb.id, { expenseId, appliedPaise: applied, excessPaise: excess });
      linkedCount += 1;
    }

    byExpense.set(expenseId, {
      expenseId,
      cashbackPaise,
      appliedPaise,
      netPaise: expense.data.amountPaise - appliedPaise,
      cashbackIds,
    });
    totalLinkedPaise += appliedPaise;

    if (expense.data.categoryId) {
      const catId = resolveCategory(expense.data.categoryId);
      byCategory.set(catId, (byCategory.get(catId) ?? 0) + appliedPaise);
    }
  }

  const unlinkedCandidates = active.filter(
    (row) =>
      row.data.type === 'income' &&
      !byCashback.has(row.id) &&
      isCashbackCandidate(
        row.data,
        accountName(row.data.accountId),
        categoryName(row.data.categoryId),
      ),
  );

  return {
    grossExpensePaise,
    netExpensePaise: Math.max(0, grossExpensePaise - totalLinkedPaise),
    grossIncomePaise,
    netIncomePaise: Math.max(0, grossIncomePaise - totalLinkedPaise),
    totalLinkedPaise,
    linkedCount,
    byExpense,
    byCashback,
    byCategory,
    unlinkedCandidates,
  };
}

export function suggestExpensesForCashback(
  cashbackAmountPaise: number,
  records: { id: string; data: Entry }[],
  byExpense: Map<string, CashbackExpenseLink>,
  cashback?: Pick<Entry, 'accountId' | 'occurredAt' | 'note'>,
): SuggestedExpense[] {
  const cbTime = cashback?.occurredAt ? Date.parse(cashback.occurredAt) : NaN;
  const DAY_MS = 24 * 60 * 60 * 1000;

  return records
    .filter((r) => !r.data.deletedAt && r.data.type === 'expense')
    .map((r) => {
      const netPaise = byExpense.get(r.id)?.netPaise ?? r.data.amountPaise;
      const fits = netPaise >= cashbackAmountPaise;
      const sameWallet = Boolean(cashback?.accountId && r.data.accountId === cashback.accountId);
      const expTime = Date.parse(r.data.occurredAt);
      const dayDiff =
        Number.isFinite(cbTime) && Number.isFinite(expTime)
          ? Math.abs(cbTime - expTime) / DAY_MS
          : Infinity;
      const isRecent = dayDiff <= 7;
      const isBeforeOrSame = Number.isFinite(cbTime) && Number.isFinite(expTime) && expTime <= cbTime;

      let matchScore = 0;
      if (fits) matchScore += 100;
      if (sameWallet) matchScore += 30;
      if (isRecent) matchScore += 15;
      if (isBeforeOrSame && dayDiff <= 14) matchScore += 10;

      const matchReason =
        fits && sameWallet
          ? 'Same wallet'
          : fits && isRecent
            ? 'Recent match'
            : fits
              ? 'Fits amount'
              : null;

      return {
        id: r.id,
        data: r.data,
        netPaise,
        matchScore,
        matchReason,
      };
    })
    .sort((a, b) => {
      if (a.matchScore !== b.matchScore) return b.matchScore - a.matchScore;
      return b.data.occurredAt.localeCompare(a.data.occurredAt) || b.id.localeCompare(a.id);
    });
}

export function bestExpenseMatchForCashback(
  cashback: Entry,
  records: { id: string; data: Entry }[],
  byExpense: Map<string, CashbackExpenseLink>,
): SuggestedExpense | null {
  const ranked = suggestExpensesForCashback(cashback.amountPaise, records, byExpense, cashback);
  const top = ranked[0];
  if (!top || top.netPaise < cashback.amountPaise) return null;
  return top;
}

export function linkCashbackToExpense(
  ledger: Ledger,
  cashbackId: string,
  expenseId: string | null,
): void {
  const rows = ledger.cache.list('transactions');
  const cashback = rows.find((r) => r.id === cashbackId && !r.data.deletedAt);
  if (!cashback || cashback.data.type !== 'income') {
    throw Error('Select an active income entry to link.');
  }
  if (expenseId !== null) {
    const expense = rows.find((r) => r.id === expenseId && !r.data.deletedAt);
    if (!expense || expense.data.type !== 'expense') {
      throw Error('Select an active expense from this month.');
    }
  }
  ledger.save('transactions', { ...cashback.data, linkedExpenseId: expenseId }, cashbackId);
}

export function createLinkedCashback(
  ledger: Ledger,
  input: {
    amountPaise: number;
    accountId: string;
    categoryId: string;
    expenseId: string;
    note?: string;
    occurredAt?: string;
    monthKey: string;
  },
): string {
  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0) {
    throw Error('Enter a positive cashback amount.');
  }
  const rows = ledger.cache.list('transactions');
  const expense = rows.find(
    (r) =>
      r.id === input.expenseId &&
      !r.data.deletedAt &&
      r.data.type === 'expense' &&
      r.data.monthKey === input.monthKey,
  );
  if (!expense) {
    throw Error('Selected expense is unavailable in this month.');
  }
  const entry = models.transactions.parse({
    type: 'income',
    amountPaise: input.amountPaise,
    accountId: input.accountId,
    toAccountId: null,
    categoryId: input.categoryId,
    note: (input.note ?? '').trim(),
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    monthKey: input.monthKey,
    recurringId: null,
    linkedExpenseId: input.expenseId,
    deletedAt: null,
  });
  return ledger.save('transactions', entry);
}
