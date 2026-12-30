import {
  collection,
  getDocFromServer,
  doc,
  documentId,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  startAfter,
  where,
  writeBatch,
  type Firestore,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  deltas,
  impulseGoalDeltas,
  iouDeltas,
  key,
  kinds,
  models,
  month,
  seeds,
  validate,
  type Data,
  type Kind,
} from './model';

export type Change = {
  kind: Kind;
  id: string;
  revision: string;
  previous: string | null;
  data: unknown;
  date: string;
};
export const pageSize = 50;
export function owner(db: Firestore, uid: string) {
  return doc(db, 'users', key.parse(uid));
}

export async function seed(db: Firestore, uid: string) {
  const root = owner(db, uid);
  await runTransaction(db, async (tx) => {
    if ((await tx.get(root)).exists()) throw Error('Deletion pending');
    if ((await tx.get(doc(root, 'profile', 'settings'))).exists()) return;
    const now = Date.now();
    for (const row of seeds(now)) {
      tx.set(doc(root, row.kind, row.id), { ...row.data, revision: 'seed', updatedAt: now });
    }
  });
}

export async function page(
  db: Firestore,
  uid: string,
  kind: Kind,
  period: string,
  cursor?: QueryDocumentSnapshot,
  accountId?: string,
) {
  const constraints =
    kind === 'transactions'
      ? [
          accountId
            ? where('accountId', '==', key.parse(accountId))
            : where('monthKey', '==', month.parse(period)),
          orderBy('occurredAt', 'desc'),
        ]
      : kind === 'budgets'
        ? [where('monthKey', '==', month.parse(period))]
        : [];
  const q = query(
    collection(owner(db, uid), kind),
    ...constraints,
    orderBy(documentId(), kind === 'transactions' ? 'desc' : 'asc'),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(pageSize),
  );
  return (await getDocsFromServer(q)).docs;
}

export async function readMonth(db: Firestore, uid: string, period: string) {
  const root = owner(db, uid);
  const rows: Change[] = [];
  for (const kind of kinds) {
    if (kind === 'profile') {
      const profile = await getDocFromServer(doc(root, 'profile', 'settings'));
      if (!profile.exists()) throw Error('Missing profile');
      const { revision, updatedAt, ...data } = profile.data();
      rows.push({
        kind,
        id: 'settings',
        revision,
        previous: null,
        date: '',
        data: validate(kind, 'settings', data),
      });
      continue;
    }
    let cursor: QueryDocumentSnapshot | undefined;
    do {
      const docs = await page(db, uid, kind, period, cursor);
      for (const snapshot of docs) {
        const { revision, updatedAt, ...data } = snapshot.data();
        rows.push({
          kind,
          id: snapshot.id,
          revision,
          previous: null,
          date: '',
          data: validate(kind, snapshot.id, data),
        });
      }
      cursor = docs.length === pageSize ? docs[docs.length - 1] : undefined;
    } while (cursor);
  }
  return rows;
}

// Compare revisions inside the same transaction as derived totals. A repeated commit
// after Android kills the process must never increment the balances twice.
export async function commit(db: Firestore, uid: string, change: Change) {
  const root = owner(db, uid);
  const { kind, id, revision, previous, data, date } = change;
  const ref = doc(root, kind, key.parse(id));
  const stamp = { revision, updatedAt: Date.now() };
  await runTransaction(db, async (tx) => {
    const before = (await tx.get(ref)).data();
    if (before?.revision === revision || (!before && data === null)) return;
    // Merge only user preferences so another device's streak survives an offline change.
    if (kind === 'profile' && data && before) {
      const parsed = models.profile.parse(data);
      tx.update(ref, {
        theme: parsed.theme,
        dailyReminderTime: parsed.dailyReminderTime,
        ...stamp,
      });
      return;
    }
    if ((before?.revision ?? null) !== previous) throw Error('Revision conflict');
    if (data === null) {
      if (!['accounts', 'budgets', 'goals', 'recurring'].includes(kind)) throw Error('Archive required');
      tx.delete(ref);
      return;
    }
    const value = validate(kind, id, data);
    if (kind === 'transactions') {
      const next = models.transactions.parse(value);
      const { revision: rev, updatedAt, ...old } = before ?? {};
      const { balances, usage } = deltas(before ? models.transactions.parse(old) : null, next);
      const writes: Array<() => void> = [];
      for (const [account, amount] of balances) {
        const r = doc(root, 'accounts', account);
        const a = (await tx.get(r)).data();
        if (!a || (a.isArchived && !next.deletedAt)) throw Error('Account unavailable');
        writes.push(() =>
          tx.update(r, {
            balance: models.accounts.shape.balance.parse(a.balance + amount),
            ...stamp,
          }),
        );
      }
      for (const [category, amount] of usage) {
        const r = doc(root, 'categories', category);
        const c = (await tx.get(r)).data();
        if (!c || (next.categoryId === category && next.type !== c.kind))
          throw Error('Invalid category');
        writes.push(() =>
          tx.update(r, {
            usageCount: models.categories.shape.usageCount.parse(Math.max(0, c.usageCount + amount)),
            ...stamp,
          }),
        );
      }
      if (next.recurringId) {
        const prevTx = before ? models.transactions.parse(old) : null;
        const activating = (!prevTx?.recurringId || !!prevTx.deletedAt) && !next.deletedAt;
        const deactivating = !!prevTx && !prevTx.deletedAt && !!next.deletedAt;
        if (activating || deactivating) {
          const bill = doc(root, 'recurring', next.recurringId);
          const existing = (await tx.get(bill)).data();
          if (activating) {
            if (!existing || existing.lastPaidMonth === next.monthKey) throw Error('Already paid');
            const nextLastPaid =
              !existing.lastPaidMonth || next.monthKey > existing.lastPaidMonth
                ? next.monthKey
                : existing.lastPaidMonth;
            writes.push(() => tx.update(bill, { lastPaidMonth: nextLastPaid, ...stamp }));
          } else if (deactivating && existing && existing.lastPaidMonth === next.monthKey) {
            writes.push(() => tx.update(bill, { lastPaidMonth: null, ...stamp }));
          }
        }
      }
      if (!before) {
        const profile = doc(root, 'profile', 'settings');
        const p = (await tx.get(profile)).data();
        if (!p) throw Error('Missing settings');
        if (!p.lastLogDate || date > p.lastLogDate) {
          const consecutive = Date.parse(date) - Date.parse(p.lastLogDate) === 86400000;
          writes.push(() =>
            tx.update(profile, {
              lastLogDate: date,
              streakCount: consecutive ? p.streakCount + 1 : 1,
              ...stamp,
            }),
          );
        }
      }
      writes.forEach((write) => write());
    }
    if (kind === 'ious') {
      const next = models.ious.parse(value);
      const { revision: rev, updatedAt, ...old } = before ?? {};
      const balances = iouDeltas(before ? models.ious.parse(old) : null, next);
      const writes: Array<() => void> = [];
      for (const [account, amount] of balances) {
        const r = doc(root, 'accounts', account);
        const a = (await tx.get(r)).data();
        if (!a || (a.isArchived && !next.deletedAt)) throw Error('Account unavailable');
        writes.push(() =>
          tx.update(r, {
            balance: models.accounts.shape.balance.parse(a.balance + amount),
            ...stamp,
          }),
        );
      }
      writes.forEach((write) => write());
    }
    if (kind === 'impulses') {
      const next = models.impulses.parse(value);
      const { revision: rev, updatedAt, ...old } = before ?? {};
      const goalDeltas = impulseGoalDeltas(before ? models.impulses.parse(old) : null, next);
      const writes: Array<() => void> = [];
      for (const [goalId, amount] of goalDeltas) {
        const r = doc(root, 'goals', goalId);
        const g = (await tx.get(r)).data();
        if (amount > 0 && !g) throw Error('Savings jar unavailable');
        if (g) {
          writes.push(() =>
            tx.update(r, {
              savedPaise: models.goals.shape.savedPaise.parse(Math.max(0, g.savedPaise + amount)),
              ...stamp,
            }),
          );
        }
      }
      writes.forEach((write) => write());
    }
    tx.set(ref, { ...value, ...stamp });
  });
}

export async function wipeCloud(db: Firestore, uid: string) {
  const root = owner(db, uid);
  await setDoc(root, { deleting: true });
  for (const kind of kinds) {
    if (kind === 'profile') continue;
    for (;;) {
      const batch = writeBatch(db);
      const docs = await getDocsFromServer(query(collection(root, kind), limit(100)));
      if (docs.empty) break;
      docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
  const final = writeBatch(db);
  final.delete(doc(root, 'profile', 'settings'));
  final.delete(root);
  await final.commit();
}

// Only explicit exports traverse all months. Each read stays within the rules' page limit.
export async function collect<K extends Exclude<Kind, 'profile'>>(
  db: Firestore,
  uid: string,
  kind: K,
  period?: string,
) {
  const result: { id: string; data: Data<K> }[] = [];
  let cursor: QueryDocumentSnapshot | undefined;
  do {
    const q = query(
      collection(owner(db, uid), kind),
      ...(period ? [where('monthKey', '==', month.parse(period))] : []),
      orderBy(documentId()),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(pageSize),
    );
    const docs = await getDocsFromServer(q);
    for (const snap of docs.docs) {
      const { revision, updatedAt, ...data } = snap.data();
      result.push({ id: snap.id, data: validate(kind, snap.id, data) });
    }
    cursor = docs.size === pageSize ? docs.docs[docs.size - 1] : undefined;
  } while (cursor);
  return result;
}
