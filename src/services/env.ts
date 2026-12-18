import { z } from 'zod';

const value = z
  .string()
  .min(1)
  .regex(/^\S+$/)
  .refine(
    (s) =>
      !/changeme|your[-_]|example|placeholder|replace[-_]?me|dummy|^test$|^0+$|^<|private.key/i.test(
        s,
      ),
  );
export const publicEnv = z.strictObject({
  EXPO_PUBLIC_FIREBASE_API_KEY: value.regex(/^AIza[\w-]{35}$/),
  EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: value.regex(/^[\w.-]+\.[a-z]+$/i),
  EXPO_PUBLIC_FIREBASE_PROJECT_ID: value.regex(/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/),
  EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET: value.regex(/^[a-z0-9][a-z0-9.-]+[a-z0-9]$/),
  EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: value.regex(/^\d+$/),
  EXPO_PUBLIC_FIREBASE_APP_ID: value.regex(/^1:\d+:web:[a-f0-9]+$/i),
  EXPO_PUBLIC_SENTRY_DSN: value.regex(/^https:\/\/[a-z0-9]+@[\w.-]+\/\d+$/i).optional(),
});

// Metro inlines only static dot access. Never serialize process.env into the bundle.
export const config = publicEnv.safeParse({
  EXPO_PUBLIC_FIREBASE_API_KEY: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  EXPO_PUBLIC_FIREBASE_PROJECT_ID: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  EXPO_PUBLIC_FIREBASE_APP_ID: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
});
