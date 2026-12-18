import type { Persistence } from 'firebase/auth';

// The package's shared type entry omits the React Native conditional export.
declare module 'firebase/auth' {
  export function getReactNativePersistence(
    storage: typeof import('./firebase').storage,
  ): Persistence;
}
