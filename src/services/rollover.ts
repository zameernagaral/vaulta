import * as SecureStore from 'expo-secure-store';
import type { Ledger } from './ledger';
import type { entryView } from './summary';

export type RolloverItem = {
  categoryId: string;
  name: string;
  limitPaise: number;
  spentPaise: number;
  unspentPaise: number;
};

export type RolloverSummary = {
  period: string;
  items: RolloverItem[];
  totalUnspentPaise: number;
};

const sweptMemory = new Map<string, number>();

function sweepKey(uid: string, period: string): string {
  return `vaulta.rollover.${uid}.${period}`.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export async function getSweptRolloverPaise(uid: string, period: string): Promise<number> {
  const key = sweepKey(uid, period);
  const cached = sweptMemory.get(key);
  if (cached !== undefined) return cached;
  try {
    const raw = await SecureStore.getItemAsync(key);
    const parsed = raw ? Number(raw) : 0;
    const value = Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
    sweptMemory.set(key, value);
    return value;
  } catch {
    return 0;
  }
}

export async function recordSweptRolloverPaise(
  uid: string,
  period: string,
  deltaPaise: number,
): Promise<number> {
  const clean = Math.trunc(deltaPaise);
  if (!(clean > 0)) return getSweptRolloverPaise(uid, period);
  const key = sweepKey(uid, period);
  const next = (await getSweptRolloverPaise(uid, period)) + clean;
  sweptMemory.set(key, next);
  try {
    await SecureStore.setItemAsync(key, String(next));
  } catch {
    // Keep in-memory guard active even if SecureStore is unavailable.
  }
  return next;
}

/** Computes net unspent budget eligible for rollover into a Savings Jar (over-budget categories offset under-budget ones). */
export function summarizeRollover(
  s: Pick<ReturnType<typeof entryView>, 'period' | 'categories' | 'limits' | 'spent'>,
): RolloverSummary {
  const items: RolloverItem[] = [];
  let totalLimitPaise = 0;
  let totalSpentPaise = 0;

  for (const cat of s.categories) {
    if (cat.data.kind !== 'expense') continue;
    const limitPaise = s.limits.get(cat.id) ?? 0;
    if (limitPaise <= 0) continue;
    const spentPaise = s.spent.get(cat.id) ?? 0;
    totalLimitPaise += limitPaise;
    totalSpentPaise += spentPaise;
    const unspentPaise = Math.max(0, limitPaise - spentPaise);
    if (unspentPaise <= 0) continue;
    items.push({
      categoryId: cat.id,
      name: cat.data.name,
      limitPaise,
      spentPaise,
      unspentPaise,
    });
  }

  items.sort((a, b) => b.unspentPaise - a.unspentPaise);
  const totalUnspentPaise = Math.max(0, totalLimitPaise - totalSpentPaise);
  return { period: s.period, items, totalUnspentPaise };
}

/** Sweeps an unspent budget amount directly into a target Savings Jar goal. */
export function sweepRolloverToJar(
  ledger: Pick<Ledger, 'cache' | 'save'>,
  goalId: string,
  amountPaise: number,
  maxAvailablePaise?: number,
): number {
  const clean = Math.trunc(amountPaise);
  if (!(clean > 0)) throw Error('Enter a positive rollover amount');
  if (maxAvailablePaise !== undefined && clean > maxAvailablePaise) {
    throw Error('Already swept this month’s unspent budget');
  }
  const row = ledger.cache.list('goals').find((g) => g.id === goalId);
  if (!row) throw Error('Choose a savings jar');
  if (row.data.linkedAccountId) {
    throw Error('Linked jars sync from their bank account. Transfer money to that account instead.');
  }
  const nextSaved = row.data.savedPaise + clean;
  ledger.save('goals', { ...row.data, savedPaise: nextSaved }, row.id);
  return nextSaved;
}
