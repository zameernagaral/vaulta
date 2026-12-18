import NetInfo from '@react-native-community/netinfo';
import { openDatabaseSync } from 'expo-sqlite';
import { useEffect, useReducer, useState } from 'react';
import { AppState } from 'react-native';
import { Cache } from './cache';
import { firebase } from './firebase';
import { Ledger } from './ledger';
import { localDate } from './model';
import type { AccessContext } from './navigation';
import type { ContextType } from 'react';

export function useFirebaseSession(): ContextType<typeof AccessContext> {
  const [ledger, setLedger] = useState<Ledger | null | undefined>();
  const [, refresh] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    const client = firebase();
    const db = openDatabaseSync('vaulta.db');
    let current: Ledger | null = null;
    let connected = false;
    function connect() {
      if (!current) return;
      current.online = connected;
      void current.sync();
    }
    const stopNetwork = NetInfo.addEventListener((state) => {
      connected = !!state.isConnected && state.isInternetReachable !== false;
      connect();
    });
    const stopSession = client.observe((user) => {
      if (current) current.stopped = true;
      current = user
        ? new Ledger(client.db, new Cache(db, user.uid, localDate().slice(0, 7)), refresh)
        : null;
      setLedger(current);
      connect();
    });
    const listener = AppState.addEventListener('change', (s) => {
      if (s === 'active') connect();
    });
    return () => {
      if (current) current.stopped = true;
      stopSession();
      stopNetwork();
      listener.remove();
      db.closeSync();
    };
  }, []);
  if (ledger === undefined) return null;
  const access = ledger ? 'active' : 'signedOut';
  return {
    access,
    ledger,
    async signOut() {
      if (!ledger || ledger.deleting) throw Error('Session unavailable');
      await firebase().signOut();
    },
    async erase(password: string) {
      if (!ledger?.online || ledger.deleting) throw Error('Reconnect first');
      ledger.deleting = true;
      try {
        await firebase().erase(ledger.cache.uid, password, () => ledger.cache.clear());
      } catch (e) {
        ledger.deleting = false;
        refresh();
        throw e;
      }
    },
  };
}
