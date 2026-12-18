import Root from '../app/_layout';

jest.mock('../src/services/session', () => ({ useFirebaseSession: jest.fn() }));
jest.mock('../src/services/env', () => {
  const { publicEnv } = jest.requireActual('../src/services/env');
  return { config: publicEnv.safeParse({ EXPO_PUBLIC_FIREBASE_API_KEY: '' }) };
});

test('invalid Firebase config fails before navigation even in development', () => {
  expect(() => Root()).toThrow(/Firebase configuration required.*EXPO_PUBLIC_FIREBASE_API_KEY/s);
});
