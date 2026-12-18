import { collection, doc, type Firestore } from 'firebase/firestore';
import { Cache } from './cache';
import { collect, commit, readMonth, seed } from './remote';
import { month, type Data, type Kind } from './model';

export class Ledger {
  online = false;
  stopped = false;
  deleting = false;
  private running = false;
  status = 'Checking connection…';
  constructor(
    private db: Firestore,
    readonly cache: Cache,
    private notify: () => void,
  ) {}
  private set(text: string) {
    this.status = text;
    if (!this.stopped) this.notify();
  }
  private get blocked() {
    return this.stopped || this.deleting;
  }
  private newId() {
    return doc(collection(this.db, 'users')).id;
  }
  save<K extends Exclude<Kind, 'profile'>>(kind: K, data: Data<K> | null, id = this.newId()) {
    if (this.blocked) throw Error('Session closed');
    this.cache.save(kind, id, data, this.newId());
    this.set('Changes pending');
    void this.sync();
    return id;
  }
  setTheme(theme: Data<'profile'>['theme']) {
    const profile = this.cache.list('profile')[0]?.data;
    if (!profile || this.blocked) throw Error('Settings unavailable');
    if (theme === profile.theme) return;
    this.cache.save('profile', 'settings', { ...profile, theme }, this.newId());
    this.set('Changes pending');
    void this.sync();
  }
  setDailyReminderTime(dailyReminderTime: Data<'profile'>['dailyReminderTime']) {
    const profile = this.cache.list('profile')[0]?.data;
    if (!profile || this.blocked) throw Error('Settings unavailable');
    if (dailyReminderTime === profile.dailyReminderTime) return;
    this.cache.save('profile', 'settings', { ...profile, dailyReminderTime }, this.newId());
    this.set('Changes pending');
    void this.sync();
  }
  async previousBudgets(period: string) {
    const local = this.cache.budgetsFor(period);
    if (local) return local.map((r) => r.data);
    if (!this.online || this.blocked) throw Error('Reconnect');
    const rows = await collect(this.db, this.cache.uid, 'budgets', period);
    return rows.map((r) => r.data);
  }
  async monthTransactions(period: string) {
    const valid = month.parse(period);
    if (valid === this.cache.period && this.cache.ready) {
      return this.cache.list('transactions').map((r) => ({ id: r.id, data: r.data }));
    }
    const local = this.cache.transactionsFor(valid);
    if (local) return local.map((r) => ({ id: r.id, data: r.data }));
    if (!this.online || this.blocked) throw Error('Reconnect');
    return collect(this.db, this.cache.uid, 'transactions', valid);
  }
  async backup(csv: boolean) {
    const ready = () => this.online && !this.blocked && !this.cache.next() && this.cache.ready;
    if (!ready()) throw Error('Sync first');
    const uid = this.cache.uid;
    const transactions = await collect(this.db, uid, 'transactions');
    const result = csv
      ? { transactions }
      : {
          transactions,
          profile: this.cache.list('profile')[0].data,
          accounts: await collect(this.db, uid, 'accounts'),
          categories: await collect(this.db, uid, 'categories'),
          budgets: await collect(this.db, uid, 'budgets'),
          goals: await collect(this.db, uid, 'goals'),
          recurring: await collect(this.db, uid, 'recurring'),
          ious: await collect(this.db, uid, 'ious'),
          impulses: await collect(this.db, uid, 'impulses'),
        };
    if (!ready()) throw Error('Sync first');
    return result;
  }
  selectMonth(period: string) {
    this.cache.period = month.parse(period);
    this.set('Syncing…');
    void this.sync();
  }
  async sync() {
    if (this.blocked) return;
    if (!this.online) {
      this.set(
        this.cache.next()
          ? 'Offline · changes pending'
          : this.cache.ready
            ? 'Offline · cached ledger'
            : 'Offline · month unavailable',
      );
      return;
    }
    if (this.running) return;
    this.running = true;
    const { uid } = this.cache;
    try {
      this.set('Syncing…');
      await seed(this.db, uid);
      while (!this.blocked && this.online) {
        const pending = this.cache.next();
        if (pending) {
          await commit(this.db, uid, pending.change);
          if (this.blocked) return;
          this.cache.acknowledge(pending.seq);
          continue;
        }
        const period = this.cache.period;
        const rows = await readMonth(this.db, uid, period);
        if (this.blocked || !this.online) return;
        if (this.cache.next() || period !== this.cache.period) continue;
        this.cache.refresh(rows);
        this.set('');
        return;
      }
    } catch (error) {
      if (this.blocked) return;
      const message = error instanceof Error ? error.message : '';
      const code = error instanceof Error && 'code' in error ? error.code : undefined;
      if (code === 'failed-precondition' && /index/i.test(message)) {
        this.set(
          'Firestore index unavailable. If setup just finished, wait a minute and tap Retry.',
        );
        return;
      }
      if (code === 'permission-denied') {
        this.set('Firestore denied access. Check the account and deployed rules.');
        return;
      }
      this.set(
        message === 'Deletion pending'
          ? 'Deletion interrupted. Resume in Settings.'
          : message === 'Revision conflict'
            ? 'Conflicting changes. Local edits retained.'
            : 'Sync failed. Check connection and Firebase access.',
      );
    } finally {
      this.running = false;
    }
  }
}
