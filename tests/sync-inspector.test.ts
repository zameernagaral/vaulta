import type { Firestore } from 'firebase/firestore';
import type { Cache } from '../src/services/cache';
import { Ledger } from '../src/services/ledger';
import { commit, readMonth } from '../src/services/remote';

jest.mock('firebase/firestore', () => ({}));
jest.mock('../src/services/remote', () => ({
  commit: jest.fn(),
  seed: jest.fn(),
  readMonth: jest.fn(),
}));

test('Ledger flags permanent conflicts and discardPendingAt unblocks the queue', async () => {
  const queue = [{ seq: 11, change: { kind: 'transactions', id: 't1', date: '2026-12-19', data: {} } }];
  const refresh = jest.fn();
  const cache = {
    uid: 'alice',
    period: '2026-12',
    ready: true,
    next: () => queue[0] ?? null,
    acknowledge: (seq: number) => {
      const i = queue.findIndex((q) => q.seq === seq);
      if (i >= 0) queue.splice(i, 1);
    },
    refresh,
  };
  const ledger = new Ledger({} as Firestore, cache as unknown as Cache, jest.fn());
  ledger.online = true;

  jest.mocked(commit).mockRejectedValueOnce(Error('Revision conflict'));
  await ledger.sync();
  expect(ledger.conflict).toBe(true);
  expect(ledger.lastSyncedAt).toBeNull();

  jest.mocked(readMonth).mockResolvedValueOnce([]);
  ledger.discardPendingAt(11);
  await new Promise((r) => setTimeout(r, 10));
  expect(queue).toHaveLength(0);
  expect(ledger.conflict).toBe(false);
  expect(ledger.lastSyncedAt).not.toBeNull();
  expect(refresh).toHaveBeenCalledWith([]);
});
