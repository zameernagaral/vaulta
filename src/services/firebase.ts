import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  getReactNativePersistence,
  initializeAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import * as SecureStore from 'expo-secure-store';
import { config } from './env';
import { deleteAccountAndData } from './deletion';

// Firebase uses ':' and brackets in its keys. SecureStore accepts [A-Za-z0-9._-] and caps values at ~2048 bytes.
const CHUNK_PREFIX = '__vaulta_chunks__:';
const CHUNK_SIZE = 1800;

function secureKey(key: string) {
  return (
    'vaulta.' +
    key.replace(/[^A-Za-z0-9-]/g, (ch) => `_${ch.codePointAt(0)!.toString(16)}_`)
  );
}

async function clearChunks(base: string, existing: string | null) {
  if (!existing?.startsWith(CHUNK_PREFIX)) return;
  const count = Number(existing.slice(CHUNK_PREFIX.length));
  if (!Number.isInteger(count) || count <= 0) return;
  await Promise.all(
    Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(`${base}.${i}`)),
  );
}

export const storage = {
  async getItem(key: string) {
    const base = secureKey(key);
    const raw = await SecureStore.getItemAsync(base);
    if (!raw?.startsWith(CHUNK_PREFIX)) return raw;
    const count = Number(raw.slice(CHUNK_PREFIX.length));
    if (!Number.isInteger(count) || count <= 0) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${base}.${i}`)),
    );
    return parts.some((p) => p === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string) {
    const base = secureKey(key);
    const prev = await SecureStore.getItemAsync(base);
    await clearChunks(base, prev);
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(base, value);
      return;
    }
    const count = Math.ceil(value.length / CHUNK_SIZE);
    await Promise.all(
      Array.from({ length: count }, (_, i) =>
        SecureStore.setItemAsync(`${base}.${i}`, value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)),
      ),
    );
    await SecureStore.setItemAsync(base, `${CHUNK_PREFIX}${count}`);
  },
  async removeItem(key: string) {
    const base = secureKey(key);
    const prev = await SecureStore.getItemAsync(base);
    await clearChunks(base, prev);
    await SecureStore.deleteItemAsync(base);
  },
};
function initialize() {
  if (!config.success) throw Error('Invalid public configuration');
  const env = config.data;
  const app = initializeApp({
    apiKey: env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain: env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    appId: env.EXPO_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId: env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    storageBucket: env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  });
  const auth = (() => {
    try {
      return initializeAuth(app, { persistence: getReactNativePersistence(storage) });
    } catch (error) {
      // Fast Refresh can reload this module while Firebase keeps its SecureStore session.
      if (error instanceof Error && 'code' in error && error.code === 'auth/already-initialized')
        return getAuth(app);
      throw error;
    }
  })();
  const db = getFirestore(app);
  return {
    db,
    observe: (fn: (user: User | null) => void) => onAuthStateChanged(auth, fn),
    signIn: (email: string, password: string) =>
      signInWithEmailAndPassword(auth, email.trim(), password),
    signUp: (email: string, password: string) =>
      createUserWithEmailAndPassword(auth, email.trim(), password),
    reset: (email: string) => sendPasswordResetEmail(auth, email.trim()),
    signOut: () => signOut(auth),
    async erase(uid: string, password: string, clearLocal: () => void) {
      await deleteAccountAndData(auth, db, uid, password, clearLocal);
    },
  };
}
let instance: ReturnType<typeof initialize> | undefined;
export function firebase() {
  return (instance ??= initialize());
}
