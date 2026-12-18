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

test('Expo config accepts the project root injected by Metro', () => {
  const build = require('../app.config.js');
  const previous = process.env.EXPO_PUBLIC_PROJECT_ROOT;
  process.env.EXPO_PUBLIC_PROJECT_ROOT = process.cwd();
  try {
    const config = { name: 'Vaulta' };
    expect(build({ config })).toBe(config);
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_PROJECT_ROOT;
    else process.env.EXPO_PUBLIC_PROJECT_ROOT = previous;
  }
});

test('Expo config rejects unrecognized public variables before bundling', () => {
  const build = require('../app.config.js');
  process.env.EXPO_PUBLIC_PRIVATE_KEY = 'forbidden';
  try {
    expect(() => build({ config: {} })).toThrow(/EXPO_PUBLIC_PRIVATE_KEY/);
  } finally {
    delete process.env.EXPO_PUBLIC_PRIVATE_KEY;
  }
});

test.each([
  ['EXPO_PUBLIC_FIREBASE_API_KEY', 'service_role'],
  ['EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET', 'eyJheader.payload.signature'],
  ['EXPO_PUBLIC_SENTRY_DSN', 'https://key:secret@host/1'],
  ['EXPO_PUBLIC_PROJECT_ROOT', 'unexpected'],
])('Expo rejects unsafe %s without printing the value', (name, value) => {
  const build = require('../app.config.js');
  const prior = process.env[name];
  process.env[name] = value;
  try {
    expect(() => build({ config: {} })).toThrow(new Error('Invalid public environment variable: ' + name));
  } finally {
    if (prior === undefined) delete process.env[name];
    else process.env[name] = prior;
  }
});

test('accepts a public Sentry DSN', () => {
  const dsn = 'https://' + 'a'.repeat(32) + '@o1.ingest.sentry.io/1';
  expect(publicEnv.safeParse({ ...valid, EXPO_PUBLIC_SENTRY_DSN: dsn }).success).toBe(true);
});
