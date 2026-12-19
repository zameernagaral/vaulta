import {
  accountSortLabel,
  buildAccountInsights,
  filterAndSortAccounts,
  getAccountTheme,
  nextAccountSort,
} from '../src/services/accounts';
import { seeds } from '../src/services/model';
import { view } from '../src/services/summary';
import type { Cache } from '../src/services/cache';

function makeCache(extraTxs: { id: string; data: Record<string, unknown> }[] = []): Cache {
  const rows = seeds(1).map((r) => ({ ...r })) as {
    kind: string;
    id: string;
    data: Record<string, unknown>;
  }[];

  const balances: Record<string, number> = {
    account_0: 500000, // Cash ₹5,000
    account_1: 2000000, // Savings ₹20,000
    account_2: 300000, // UPI Lite ₹3,000
    account_5: 5000000, // Indian Bank EF ₹50,000 (Protected)
    account_6: 2200000, // Investment ₹22,000 (Protected)
  };

  for (const row of rows) {
    if (row.kind === 'accounts' && balances[row.id] !== undefined) {
      row.data = { ...row.data, balance: balances[row.id], openingBalance: balances[row.id] };
    }
  }

  for (const tx of extraTxs) {
    rows.push({ kind: 'transactions', id: tx.id, data: tx.data });
  }

  return {
    uid: 'alice',
    period: '2026-12',
    ready: true,
    pendingIds: () => new Set(),
    list: (kind: string) => rows.filter((r) => r.kind === kind),
  } as unknown as Cache;
}

test('buildAccountInsights computes monthly inflow, outflow, net, sharePct, and recent transactions', () => {
  const cache = makeCache([
    {
      id: 'tx_1',
      data: {
        type: 'expense',
        amountPaise: 120000,
        accountId: 'account_1',
        toAccountId: null,
        categoryId: 'category_0',
        note: 'Dinner',
        occurredAt: '2026-12-10T12:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
    {
      id: 'tx_2',
      data: {
        type: 'income',
        amountPaise: 500000,
        accountId: 'account_1',
        toAccountId: null,
        categoryId: 'category_14',
        note: 'Freelance',
        occurredAt: '2026-12-12T12:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
    {
      id: 'tx_3',
      data: {
        type: 'transfer',
        amountPaise: 100000,
        accountId: 'account_1',
        toAccountId: 'account_2',
        categoryId: null,
        note: 'Top up UPI',
        occurredAt: '2026-12-14T12:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
  ]);

  const s = view(cache);
  const insights = buildAccountInsights(s);
  const savings = insights.find((i) => i.id === 'account_1')!;
  const upiLite = insights.find((i) => i.id === 'account_2')!;
  const ef = insights.find((i) => i.id === 'account_5')!;

  expect(savings.monthInPaise).toBe(500000);
  expect(savings.monthOutPaise).toBe(220000); // 120000 expense + 100000 transfer out
  expect(savings.monthNetPaise).toBe(280000);
  expect(savings.txCount).toBe(3);
  expect(savings.recentTxs).toHaveLength(3);
  expect(savings.recentTxs[0].title).toBe('Top up UPI');
  expect(savings.sharePct).toBe(20); // 20,000 / 100,000 = 20%

  expect(upiLite.monthInPaise).toBe(100000);
  expect(upiLite.monthOutPaise).toBe(0);
  expect(upiLite.txCount).toBe(1);

  expect(ef.shielded).toBe(true);
  expect(ef.sharePct).toBe(50);
});

test('filterAndSortAccounts filters by protection/search and sorts by balance and activity', () => {
  const cache = makeCache([
    {
      id: 'tx_1',
      data: {
        type: 'expense',
        amountPaise: 50000,
        accountId: 'account_2',
        toAccountId: null,
        categoryId: 'category_0',
        note: 'Coffee',
        occurredAt: '2026-12-11T12:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
  ]);
  const insights = buildAccountInsights(view(cache));

  const byBalance = filterAndSortAccounts(insights, 'all', '', 'balance');
  expect(byBalance[0].id).toBe('account_5'); // ₹50,000 highest

  const byActivity = filterAndSortAccounts(insights, 'all', '', 'activity');
  expect(byActivity[0].id).toBe('account_2'); // 1 tx

  const searchWallet = filterAndSortAccounts(insights, 'all', 'wallet', 'order');
  expect(searchWallet.every((i) => i.type === 'wallet' || i.row.data.name.toLowerCase().includes('wallet'))).toBe(true);
  expect(searchWallet.length).toBeGreaterThan(0);

  const protectedOnly = filterAndSortAccounts(insights, 'protected', '', 'order');
  expect(protectedOnly.every((i) => i.shielded)).toBe(true);
});

test('sort cycling and theme fallback work cleanly', () => {
  expect(nextAccountSort('order')).toBe('balance');
  expect(nextAccountSort('balance')).toBe('activity');
  expect(nextAccountSort('activity')).toBe('order');

  expect(accountSortLabel('order')).toBe('Sort: Order');
  expect(accountSortLabel('balance')).toBe('Sort: Balance');
  expect(accountSortLabel('activity')).toBe('Sort: Active');

  expect(getAccountTheme('bank').label).toBe('Bank');
  expect(getAccountTheme('unknown').id).toBe('wallet');
});
