jest.mock('../src/services/env', () => ({ config: { success: true, data: {} } }));
jest.mock('firebase/app', () => ({ initializeApp: jest.fn(() => ({ name: '[DEFAULT]' })) }));
jest.mock('firebase/auth', () => ({
  getAuth: jest.fn(() => ({})),
  getReactNativePersistence: jest.fn(() => ({})),
  initializeAuth: jest.fn(),
}));
jest.mock('firebase/firestore', () => ({ getFirestore: jest.fn() }));
jest.mock('expo-secure-store', () => ({}));
import { initializeAuth, getAuth } from 'firebase/auth';
import { firebase } from '../src/services/firebase';

test('Fast Refresh reuses existing Auth only when Firebase reports duplicate initialization', () => {
  jest.mocked(initializeAuth).mockImplementationOnce(() => {
    throw Error('SecureStore unavailable');
  });
  expect(firebase).toThrow('SecureStore unavailable');
  expect(getAuth).not.toHaveBeenCalled();
  jest.mocked(initializeAuth).mockImplementationOnce(() => {
    throw Object.assign(Error('duplicate'), { code: 'auth/already-initialized' });
  });
  const client = firebase();
  expect(firebase()).toBe(client);
  expect(getAuth).toHaveBeenCalledTimes(1);
});
