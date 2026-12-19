import type { Firestore } from 'firebase/firestore';
import { commit } from '../src/services/remote';

const mockUpdate = jest.fn();
const mockGet = jest.fn();

jest.mock('firebase/firestore', () => ({
  doc: jest.fn((...parts: unknown[]) => ({ path: parts.join('/') })),
  runTransaction: jest.fn(async (_db: unknown, fn: (tx: unknown) => Promise<void>) =>
    fn({ get: mockGet, update: mockUpdate }),
  ),
}));

beforeEach(() => {
  mockUpdate.mockReset();
  mockGet.mockReset();
});

test('profile commit persists dailyReminderTime alongside theme without overwriting streak', async () => {
  mockGet.mockResolvedValueOnce({
    data: () => ({
      currency: 'INR',
      theme: 'dark',
      biometricLock: false,
      dailyReminderTime: null,
      streakCount: 9,
      lastLogDate: '2026-12-19',
      seededAt: 1,
      schemaVersion: 1,
      revision: 'rev_old',
      updatedAt: 1,
    }),
  });

  await commit({} as Firestore, 'alice', {
    kind: 'profile',
    id: 'settings',
    revision: 'rev_new',
    previous: 'rev_old',
    date: '2026-12-19',
    data: {
      currency: 'INR',
      theme: 'dark',
      biometricLock: false,
      dailyReminderTime: '22:00',
      streakCount: 1,
      lastLogDate: '2026-12-18',
      seededAt: 1,
      schemaVersion: 1,
    },
  });

  expect(mockUpdate).toHaveBeenCalledTimes(1);
  const payload = mockUpdate.mock.calls[0][1];
  expect(payload).toMatchObject({
    theme: 'dark',
    dailyReminderTime: '22:00',
    revision: 'rev_new',
  });
  expect(payload).not.toHaveProperty('streakCount');
  expect(payload).not.toHaveProperty('lastLogDate');
});
