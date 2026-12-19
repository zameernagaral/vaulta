import { localDate, type Entry } from './model';
import { extractTags } from './tags';

export type SearchRow = { id: string; data: Entry };

export type SearchPresetId = 'big' | 'upi' | 'cashback' | 'tagged';

export type SearchFilter = {
  query?: string;
  kind?: '' | 'expense' | 'income' | 'transfer';
  accountId?: string;
  categoryId?: string;
  minPaise?: number;
  maxPaise?: number;
  onlyTagged?: boolean;
  startDate?: string;
  endDate?: string;
  preset?: SearchPresetId | null;
};

export const SEARCH_PRESETS: readonly { id: SearchPresetId; label: string }[] = [
  { id: 'big', label: '₹1,000+' },
  { id: 'upi', label: 'UPI' },
  { id: 'cashback', label: 'Cashback' },
  { id: 'tagged', label: '#Tags' },
];

/** Filters transactions across one or all cached months with optional saved presets. */
export function filterTransactions(
  rows: readonly SearchRow[],
  filter: SearchFilter,
  categoryName: (id: string | null) => string,
  accountName: (id: string | null) => string,
  resolveCategory: (id: string) => string = (id) => id,
): SearchRow[] {
  const q = (filter.query ?? '').trim().toLowerCase();
  const preset = filter.preset ?? null;

  return rows
    .filter(({ data: t }) => {
      if (t.deletedAt) return false;
      if (filter.kind && t.type !== filter.kind) return false;
      if (filter.accountId && t.accountId !== filter.accountId && t.toAccountId !== filter.accountId)
        return false;
      if (filter.categoryId) {
        if (!t.categoryId || resolveCategory(t.categoryId) !== filter.categoryId) return false;
      }
      if (filter.minPaise !== undefined && t.amountPaise < filter.minPaise) return false;
      if (filter.maxPaise !== undefined && t.amountPaise > filter.maxPaise) return false;
      if (filter.onlyTagged && extractTags(t.note).length === 0) return false;

      if (preset === 'big' && (t.type !== 'expense' || t.amountPaise < 100000)) return false;
      if (preset === 'upi') {
        const hay = `${t.note} ${accountName(t.accountId)}`.toLowerCase();
        if (!hay.includes('upi') && !hay.includes('gpay') && !hay.includes('phonepe') && !hay.includes('paytm'))
          return false;
      }
      if (preset === 'cashback' && !t.linkedExpenseId && !/cashback|refund/i.test(t.note))
        return false;
      if (preset === 'tagged' && extractTags(t.note).length === 0) return false;

      if (filter.startDate || filter.endDate) {
        const d = localDate(new Date(t.occurredAt));
        if (filter.startDate && d < filter.startDate) return false;
        if (filter.endDate && d > filter.endDate) return false;
      }

      if (q) {
        const hay = `${t.note} ${categoryName(t.categoryId)} ${accountName(t.accountId)} ${
          t.toAccountId ? accountName(t.toAccountId) : ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.data.occurredAt.localeCompare(a.data.occurredAt));
}
