// Reject unexpected public variables before Metro can inline a secret into an APK.
module.exports = ({ config }) => {
  const allowed = new Set([
    'EXPO_PUBLIC_PROJECT_ROOT', // Set by Expo CLI during Metro startup.
    'EXPO_PUBLIC_FIREBASE_API_KEY',
    'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
    'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
    'EXPO_PUBLIC_FIREBASE_APP_ID',
    'EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET',
    'EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
    'EXPO_PUBLIC_SENTRY_DSN',
  ]);
  for (const name of Object.keys(process.env)) {
    if (name.startsWith('EXPO_PUBLIC_') && !allowed.has(name)) {
      throw new Error('Unexpected public environment variable: ' + name);
    }
  }
  return config;
};
