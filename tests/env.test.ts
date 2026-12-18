import { publicEnv } from '../src/services/env';

const valid = {
  EXPO_PUBLIC_FIREBASE_API_KEY: 'AIza' + 'a'.repeat(35),
  EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'vaulta-test',
  EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: 'vaulta-test.firebaseapp.com',
  EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET: 'vaulta-test.firebasestorage.app',
  EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '123456',
  EXPO_PUBLIC_FIREBASE_APP_ID: '1:123456:web:abcdef',
};

test('accepts complete public configuration without Sentry', () => {
  expect(publicEnv.parse(valid)).toEqual(valid);
});

test.each(['', 'your-project', 'example', 'changeme', undefined])(
  'rejects invalid project %s',
  (value) => {
    expect(publicEnv.safeParse({ ...valid, EXPO_PUBLIC_FIREBASE_PROJECT_ID: value }).success).toBe(
      false,
    );
  },
);

test('rejects unknown fields and private DSNs', () => {
  expect(publicEnv.safeParse({ ...valid, PRIVATE_KEY: 'bad' }).success).toBe(false);
  expect(
    publicEnv.safeParse({ ...valid, EXPO_PUBLIC_SENTRY_DSN: 'https://key:secret@host/1' }).success,
  ).toBe(false);
});
