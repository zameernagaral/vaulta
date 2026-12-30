import { z } from 'zod';

export const key = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
export const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const label = z.string().trim().min(1).max(100);
const money = z.int().nonnegative();
const entry = z
  .strictObject({
    type: z.enum(['expense', 'income', 'transfer']),
    amountPaise: money.positive(),
    accountId: key,
    toAccountId: key.nullable(),
    categoryId: key.nullable(),
    note: z.string().max(500),
    occurredAt: z.iso.datetime(),
    monthKey: month,
    recurringId: key.nullable(),
    linkedExpenseId: key.nullable().optional(),
    deletedAt: z.int().positive().nullable(),
  })
  .refine((t) =>
    (t.type === 'transfer'
      ? !!t.toAccountId && t.toAccountId !== t.accountId && !t.categoryId
      : !!t.categoryId && !t.toAccountId) && (!t.linkedExpenseId || t.type === 'income'),
  );

export const models = {
  profile: z.strictObject({
    currency: z.literal('INR'),
    theme: z.enum(['automatic', 'dark', 'light']),
    biometricLock: z.boolean(),
    dailyReminderTime: z.string().nullable(),
    streakCount: money,
    lastLogDate: z.iso.date().nullable(),
    seededAt: z.int().positive(),
    schemaVersion: z.literal(1),
  }),
  accounts: z.strictObject({
    name: label,
    type: z.enum(['bank', 'cash', 'wallet', 'emergency', 'investment']),
    openingBalance: z.int(),
    balance: z.int(),
    accentTheme: label,
    sortOrder: money,
    isArchived: z.boolean(),
    isProtected: z.boolean().optional(),
  }),
  categories: z.strictObject({
    name: label,
    kind: z.enum(['income', 'expense']),
    icon: label,
    color: label,
    usageCount: money,
    isSystem: z.boolean(),
    redirect: key.optional(),
  }),
  transactions: entry,
  budgets: z.strictObject({ monthKey: month, categoryId: key, limitPaise: money.positive() }),
  recurring: z.strictObject({
    title: label,
    type: z.enum(['income', 'expense']),
    amountPaise: money.positive(),
    accountId: key,
    categoryId: key,
    dayOfMonth: z.int().min(1).max(31),
    lastPaidMonth: month.nullable(),
    isActive: z.boolean(),
    frequency: z.enum(['monthly', 'quarterly', 'annual']).optional(),
  }),
  goals: z.strictObject({
    title: label,
    targetPaise: money.positive(),
    savedPaise: money,
    targetDate: z.iso.date().nullable(),
    color: label,
    icon: label,
    linkedAccountId: key.nullable().optional(),
  }),
  ious: z
    .strictObject({
      person: label,
      note: z.string().max(500),
      totalPaise: money.positive(),
      mySharePaise: money,
      owedPaise: money.positive(),
      accountId: key,
      categoryId: key,
      transactionId: key.nullable(),
      status: z.enum(['pending', 'settled']),
      settledAccountId: key.nullable(),
      settledAt: z.iso.datetime().nullable(),
      createdAt: z.iso.datetime(),
      deletedAt: z.int().positive().nullable(),
    })
    .refine(
      (i) =>
        i.mySharePaise + i.owedPaise <= i.totalPaise &&
        (i.status === 'pending'
          ? !i.settledAccountId && !i.settledAt
          : !!i.settledAccountId && !!i.settledAt),
    ),
  impulses: z
    .strictObject({
      title: label,
      amountPaise: money.positive(),
      note: z.string().max(500),
      categoryId: key.nullable(),
      createdAt: z.iso.datetime(),
      expiresAt: z.iso.datetime(),
      status: z.enum(['cooling', 'skipped', 'bought']),
      goalId: key.nullable(),
      resolvedAt: z.iso.datetime().nullable(),
      deletedAt: z.int().positive().nullable(),
    })
    .refine(
      (item) =>
        Date.parse(item.expiresAt) > Date.parse(item.createdAt) &&
        (item.status === 'cooling'
          ? !item.goalId && !item.resolvedAt
          : item.status === 'skipped'
            ? !!item.goalId && !!item.resolvedAt
            : !item.goalId && !!item.resolvedAt),
    ),
};
export type Kind = keyof typeof models;
export type Data<K extends Kind> = z.infer<(typeof models)[K]>;
export type Entry = Data<'transactions'>;
export type Iou = Data<'ious'>;
export type Impulse = Data<'impulses'>;
export const kinds = Object.keys(models) as Kind[];
const ACCOUNT_TYPES = new Set(['bank', 'cash', 'wallet', 'emergency', 'investment']);

export function validate<K extends Kind>(kind: K, id: string, value: unknown): Data<K> {
  key.parse(id);
  let normalized = value;
  if (kind === 'accounts' && value && typeof value === 'object') {
    const { statementDay, dueDay, creditLimitPaise, ...rest } = value as Record<string, unknown>;
    void statementDay;
    void dueDay;
    void creditLimitPaise;
    normalized = {
      ...rest,
      type: typeof rest.type === 'string' && ACCOUNT_TYPES.has(rest.type) ? rest.type : 'bank',
    };
  }
  const data = models[kind].parse(normalized);
  if (kind === 'profile' && id !== 'settings') throw Error('Invalid profile');
  if ('limitPaise' in data && id !== data.monthKey + '_' + data.categoryId)
    throw Error('Invalid budget key');
  return data as Data<K>;
}

export function seeds(now: number) {
  const accounts = [
    ['Cash', 'cash', 'obsidian-matte'],
    ['Savings', 'bank', 'brushed-gold'],
    ['UPI Lite', 'wallet', 'slate-titanium'],
    ['Amazon Pay', 'wallet', 'carbon-amber'],
    ['Payzapp Wallet', 'wallet', 'cobalt-steel'],
    ['Indian Bank EF', 'emergency', 'emerald-vault'],
    ['Investment', 'investment', 'graphite-platinum'],
  ];
  const categories = [
    'Food & Dining',
    'Snacks & Tea',
    'Groceries',
    'Transport & Fuel',
    'Bills & Recharge',
    'Shopping',
    'Health & Pharmacy',
    'Entertainment',
    'Subscriptions',
    'Travel',
    'Gifts & Family',
    'Other Expense',
    'Salary',
    'Freelance',
    'Refund & Cashback',
    'Dividends & Interest',
    'Other Income',
  ];
  return [
    {
      kind: 'profile',
      id: 'settings',
      data: models.profile.parse({
        currency: 'INR',
        theme: 'automatic',
        biometricLock: false,
        dailyReminderTime: null,
        streakCount: 0,
        lastLogDate: null,
        seededAt: now,
        schemaVersion: 1,
      }),
    },
    ...accounts.map(([name, type, accentTheme], sortOrder) => ({
      kind: 'accounts' as const,
      id: 'account_' + sortOrder,
      data: models.accounts.parse({
        name,
        type,
        accentTheme,
        sortOrder,
        openingBalance: 0,
        balance: 0,
        isArchived: false,
        isProtected: type === 'emergency' || type === 'investment',
      }),
    })),
    ...categories.map((name, i) => ({
      kind: 'categories' as const,
      id: 'category_' + i,
      data: models.categories.parse({
        name,
        kind: i < 12 ? 'expense' : 'income',
        icon: 'sell',
        color: 'metal',
        usageCount: 0,
        isSystem: true,
      }),
    })),
  ] as const;
}

export function localDate(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function deltas(old: Entry | null, next: Entry | null) {
  const balances = new Map<string, number>();
  const usage = new Map<string, number>();
  for (const [t, sign] of [
    [old, -1],
    [next, 1],
  ] as const) {
    if (!t || t.deletedAt) continue;
    const amount = t.amountPaise * sign;
    balances.set(
      t.accountId,
      (balances.get(t.accountId) ?? 0) + (t.type === 'income' ? amount : -amount),
    );
    if (t.toAccountId) balances.set(t.toAccountId, (balances.get(t.toAccountId) ?? 0) + amount);
    if (t.categoryId) usage.set(t.categoryId, (usage.get(t.categoryId) ?? 0) + sign);
  }
  for (const [k, v] of balances) if (v === 0) balances.delete(k);
  for (const [k, v] of usage) if (v === 0) usage.delete(k);
  return { balances, usage };
}

export function iouDeltas(old: Iou | null, next: Iou | null) {
  const balances = new Map<string, number>();
  const add = (accountId: string, delta: number) =>
    balances.set(accountId, (balances.get(accountId) ?? 0) + delta);
  for (const [i, sign] of [
    [old, -1],
    [next, 1],
  ] as const) {
    if (!i || i.deletedAt) continue;
    add(i.accountId, -i.owedPaise * sign);
    if (i.status === 'settled' && i.settledAccountId) {
      add(i.settledAccountId, i.owedPaise * sign);
    }
  }
  for (const [accountId, delta] of balances) {
    if (delta === 0) balances.delete(accountId);
  }
  return balances;
}

export function impulseGoalDeltas(old: Impulse | null, next: Impulse | null) {
  const goals = new Map<string, number>();
  const add = (goalId: string, delta: number) =>
    goals.set(goalId, (goals.get(goalId) ?? 0) + delta);
  for (const [item, sign] of [
    [old, -1],
    [next, 1],
  ] as const) {
    if (!item || item.deletedAt) continue;
    if (item.status === 'skipped' && item.goalId) {
      add(item.goalId, item.amountPaise * sign);
    }
  }
  for (const [goalId, delta] of goals) {
    if (delta === 0) goals.delete(goalId);
  }
  return goals;
}
