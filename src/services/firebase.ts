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

// Firebase uses ':' and brackets in its keys. SecureStore accepts a smaller alphabet.
function secureKey(key: string) {
  return 'vaulta.' + Array.from(key, (c) => c.codePointAt(0)!.toString(16)).join('.');
}
export const storage = {
  getItem: (key: string) => SecureStore.getItemAsync(secureKey(key)),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(secureKey(key), value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(secureKey(key)),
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
