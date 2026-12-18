import type { Cache } from './cache';
import type { Ledger } from './ledger';
import { models, type Entry, type Iou } from './model';

export type SplitShare = {
  person: string;
  owedPaise: number;
};

export type SplitInput = {
  totalPaise: number;
  mySharePaise: number;
  person?: string;
  splits?: SplitShare[];
  note: string;
  accountId: string;
  categoryId: string;
  occurredAt: string;
  monthKey: string;
};

/** Divide `totalPaise` across `ways` people, distributing any remainder paise across others' shares. */
export function equalSplit(totalPaise: number, ways: number) {
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    throw Error('Enter a valid total amount.');
  }
  if (!Number.isSafeInteger(ways) || ways < 2) {
    throw Error('Split requires at least 2 people.');
  }
  const base = Math.floor(totalPaise / ways);
  const rem = totalPaise - base * ways;
  const shares = Array.from({ length: ways - 1 }, (_, i) => (i < rem ? base + 1 : base));
  return { mySharePaise: base, shares };
}

/** Create a split expense: only `mySharePaise` hits budget/expense, while each person's share sits in Pending IOUs. */
export function createSplitExpense(ledger: Ledger, input: SplitInput) {
  const note = input.note.trim();
  if (!Number.isSafeInteger(input.totalPaise) || input.totalPaise <= 0) {
    throw Error('Enter a valid total amount.');
  }
  if (
    !Number.isSafeInteger(input.mySharePaise) ||
    input.mySharePaise < 0 ||
    input.mySharePaise >= input.totalPaise
  ) {
    throw Error('Your share must be less than the total.');
  }
  const rawEntries = input.splits ?? [
    { person: input.person ?? '', owedPaise: input.totalPaise - input.mySharePaise },
  ];
  if (!rawEntries.length) throw Error('Add at least one person.');
  const entries = rawEntries.map((entry, idx) => {
    const name = entry.person.trim();
    if (!name) {
      throw Error(rawEntries.length === 1 ? 'Enter who owes you.' : `Enter name for person ${idx + 1}.`);
    }
    if (name.length > 100) throw Error('Name must be 100 characters or less.');
    if (!Number.isSafeInteger(entry.owedPaise) || entry.owedPaise <= 0) {
      throw Error(`Enter a positive amount for ${name}.`);
    }
    return { person: name, owedPaise: entry.owedPaise };
  });

  const totalOwed = entries.reduce((sum, e) => sum + e.owedPaise, 0);
  if (input.mySharePaise + totalOwed !== input.totalPaise) {
    throw Error('Split shares must add up to the total.');
  }

  const account = ledger.cache.list('accounts').find((a) => a.id === input.accountId);
  if (!account || account.data.isArchived) throw Error('Select an active account.');
  const category = ledger.cache
    .list('categories')
    .find((c) => c.id === input.categoryId && !c.data.redirect && c.data.kind === 'expense');
  if (!category) throw Error('Choose an expense category.');

  const txNote = [note, `Split with ${entries.map((e) => e.person).join(', ')}`]
    .filter(Boolean)
    .join(' · ');

  let txEntry: Entry | null = null;
  if (input.mySharePaise > 0) {
    txEntry = models.transactions.parse({
      type: 'expense',
      amountPaise: input.mySharePaise,
      accountId: input.accountId,
      toAccountId: null,
      categoryId: input.categoryId,
      note: txNote,
      occurredAt: input.occurredAt,
      monthKey: input.monthKey,
      recurringId: null,
      deletedAt: null,
    });
  }

  // Validate all IOU schemas before saving the linked expense so partial failures don't occur.
  const buildIou = (entry: SplitShare, transactionId: string | null): Iou =>
    models.ious.parse({
      person: entry.person,
      note,
      totalPaise: input.totalPaise,
      mySharePaise: input.mySharePaise,
      owedPaise: entry.owedPaise,
      accountId: input.accountId,
      categoryId: input.categoryId,
      transactionId,
      status: 'pending',
      settledAccountId: null,
      settledAt: null,
      createdAt: input.occurredAt,
      deletedAt: null,
    });
  entries.forEach((entry) => buildIou(entry, null));

  const txId = txEntry ? ledger.save('transactions', txEntry) : null;
  const iouIds = entries.map((entry) => ledger.save('ious', buildIou(entry, txId)));
  return {
    txId,
    iouId: iouIds[0],
    iouIds,
    owedPaise: totalOwed,
    mySharePaise: input.mySharePaise,
  };
}

/** Mark a pending IOU as settled and credit `owedPaise` to `settledAccountId`. */
export function settleIou(
  ledger: Ledger,
  id: string,
  settledAccountId: string,
  now = new Date(),
) {
  const existing = ledger.cache.list('ious').find((r) => r.id === id);
  if (!existing || existing.data.deletedAt) throw Error('IOU not found.');
  if (existing.data.status === 'settled') throw Error('IOU already settled.');
  const target = ledger.cache.list('accounts').find((a) => a.id === settledAccountId);
  if (!target || target.data.isArchived) throw Error('Select an active account.');

  const updated: Iou = models.ious.parse({
    ...existing.data,
    status: 'settled',
    settledAccountId,
    settledAt: now.toISOString(),
  });
  ledger.save('ious', updated, id);
  return updated;
}

/** Soft-delete an IOU and reverse its net account balance impact. */
export function deleteIou(ledger: Ledger, id: string) {
  const existing = ledger.cache.list('ious').find((r) => r.id === id);
  if (!existing || existing.data.deletedAt) throw Error('IOU not found.');
  const updated: Iou = models.ious.parse({
    ...existing.data,
    deletedAt: Date.now(),
  });
  ledger.save('ious', updated, id);
  return updated;
}

/** Summarize non-deleted pending and settled IOUs sorted newest-first. */
export function summarizeIous(cache: Cache) {
  const rows = cache.list('ious').filter((r) => !r.data.deletedAt);
  const pending = rows
    .filter((r) => r.data.status === 'pending')
    .sort((a, b) => b.data.createdAt.localeCompare(a.data.createdAt));
  const settled = rows
    .filter((r) => r.data.status === 'settled')
    .sort((a, b) =>
      (b.data.settledAt ?? b.data.createdAt).localeCompare(a.data.settledAt ?? a.data.createdAt),
    );
  const pendingTotalPaise = pending.reduce((sum, r) => sum + r.data.owedPaise, 0);
  return { pending, settled, pendingTotalPaise };
}
