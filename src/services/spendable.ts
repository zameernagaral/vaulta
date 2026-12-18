import type { Data } from './model';

export type AccountRow = { id: string; revision?: string; data: Data<'accounts'> };

export function isAccountProtected(account: Pick<Data<'accounts'>, 'type' | 'isProtected'>): boolean {
  return account.isProtected ?? (account.type === 'emergency' || account.type === 'investment');
}

export function summarizeSpendable(accounts: readonly AccountRow[]) {
  const spendableAccounts: AccountRow[] = [];
  const protectedAccounts: AccountRow[] = [];
  let spendableBalancePaise = 0;
  let protectedBalancePaise = 0;

  for (const row of accounts) {
    if (row.data.isArchived) continue;
    if (isAccountProtected(row.data)) {
      protectedAccounts.push(row);
      protectedBalancePaise += row.data.balance;
    } else {
      spendableAccounts.push(row);
      spendableBalancePaise += row.data.balance;
    }
  }

  return {
    spendableBalancePaise,
    protectedBalancePaise,
    netWorthPaise: spendableBalancePaise + protectedBalancePaise,
    spendableAccounts,
    protectedAccounts,
    spendableCount: spendableAccounts.length,
    protectedCount: protectedAccounts.length,
  };
}

export function withProtectedFlag(account: Data<'accounts'>, nextProtected: boolean): Data<'accounts'> {
  return { ...account, isProtected: nextProtected };
}
