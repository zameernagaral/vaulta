import { localDate, models, type Entry } from './model';
import type { Cache } from './cache';

export function prepareExpenseParser(cache: Cache) {
  const accounts = cache
    .list('accounts')
    .filter((a) => !a.data.isArchived)
    .sort((a, b) => b.data.name.length - a.data.name.length);
  const categories = cache.list('categories').filter((c) => !c.data.redirect && c.data.kind === 'expense');
  const aliases = categories.flatMap((c) =>
    [
      c.data.name,
      ...c.data.name.split(' & '),
      ...(c.data.name === 'Transport & Fuel' ? ['petrol'] : []),
    ].map((name) => ({ name: name.toLowerCase(), id: c.id })),
  ).sort((a, b) => b.name.length - a.name.length);
  return (draft: string, now = new Date()): Entry => {
    const match = /^(\d+)(?:\.(\d{1,2}))?\s+(.+)$/.exec(draft.trim().toLowerCase());
    if (!match) throw Error('Enter an amount, category and account.');
    const amountPaise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
    const words = match[3];
    const account = accounts.find((a) => words.endsWith(' ' + a.data.name.toLowerCase()));
    if (!account) throw Error('End with an account name.');
    const detail = words.slice(0, -account.data.name.length).trim();
    const category = aliases.find((c) => detail === c.name || detail.startsWith(c.name + ' '));
    if (!category) throw Error('Use an expense category.');
    return models.transactions.parse({
      type: 'expense',
      amountPaise,
      accountId: account.id,
      categoryId: category.id,
      note: detail.slice(category.name.length).trim(),
      toAccountId: null,
      monthKey: localDate(now).slice(0, 7),
      occurredAt: now.toISOString(),
      deletedAt: null,
      recurringId: null,
    });
  };
}

export function parseExpense(draft: string, cache: Cache, now = new Date()) {
  return prepareExpenseParser(cache)(draft, now);
}

export function budgetHealth(limit: number, spent: number, daysLeft: number) {
  if (![limit, spent, daysLeft].every((n) => Number.isSafeInteger(n) && n >= 0) || daysLeft === 0)
    throw Error('Invalid budget inputs');
  return {
    safeToday: Math.floor(Math.max(0, limit - spent) / daysLeft),
    level:
      limit === 0 ? 'unset' : spent >= limit ? 'reached' : spent / limit >= 0.8 ? 'near' : 'ok',
  };
}
