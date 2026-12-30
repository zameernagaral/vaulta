import * as LocalAuth from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { clearReminders } from './reminders';
import { clearAutoCaptureState } from './autoCapture';
import { cleanupStaleExports } from './export';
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
  const [locked, setLocked] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [, refresh] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    const client = firebase();
    const db = openDatabaseSync('vaulta.db');
    let current: Ledger | null = null;
    let connected = false;
    cleanupStaleExports();
    function connect() {
      if (!current) return;
      current.online = connected;
      void current.sync();
    }
    const stopNetwork = NetInfo.addEventListener((state) => {
      connected = !!state.isConnected && state.isInternetReachable !== false;
      connect();
    });
    let activeMonth = localDate().slice(0, 7);
    const stopSession = client.observe((user) => {
      if (current) current.stopped = true;
      activeMonth = localDate().slice(0, 7);
      current = user
        ? new Ledger(client.db, new Cache(db, user.uid, activeMonth), refresh)
        : null;
      const protect = user ? SecureStore.getItem('vaulta.lock.' + user.uid) === 'yes' : false;
      setEnabled(protect);
      setLocked(protect);
      setLedger(current);
      connect();
    });
    const listener = AppState.addEventListener('change', (s) => {
      if (
        s === 'background' &&
        current &&
        SecureStore.getItem('vaulta.lock.' + current.cache.uid) === 'yes'
      )
        setLocked(true);
      if (s === 'active') {
        const nowMonth = localDate().slice(0, 7);
        if (current && nowMonth !== activeMonth) {
          const wasOnCurrentMonth = current.cache.period === activeMonth;
          activeMonth = nowMonth;
          if (wasOnCurrentMonth) current.selectMonth(nowMonth);
        }
        connect();
      }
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
  const access = ledger ? (locked ? 'locked' : 'active') : 'signedOut';
  async function verify() {
    const result = await LocalAuth.authenticateAsync({
      promptMessage: 'Open Vaulta',
      disableDeviceFallback: false,
    });
    if (!result.success) throw Error('Authentication cancelled');
  }
  return {
    access,
    theme: ledger?.cache.list('profile')[0]?.data.theme ?? 'automatic',
    lockEnabled: enabled,
    async unlock() {
      await verify();
      setLocked(false);
    },
    async toggleLock() {
      if (!ledger) return;
      await verify();
      await SecureStore.setItemAsync('vaulta.lock.' + ledger.cache.uid, enabled ? 'no' : 'yes');
      setEnabled(!enabled);
    },
    ledger,
    async signOut() {
      if (!ledger || ledger.deleting) throw Error('Session unavailable');
      const uid = ledger.cache.uid;
      await clearReminders(uid).catch(() => {});
      clearAutoCaptureState(uid);
      if (!ledger.cache.next()) ledger.cache.clear();
      await firebase().signOut();
    },
    async erase(password: string) {
      if (!ledger?.online || ledger.deleting) throw Error('Reconnect first');
      const uid = ledger.cache.uid;
      ledger.deleting = true;
      try {
        await firebase().erase(uid, password, () => ledger.cache.clear());
        await SecureStore.deleteItemAsync('vaulta.lock.' + uid);
        await clearReminders(uid).catch(() => {});
        clearAutoCaptureState(uid);
      } catch (e) {
        ledger.deleting = false;
        throw e;
      }
    },
  };
}
