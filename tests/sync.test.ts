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

test('offline changes survive errors and are acknowledged only after remote success', async () => {
  let pending = true;
  const refresh = jest.fn();
  const cache = {
    uid: 'alice',
    period: '2026-12',
    ready: true,
    next: () => (pending ? { seq: 7, change: {} } : null),
    acknowledge: (seq: number) => {
      expect(seq).toBe(7);
      pending = false;
    },
    refresh,
  };
  const ledger = new Ledger({} as Firestore, cache as unknown as Cache, jest.fn());
  await ledger.sync();
  expect(ledger.status).toContain('pending');
  expect(commit).not.toHaveBeenCalled();
  ledger.online = true;
  jest.mocked(commit).mockRejectedValueOnce(Error('network'));
  await ledger.sync();
  expect(pending).toBe(true);
  expect(refresh).not.toHaveBeenCalled();
  jest.mocked(readMonth).mockResolvedValueOnce([]);
  await ledger.sync();
  expect(pending).toBe(false);
  expect(refresh).toHaveBeenCalledWith([]);
  expect(ledger.status).toBe('');
});

test('index setup preserves cached data and Retry loads the month when ready', async () => {
  const cache = { uid: 'alice', period: '2026-12', next: () => null, refresh: jest.fn() };
  const ledger = new Ledger({} as Firestore, cache as unknown as Cache, jest.fn());
  ledger.online = true;
  jest.mocked(readMonth).mockRejectedValueOnce(
    Object.assign(Error('The query requires an index.'), { code: 'failed-precondition' }),
  );
  await ledger.sync();
  expect(ledger.status).toContain('Firestore index unavailable');
  expect(cache.refresh).not.toHaveBeenCalled();
  jest.mocked(readMonth).mockResolvedValueOnce([]);
  await ledger.sync();
  expect(cache.refresh).toHaveBeenCalledWith([]);
  expect(ledger.status).toBe('');
});
