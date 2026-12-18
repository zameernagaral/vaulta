import type { Cache } from './cache';
import type { Ledger } from './ledger';
import { models, type Impulse } from './model';

export const COOLDOWN_HOURS = 48;
export const COOLDOWN_MS = COOLDOWN_HOURS * 60 * 60 * 1000;

export type ImpulseInput = {
  title: string;
  amountPaise: number;
  note?: string;
  categoryId?: string | null;
  now?: Date;
};

/** Compute 48-hour cool-down progress, remaining milliseconds, and a concise timer label. */
export function cooldownProgress(
  item: Pick<Impulse, 'createdAt' | 'expiresAt'>,
  nowMs = Date.now(),
) {
  const startMs = Date.parse(item.createdAt);
  const endMs = Date.parse(item.expiresAt);
  const totalMs = Math.max(1, endMs - startMs);
  const elapsedMs = Math.max(0, Math.min(totalMs, nowMs - startMs));
  const remainingMs = Math.max(0, endMs - nowMs);
  const progress = Math.max(0, Math.min(1, elapsedMs / totalMs));
  const isReady = remainingMs === 0;

  let label = 'Ready to decide';
  if (!isReady) {
    if (remainingMs >= 3_600_000) {
      const hours = Math.floor(remainingMs / 3_600_000);
      const mins = Math.floor((remainingMs % 3_600_000) / 60_000);
      label = `${hours}h ${mins}m left`;
    } else if (remainingMs >= 60_000) {
      const mins = Math.floor(remainingMs / 60_000);
      label = `${mins}m left`;
    } else {
      label = '<1m left';
    }
  }

  return { totalMs, elapsedMs, remainingMs, progress, isReady, label };
}

/** Lock a tempted purchase in the 48-hour Impulse Cool-Down Vault. */
export function createImpulse(ledger: Ledger, input: ImpulseInput) {
  const title = input.title.trim();
  if (!title) throw Error('Enter what you are tempted to buy.');
  if (title.length > 100) throw Error('Name must be 100 characters or less.');
  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0) {
    throw Error('Enter a positive amount.');
  }
  const note = (input.note ?? '').trim();
  if (note.length > 500) throw Error('Note must be 500 characters or less.');

  let categoryId: string | null = input.categoryId ?? null;
  if (categoryId) {
    const category = ledger.cache
      .list('categories')
      .find((c) => c.id === categoryId && !c.data.redirect && c.data.kind === 'expense');
    if (!category) throw Error('Choose an expense category.');
  }

  const now = input.now ?? new Date();
  const expiresAt = new Date(now.getTime() + COOLDOWN_MS);
  const data = models.impulses.parse({
    title,
    amountPaise: input.amountPaise,
    note,
    categoryId,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    status: 'cooling',
    goalId: null,
    resolvedAt: null,
    deletedAt: null,
  });

  const id = ledger.save('impulses', data);
  return { id, data };
}

/** Move an expired cool-down item's exact ₹ amount into a Savings Goal jar. */
export function skipImpulseToGoal(
  ledger: Ledger,
  id: string,
  goalId: string,
  now = new Date(),
) {
  const existing = ledger.cache.list('impulses').find((r) => r.id === id);
  if (!existing || existing.data.deletedAt) throw Error('Impulse item not found.');
  if (existing.data.status !== 'cooling') throw Error('This impulse is already resolved.');
  if (now.getTime() < Date.parse(existing.data.expiresAt)) {
    throw Error('Wait for the 48h timer to finish before skipping.');
  }

  const goal = ledger.cache.list('goals').find((g) => g.id === goalId);
  if (!goal) throw Error('Choose a savings jar.');

  const updated = models.impulses.parse({
    ...existing.data,
    status: 'skipped',
    goalId,
    resolvedAt: now.toISOString(),
  });
  ledger.save('impulses', updated, id);

  return {
    impulse: updated,
    goalId,
    goalTitle: goal.data.title,
    previousSavedPaise: goal.data.savedPaise,
    newSavedPaise: goal.data.savedPaise + existing.data.amountPaise,
    targetPaise: goal.data.targetPaise,
  };
}

/** Mark a cooling impulse as bought without crediting any Savings Goal jar. */
export function markImpulseBought(ledger: Ledger, id: string, now = new Date()) {
  const existing = ledger.cache.list('impulses').find((r) => r.id === id);
  if (!existing || existing.data.deletedAt) throw Error('Impulse item not found.');
  if (existing.data.status !== 'cooling') throw Error('This impulse is already resolved.');

  const updated = models.impulses.parse({
    ...existing.data,
    status: 'bought',
    goalId: null,
    resolvedAt: now.toISOString(),
  });
  ledger.save('impulses', updated, id);
  return updated;
}

/** Soft-delete an impulse item and reverse any Savings Goal contribution if it was skipped. */
export function deleteImpulse(ledger: Ledger, id: string) {
  const existing = ledger.cache.list('impulses').find((r) => r.id === id);
  if (!existing || existing.data.deletedAt) throw Error('Impulse item not found.');
  const updated = models.impulses.parse({
    ...existing.data,
    deletedAt: Date.now(),
  });
  ledger.save('impulses', updated, id);
  return updated;
}

/** Summarize non-deleted impulse items into ready, cooling, skipped (wins), and bought buckets. */
export function summarizeImpulses(cache: Cache, nowMs = Date.now()) {
  const rows = cache.list('impulses').filter((r) => !r.data.deletedAt);

  const coolingAll = rows.filter((r) => r.data.status === 'cooling');
  const ready = coolingAll
    .filter((r) => nowMs >= Date.parse(r.data.expiresAt))
    .sort((a, b) => a.data.expiresAt.localeCompare(b.data.expiresAt));
  const cooling = coolingAll
    .filter((r) => nowMs < Date.parse(r.data.expiresAt))
    .sort((a, b) => a.data.expiresAt.localeCompare(b.data.expiresAt));

  const skipped = rows
    .filter((r) => r.data.status === 'skipped')
    .sort((a, b) =>
      (b.data.resolvedAt ?? b.data.createdAt).localeCompare(a.data.resolvedAt ?? a.data.createdAt),
    );
  const bought = rows
    .filter((r) => r.data.status === 'bought')
    .sort((a, b) =>
      (b.data.resolvedAt ?? b.data.createdAt).localeCompare(a.data.resolvedAt ?? a.data.createdAt),
    );

  const totalSavedPaise = skipped.reduce((sum, r) => sum + r.data.amountPaise, 0);
  const coolingTotalPaise =
    ready.reduce((sum, r) => sum + r.data.amountPaise, 0) +
    cooling.reduce((sum, r) => sum + r.data.amountPaise, 0);

  return {
    ready,
    cooling,
    skipped,
    bought,
    totalSavedPaise,
    coolingTotalPaise,
    readyCount: ready.length,
    coolingCount: cooling.length,
    skippedCount: skipped.length,
  };
}
