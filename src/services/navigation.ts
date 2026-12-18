import { createContext, useContext } from 'react';
import type { Ledger } from './ledger';

export type Access = 'signedOut' | 'locked' | 'active';
export const AccessContext = createContext<{
  access: Access;
  theme: 'automatic' | 'dark' | 'light';
  ledger: Ledger | null;
  lockEnabled: boolean;
  toggleLock: () => Promise<void>;
  unlock: () => Promise<void>;
  signOut: () => Promise<void>;
  erase: (password: string) => Promise<void>;
} | null>(null);
export function useSession() {
  const session = useContext(AccessContext);
  if (!session) throw Error('Session unavailable');
  return session;
}

export function useLedger() {
  const { ledger } = useSession();
  if (!ledger) throw Error('Sign in first');
  return ledger;
}
