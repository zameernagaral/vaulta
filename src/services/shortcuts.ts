import type { Cache } from './cache';
import type { Entry } from './model';
import { view } from './summary';

export type ShortcutActionId = 'quick_expense' | 'quick_income' | 'quick_transfer';

export type ShortcutSpec = {
  readonly id: ShortcutActionId;
  readonly type: Entry['type'];
  readonly shortLabel: string;
  readonly longLabel: string;
  readonly subtitle: string;
  readonly deepLink: string;
  readonly iconName: 'ic_shortcut_expense' | 'ic_shortcut_income' | 'ic_shortcut_transfer';
  readonly shortLabelKey: 'shortcut_expense_short' | 'shortcut_income_short' | 'shortcut_transfer_short';
  readonly longLabelKey: 'shortcut_expense_long' | 'shortcut_income_long' | 'shortcut_transfer_long';
};

export type ParsedShortcut = {
  readonly id: ShortcutActionId;
  readonly type: Entry['type'];
  readonly source: 'shortcut';
};

export type ShortcutReadiness = {
  readonly ready: boolean;
  readonly activeAccountsCount: number;
  readonly defaultAccountName: string | null;
  readonly canTransfer: boolean;
  readonly topExpenseCategory: string | null;
  readonly topIncomeCategory: string | null;
};

export const SHORTCUT_SCHEME = 'vaulta';

export const APP_SHORTCUTS: readonly ShortcutSpec[] = [
  {
    id: 'quick_expense',
    type: 'expense',
    shortLabel: '+ Expense',
    longLabel: 'Add Expense',
    subtitle: 'Log a spend in 1 second',
    deepLink: 'vaulta://quick-add?type=expense&source=shortcut',
    iconName: 'ic_shortcut_expense',
    shortLabelKey: 'shortcut_expense_short',
    longLabelKey: 'shortcut_expense_long',
  },
  {
    id: 'quick_income',
    type: 'income',
    shortLabel: '+ Income',
    longLabel: 'Add Income',
    subtitle: 'Log salary, refund or credit',
    deepLink: 'vaulta://quick-add?type=income&source=shortcut',
    iconName: 'ic_shortcut_income',
    shortLabelKey: 'shortcut_income_short',
    longLabelKey: 'shortcut_income_long',
  },
  {
    id: 'quick_transfer',
    type: 'transfer',
    shortLabel: 'Transfer',
    longLabel: 'New Transfer',
    subtitle: 'Move money between wallets',
    deepLink: 'vaulta://quick-add?type=transfer&source=shortcut',
    iconName: 'ic_shortcut_transfer',
    shortLabelKey: 'shortcut_transfer_short',
    longLabelKey: 'shortcut_transfer_long',
  },
] as const;

export function isShortcutEntryType(value: unknown): value is Entry['type'] {
  return value === 'expense' || value === 'income' || value === 'transfer';
}

export function shortcutForType(type: Entry['type']): ShortcutSpec {
  return APP_SHORTCUTS.find((s) => s.type === type) ?? APP_SHORTCUTS[0];
}

export function buildShortcutUrl(type: Entry['type'], scheme: string = SHORTCUT_SCHEME): string {
  const cleanScheme = scheme.trim().toLowerCase() || SHORTCUT_SCHEME;
  return `${cleanScheme}://quick-add?type=${type}&source=shortcut`;
}

export function buildShortcutRoute(type: Entry['type']) {
  return {
    pathname: '/quick-add' as const,
    params: {
      type,
      source: 'shortcut' as const,
    },
  };
}

export function parseShortcutUrl(url: string | null | undefined): ParsedShortcut | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const match = /^([a-z][a-z0-9+.-]*):\/\/([^?#]*)(?:\?([^#]*))?(?:#.*)?$/i.exec(trimmed);
  if (!match) return null;

  const scheme = match[1].toLowerCase();
  if (scheme !== SHORTCUT_SCHEME) return null;

  const routePath = match[2].replace(/^\/+|\/+$/g, '').toLowerCase();
  if (routePath !== 'quick-add') return null;

  const query = match[3] ?? '';
  if (!query) return null;

  const params = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(query).entries()) {
    params.set(key.trim().toLowerCase(), value);
  }
  const rawSource = params.get('source')?.trim().toLowerCase();
  if (rawSource !== 'shortcut') return null;

  const rawType = params.get('type')?.trim().toLowerCase();
  if (!isShortcutEntryType(rawType)) return null;

  return {
    id: shortcutForType(rawType).id,
    type: rawType,
    source: 'shortcut',
  };
}

export function getShortcutBannerCopy(type: Entry['type']): { title: string; subtitle: string } {
  const titles: Record<Entry['type'], string> = {
    expense: 'Quick Expense',
    income: 'Quick Income',
    transfer: 'Quick Transfer',
  };
  return {
    title: titles[type],
    subtitle: 'Opened from Home shortcut',
  };
}

export function summarizeShortcutReadiness(cache: Cache): ShortcutReadiness {
  const s = view(cache);
  const activeAccounts = s.active;
  const lastUsed = activeAccounts.find((a) => a.id === s.records[0]?.data.accountId);
  const defaultAccount = lastUsed ?? activeAccounts[0] ?? null;
  const topExpense = s.categories.find((c) => c.data.kind === 'expense')?.data.name ?? null;
  const topIncome = s.categories.find((c) => c.data.kind === 'income')?.data.name ?? null;

  return {
    ready: activeAccounts.length > 0,
    activeAccountsCount: activeAccounts.length,
    defaultAccountName: defaultAccount?.data.name ?? null,
    canTransfer: activeAccounts.length >= 2,
    topExpenseCategory: topExpense,
    topIncomeCategory: topIncome,
  };
}
