import type { SQLiteDatabase } from 'expo-sqlite';
import {
  deltas,
  impulseGoalDeltas,
  iouDeltas,
  key,
  localDate,
  models,
  month,
  validate,
  type Data,
  type Kind,
} from './model';
import type { Change } from './remote';

type Row = { payload: string };
type Item<K extends Kind> = { id: string; revision: string; data: Data<K> };
export class Cache {
  constructor(
    private db: SQLiteDatabase,
    readonly uid: string,
    public period: string,
  ) {
    key.parse(uid);
    month.parse(period);
    db.execSync('PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON');
    const version = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')!.user_version;
    if (version > 1) throw Error('Newer cache version');
    if (version === 0)
      db.withTransactionSync(() =>
        db.execSync(`
      CREATE TABLE ledger (uid TEXT, kind TEXT, id TEXT, period TEXT, payload TEXT NOT NULL, PRIMARY KEY(uid,kind,id));
      CREATE INDEX period_rows ON ledger(uid,period,kind);
      CREATE TABLE pending (seq INTEGER PRIMARY KEY,uid TEXT,payload TEXT NOT NULL);
      CREATE INDEX pending_uid ON pending(uid,seq);
      CREATE TABLE loaded (uid TEXT, period TEXT, PRIMARY KEY(uid,period));
      PRAGMA user_version=1;
    `),
      );
  }
  get ready() {
    return !!this.db.getFirstSync(
      'SELECT 1 FROM loaded WHERE uid=? AND period=?',
      this.uid,
      this.period,
    );
  }
  list<K extends Kind>(kind: K): Item<K>[] {
    const period = kind === 'transactions' || kind === 'budgets' ? this.period : '';
    return this.db
      .getAllSync<Row>(
        'SELECT payload FROM ledger WHERE uid=? AND period=? AND kind=?',
        this.uid,
        period,
        kind,
      )
      .map(({ payload }) => {
        const { id, revision, data } = JSON.parse(payload);
        return { id, revision, data: validate(kind, id, data) };
      });
  }
  private get<K extends Kind>(kind: K, id: string): Item<K> | undefined {
    const row = this.db.getFirstSync<Row>(
      'SELECT payload FROM ledger WHERE uid=? AND kind=? AND id=?',
      this.uid,
      kind,
      id,
    );
    return row ? JSON.parse(row.payload) : undefined;
  }
  findTransaction(id: string) {
    return this.get('transactions', id);
  }
  private put(kind: Kind, id: string, revision: string, data: unknown) {
    if (data === null) {
      this.db.runSync('DELETE FROM ledger WHERE uid=? AND kind=? AND id=?', this.uid, kind, id);
      return;
    }
    const parsed = validate(kind, id, data);
    this.db.runSync(
      'INSERT OR REPLACE INTO ledger VALUES (?,?,?,?,?)',
      this.uid,
      kind,
      id,
      'monthKey' in parsed ? parsed.monthKey : '',
      JSON.stringify({ id, revision, data: parsed }),
    );
  }
  refresh(rows: Change[]) {
    this.db.withTransactionSync(() => {
      if (this.next()) return;
      this.db.runSync("DELETE FROM ledger WHERE uid=? AND period IN ('',?)", this.uid, this.period);
      rows.forEach((r) => this.put(r.kind, r.id, r.revision, r.data));
      this.db.runSync('INSERT OR IGNORE INTO loaded VALUES (?,?)', this.uid, this.period);
    });
  }
  save<K extends Kind>(kind: K, id: string, data: Data<K> | null, revision: string, options?: { allowOtherMonth?: boolean }) {
    if (!this.ready) throw Error('Load ledger first');
    key.parse(id);
    key.parse(revision);
    const old = this.get(kind, id);
    const parsed = data === null ? null : validate(kind, id, data);
    if (parsed && 'monthKey' in parsed && parsed.monthKey !== this.period &&
        !(kind === 'transactions' && options?.allowOtherMonth))
      throw Error('Wrong month');
    if (!parsed && (!old || !['accounts', 'budgets', 'goals', 'recurring'].includes(kind)))
      throw Error('Invalid delete');
    const change: Change = {
      kind,
      id,
      data: parsed,
      revision,
      previous: old?.revision ?? null,
      date: localDate(),
    };
    this.db.withTransactionSync(() => {
      if (kind === 'categories' && parsed) {
        const nextCat = models.categories.parse(parsed);
        if (nextCat.redirect) {
          let cur: string | undefined = nextCat.redirect;
          const seen = new Set<string>([id]);
          while (cur) {
            if (seen.has(cur)) throw Error('Redirect cycle');
            seen.add(cur);
            cur = this.get('categories', cur)?.data.redirect;
          }
        }
      }
      if (kind === 'transactions') {
        const next = models.transactions.parse(parsed);
        const prevTx = old ? models.transactions.parse(old.data) : null;
        if (next.recurringId) {
          const bill = this.get('recurring', next.recurringId)?.data;
          const activating = (!prevTx?.recurringId || !!prevTx.deletedAt) && !next.deletedAt;
          const deactivating = !!prevTx && !prevTx.deletedAt && !!next.deletedAt;
          if (activating) {
            if (!bill || bill.lastPaidMonth === next.monthKey) throw Error('Already paid');
            const nextLastPaid =
              !bill.lastPaidMonth || next.monthKey > bill.lastPaidMonth
                ? next.monthKey
                : bill.lastPaidMonth;
            this.put('recurring', next.recurringId, revision, {
              ...bill,
              lastPaidMonth: nextLastPaid,
            });
          } else if (deactivating && bill && bill.lastPaidMonth === next.monthKey) {
            this.put('recurring', next.recurringId, revision, {
              ...bill,
              lastPaidMonth: null,
            });
          }
        }
        if (!old) {
          const profile = this.get('profile', 'settings')?.data;
          if (profile && (!profile.lastLogDate || profile.lastLogDate < change.date)) {
            const consecutive =
              profile.lastLogDate &&
              Date.parse(change.date) - Date.parse(profile.lastLogDate) === 86400000;
            this.put('profile', 'settings', revision, {
              ...profile,
              lastLogDate: change.date,
              streakCount: consecutive ? profile.streakCount + 1 : 1,
            });
          }
        }
        const { balances, usage } = deltas(old ? models.transactions.parse(old.data) : null, next);
        for (const [account, amount] of balances) {
          const a = this.get('accounts', account)?.data;
          if (!a || (a.isArchived && !next.deletedAt)) throw Error('Account unavailable');
          this.put('accounts', account, revision, { ...a, balance: a.balance + amount });
        }
        for (const [category, amount] of usage) {
          const c = this.get('categories', category)?.data;
          if (!c || (next.categoryId === category && next.type !== c.kind))
            throw Error('Invalid category');
          this.put('categories', category, revision, {
            ...c,
            usageCount: Math.max(0, c.usageCount + amount),
          });
        }
      }
      if (kind === 'ious') {
        const next = models.ious.parse(parsed);
        const balances = iouDeltas(old ? models.ious.parse(old.data) : null, next);
        for (const [account, amount] of balances) {
          const a = this.get('accounts', account)?.data;
          if (!a || (a.isArchived && !next.deletedAt)) throw Error('Account unavailable');
          this.put('accounts', account, revision, { ...a, balance: a.balance + amount });
        }
      }
      if (kind === 'impulses') {
        const next = models.impulses.parse(parsed);
        const goalDeltas = impulseGoalDeltas(old ? models.impulses.parse(old.data) : null, next);
        for (const [goalId, amount] of goalDeltas) {
          const g = this.get('goals', goalId)?.data;
          if (amount > 0 && !g) throw Error('Savings jar unavailable');
          if (g) {
            this.put('goals', goalId, revision, {
              ...g,
              savedPaise: Math.max(0, g.savedPaise + amount),
            });
          }
        }
      }
      this.put(kind, id, revision, parsed);
      this.db.runSync(
        'INSERT INTO pending(uid,payload) VALUES (?,?)',
        this.uid,
        JSON.stringify(change),
      );
    });
  }
  pendingIds() {
    return new Set(
      this.db
        .getAllSync<Row>('SELECT payload FROM pending WHERE uid=?', this.uid)
        .map((row) => JSON.parse(row.payload) as Change)
        .filter((r) => r.kind === 'transactions')
        .map((r) => r.id),
    );
  }
  private isLoaded(period: string) {
    return !!this.db.getFirstSync(
      'SELECT 1 FROM loaded WHERE uid=? AND period=?',
      this.uid,
      period,
    );
  }
  private listFor<K extends 'budgets' | 'transactions'>(kind: K, period: string): Item<K>[] | null {
    if (!this.isLoaded(period)) return null;
    return this.db
      .getAllSync<Row>(
        'SELECT payload FROM ledger WHERE uid=? AND kind=? AND period=?',
        this.uid,
        kind,
        period,
      )
      .map((row) => JSON.parse(row.payload));
  }
  budgetsFor(period: string) {
    return this.listFor('budgets', period);
  }
  transactionsFor(period: string) {
    return this.listFor('transactions', period);
  }
  allTransactions(): Item<'transactions'>[] {
    return this.db
      .getAllSync<Row>(
        "SELECT payload FROM ledger WHERE uid=? AND kind='transactions'",
        this.uid,
      )
      .map((row) => JSON.parse(row.payload));
  }
  pendingList(): { seq: number; change: Change }[] {
    return this.db
      .getAllSync<Row & { seq: number }>(
        'SELECT seq,payload FROM pending WHERE uid=? ORDER BY seq',
        this.uid,
      )
      .map((row) => ({ seq: row.seq, change: JSON.parse(row.payload) as Change }));
  }
  next() {
    const row = this.db.getFirstSync<Row & { seq: number }>(
      'SELECT seq,payload FROM pending WHERE uid=? ORDER BY seq LIMIT 1',
      this.uid,
    );
    return row ? { seq: row.seq, change: JSON.parse(row.payload) as Change } : null;
  }
  acknowledge(seq: number) {
    this.db.runSync('DELETE FROM pending WHERE uid=? AND seq=?', this.uid, seq);
  }
  clear() {
    this.db.withTransactionSync(() => {
      for (const table of ['ledger', 'pending', 'loaded'])
        this.db.runSync('DELETE FROM ' + table + ' WHERE uid=?', this.uid);
    });
  }
}
