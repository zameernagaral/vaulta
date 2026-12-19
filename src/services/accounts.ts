import type { Data } from './model';
import { isAccountProtected } from './spendable';
import type { Summary } from './summary';

export type AccountItem = Summary['accounts'][number];

export type AccountFilter = 'all' | 'spendable' | 'protected';
export type AccountSort = 'order' | 'balance' | 'activity';

export type AccountTypeId = 'bank' | 'cash' | 'wallet' | 'emergency' | 'investment';

export type AccountThemeSpec = {
  id: AccountTypeId;
  label: string;
  accent: string;
  edgeStops: readonly [string, string][];
  faceStops: readonly [string, string][];
  rimStroke: string;
  glow: string;
};

export type AccountRecentTx = {
  id: string;
  title: string;
  deltaPaise: number;
  occurredAt: string;
};

export type AccountInsight = {
  row: AccountItem;
  id: string;
  type: AccountTypeId;
  theme: AccountThemeSpec;
  shielded: boolean;
  monthInPaise: number;
  monthOutPaise: number;
  monthNetPaise: number;
  txCount: number;
  sharePct: number;
  recentTxs: AccountRecentTx[];
};

const ACCOUNT_THEMES: Record<AccountTypeId, AccountThemeSpec> = {
  bank: {
    id: 'bank',
    label: 'Bank',
    accent: '#7EB8F0',
    edgeStops: [
      ['0%', '#243C5A'],
      ['38%', '#8FC4F5'],
      ['72%', '#2F4D73'],
      ['100%', '#6DA9E4'],
    ],
    faceStops: [
      ['0%', '#D6EAFF'],
      ['40%', '#7EB8F0'],
      ['65%', '#5189C4'],
      ['100%', '#28476E'],
    ],
    rimStroke: '#A7D2FA',
    glow: 'rgba(126, 184, 240, 0.16)',
  },
  cash: {
    id: 'cash',
    label: 'Cash',
    accent: '#E8C574',
    edgeStops: [
      ['0%', '#754C12'],
      ['35%', '#F7DB8C'],
      ['70%', '#8A5B18'],
      ['100%', '#E8C574'],
    ],
    faceStops: [
      ['0%', '#FFF3C4'],
      ['42%', '#E8C574'],
      ['62%', '#F6D98B'],
      ['100%', '#B88028'],
    ],
    rimStroke: '#F7DB8C',
    glow: 'rgba(232, 197, 116, 0.16)',
  },
  wallet: {
    id: 'wallet',
    label: 'Wallet',
    accent: '#6DD5C4',
    edgeStops: [
      ['0%', '#1B4B46'],
      ['36%', '#8CE6D7'],
      ['70%', '#25615A'],
      ['100%', '#5AC2B1'],
    ],
    faceStops: [
      ['0%', '#D7FAF4'],
      ['42%', '#6DD5C4'],
      ['64%', '#3FA796'],
      ['100%', '#1E574F'],
    ],
    rimStroke: '#9BECE0',
    glow: 'rgba(109, 213, 196, 0.16)',
  },
  emergency: {
    id: 'emergency',
    label: 'Emergency',
    accent: '#F5C96B',
    edgeStops: [
      ['0%', '#7C5114'],
      ['32%', '#F7D986'],
      ['70%', '#8E5F1A'],
      ['100%', '#EAC46E'],
    ],
    faceStops: [
      ['0%', '#FFF2BE'],
      ['42%', '#E8C574'],
      ['58%', '#F9DC92'],
      ['100%', '#BF882E'],
    ],
    rimStroke: '#FFF1BB',
    glow: 'rgba(245, 201, 107, 0.18)',
  },
  investment: {
    id: 'investment',
    label: 'Investment',
    accent: '#C4A1FF',
    edgeStops: [
      ['0%', '#3B2861'],
      ['36%', '#D6BEFF'],
      ['72%', '#4F367E'],
      ['100%', '#A982EE'],
    ],
    faceStops: [
      ['0%', '#F0E6FF'],
      ['42%', '#C4A1FF'],
      ['65%', '#8F6AD4'],
      ['100%', '#493178'],
    ],
    rimStroke: '#DFCCFF',
    glow: 'rgba(196, 161, 255, 0.16)',
  },
};

export function getAccountTheme(type: string): AccountThemeSpec {
  return ACCOUNT_THEMES[(type as AccountTypeId) in ACCOUNT_THEMES ? (type as AccountTypeId) : 'wallet'];
}

export function buildAccountInsights(s: Pick<Summary, 'accounts' | 'records' | 'category' | 'account'>): AccountInsight[] {
  const positiveTotal = s.accounts.reduce(
    (sum, row) => (!row.data.isArchived && row.data.balance > 0 ? sum + row.data.balance : sum),
    0,
  );

  const stats = new Map<
    string,
    { inPaise: number; outPaise: number; txCount: number; recent: AccountRecentTx[] }
  >();

  for (const row of s.accounts) {
    stats.set(row.id, { inPaise: 0, outPaise: 0, txCount: 0, recent: [] });
  }

  for (const rec of s.records) {
    const t = rec.data;
    if (t.deletedAt) continue;

    if (t.type === 'expense') {
      const entry = stats.get(t.accountId);
      if (entry) {
        entry.outPaise += t.amountPaise;
        entry.txCount += 1;
        if (entry.recent.length < 3) {
          entry.recent.push({
            id: rec.id,
            title: t.note.trim() || s.category(t.categoryId),
            deltaPaise: -t.amountPaise,
            occurredAt: t.occurredAt,
          });
        }
      }
    } else if (t.type === 'income') {
      const entry = stats.get(t.accountId);
      if (entry) {
        entry.inPaise += t.amountPaise;
        entry.txCount += 1;
        if (entry.recent.length < 3) {
          entry.recent.push({
            id: rec.id,
            title: t.note.trim() || s.category(t.categoryId),
            deltaPaise: t.amountPaise,
            occurredAt: t.occurredAt,
          });
        }
      }
    } else if (t.type === 'transfer') {
      const fromEntry = stats.get(t.accountId);
      if (fromEntry) {
        fromEntry.outPaise += t.amountPaise;
        fromEntry.txCount += 1;
        if (fromEntry.recent.length < 3) {
          fromEntry.recent.push({
            id: rec.id,
            title: t.note.trim() || `To ${s.account(t.toAccountId)}`,
            deltaPaise: -t.amountPaise,
            occurredAt: t.occurredAt,
          });
        }
      }
      if (t.toAccountId) {
        const toEntry = stats.get(t.toAccountId);
        if (toEntry) {
          toEntry.inPaise += t.amountPaise;
          toEntry.txCount += 1;
          if (toEntry.recent.length < 3) {
            toEntry.recent.push({
              id: rec.id,
              title: t.note.trim() || `From ${s.account(t.accountId)}`,
              deltaPaise: t.amountPaise,
              occurredAt: t.occurredAt,
            });
          }
        }
      }
    }
  }

  return s.accounts.map((row) => {
    const st = stats.get(row.id) ?? { inPaise: 0, outPaise: 0, txCount: 0, recent: [] };
    const theme = getAccountTheme(row.data.type);
    const sharePct =
      !row.data.isArchived && positiveTotal > 0 && row.data.balance > 0
        ? Math.round((row.data.balance / positiveTotal) * 100)
        : 0;
    return {
      row,
      id: row.id,
      type: theme.id,
      theme,
      shielded: isAccountProtected(row.data),
      monthInPaise: st.inPaise,
      monthOutPaise: st.outPaise,
      monthNetPaise: st.inPaise - st.outPaise,
      txCount: st.txCount,
      sharePct,
      recentTxs: st.recent,
    };
  });
}

export function computeExpectedAccountBalance(
  accountId: string,
  openingBalance: number,
  transactions: readonly { id: string; data: Data<'transactions'> }[],
  ious: readonly { id: string; data: Data<'ious'> }[],
): number {
  let balance = openingBalance;
  for (const { data: t } of transactions) {
    if (t.deletedAt) continue;
    if (t.accountId === accountId) {
      balance += t.type === 'income' ? t.amountPaise : -t.amountPaise;
    }
    if (t.toAccountId === accountId) {
      balance += t.amountPaise;
    }
  }
  for (const { data: iou } of ious) {
    if (iou.deletedAt) continue;
    if (iou.accountId === accountId) balance -= iou.owedPaise;
    if (iou.status === 'settled' && iou.settledAccountId === accountId) balance += iou.owedPaise;
  }
  return balance;
}

export function filterAndSortAccounts(
  insights: readonly AccountInsight[],
  filter: AccountFilter,
  query: string,
  sort: AccountSort,
): AccountInsight[] {
  const q = query.trim().toLowerCase();

  const filtered = insights.filter((item) => {
    const archived = item.row.data.isArchived;
    if (filter === 'protected' && (archived || !item.shielded)) return false;
    if (filter === 'spendable' && (archived || item.shielded)) return false;
    if (q) {
      const name = item.row.data.name.toLowerCase();
      const label = item.theme.label.toLowerCase();
      if (!name.includes(q) && !label.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  if (sort === 'balance') {
    sorted.sort((a, b) => {
      if (a.row.data.isArchived !== b.row.data.isArchived) return a.row.data.isArchived ? 1 : -1;
      return b.row.data.balance - a.row.data.balance || a.row.data.sortOrder - b.row.data.sortOrder;
    });
  } else if (sort === 'activity') {
    sorted.sort((a, b) => {
      if (a.row.data.isArchived !== b.row.data.isArchived) return a.row.data.isArchived ? 1 : -1;
      return b.txCount - a.txCount || b.row.data.balance - a.row.data.balance;
    });
  } else {
    sorted.sort((a, b) => a.row.data.sortOrder - b.row.data.sortOrder);
  }
  return sorted;
}

export function nextAccountSort(current: AccountSort): AccountSort {
  if (current === 'order') return 'balance';
  if (current === 'balance') return 'activity';
  return 'order';
}

export function accountSortLabel(sort: AccountSort): string {
  if (sort === 'balance') return 'Sort: Balance';
  if (sort === 'activity') return 'Sort: Active';
  return 'Sort: Order';
}
