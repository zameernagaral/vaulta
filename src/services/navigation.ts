import { createContext, useContext } from 'react';
import type { Ledger } from './ledger';

export type Access = 'signedOut' | 'locked' | 'active';
export const AccessContext = createContext<{
  access: Access;
  ledger: Ledger | null;
  signOut: () => Promise<void>;
  erase: (password: string) => Promise<void>;
} | null>(null);
export function useSession() {
  const session = useContext(AccessContext);
  if (!session) throw Error('Session unavailable');
  return session;
}
