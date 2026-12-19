import * as secure from 'expo-secure-store';
import { storage } from '../src/services/firebase';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('firebase/auth', () => ({}));
jest.mock('firebase/app', () => ({}));
jest.mock('firebase/firestore', () => ({}));

test('Firebase persistence reads, writes and deletes a distinct SecureStore key', async () => {
  const name = 'firebase:authUser:project:[DEFAULT]';
  await storage.setItem(name, 'session');
  const [key] = jest.mocked(secure.setItemAsync).mock.calls[0];
  expect(key).toMatch(/^[A-Za-z0-9._-]+$/);
  await storage.getItem(name);
  await storage.removeItem(name);
  expect(secure.getItemAsync).toHaveBeenCalledWith(key);
  expect(secure.deleteItemAsync).toHaveBeenCalledWith(key);
  await storage.setItem(name.replace(':', '_'), 'next');
  expect(jest.mocked(secure.setItemAsync).mock.calls[1][0]).not.toBe(key);
});

test('Firebase persistence chunks values larger than 1800 chars and cleans up on remove', async () => {
  const store = new Map<string, string>();
  jest.mocked(secure.getItemAsync).mockImplementation(async (k) => store.get(k) ?? null);
  jest.mocked(secure.setItemAsync).mockImplementation(async (k, v) => {
    store.set(k, v);
  });
  jest.mocked(secure.deleteItemAsync).mockImplementation(async (k) => {
    store.delete(k);
  });

  const big = 'x'.repeat(4000);
  await storage.setItem('firebase:bigSession', big);
  expect(store.size).toBe(4); // 3 chunks + 1 manifest
  expect(await storage.getItem('firebase:bigSession')).toBe(big);
  await storage.removeItem('firebase:bigSession');
  expect(store.size).toBe(0);
});
