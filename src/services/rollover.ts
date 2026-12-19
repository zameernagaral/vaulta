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

/** Computes unspent budget per category eligible for rollover into a Savings Jar. */
export function summarizeRollover(
  s: Pick<ReturnType<typeof entryView>, 'period' | 'categories' | 'limits' | 'spent'>,
): RolloverSummary {
  const items: RolloverItem[] = [];
  let totalUnspentPaise = 0;

  for (const cat of s.categories) {
    if (cat.data.kind !== 'expense') continue;
    const limitPaise = s.limits.get(cat.id) ?? 0;
    if (limitPaise <= 0) continue;
    const spentPaise = s.spent.get(cat.id) ?? 0;
    const unspentPaise = Math.max(0, limitPaise - spentPaise);
    if (unspentPaise <= 0) continue;
    totalUnspentPaise += unspentPaise;
    items.push({
      categoryId: cat.id,
      name: cat.data.name,
      limitPaise,
      spentPaise,
      unspentPaise,
    });
  }

  items.sort((a, b) => b.unspentPaise - a.unspentPaise);
  return { period: s.period, items, totalUnspentPaise };
}

/** Sweeps an unspent budget amount directly into a target Savings Jar goal. */
export function sweepRolloverToJar(
  ledger: Pick<Ledger, 'cache' | 'save'>,
  goalId: string,
  amountPaise: number,
): number {
  const clean = Math.trunc(amountPaise);
  if (!(clean > 0)) throw Error('Enter a positive rollover amount');
  const row = ledger.cache.list('goals').find((g) => g.id === goalId);
  if (!row) throw Error('Choose a savings jar');
  const nextSaved = row.data.savedPaise + clean;
  ledger.save('goals', { ...row.data, savedPaise: nextSaved }, row.id);
  return nextSaved;
}
