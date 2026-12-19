import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { money } from './summary';

const STORAGE_KEY = 'vaulta.discreet';
const MASK = '₹••••';

let active = false;
let hydrated = false;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function hydrate() {
  if (hydrated) return;
  hydrated = true;
  try {
    if (typeof SecureStore.getItem === 'function') {
      active = SecureStore.getItem(STORAGE_KEY) === 'yes';
    }
  } catch {
    active = false;
  }
}

export function isDiscreet(): boolean {
  hydrate();
  return active;
}

export function setDiscreet(next: boolean): void {
  hydrated = true;
  if (active === next) return;
  active = next;
  try {
    void SecureStore.setItemAsync?.(STORAGE_KEY, next ? 'yes' : 'no');
  } catch {
    // Non-fatal persistence error; keep in-memory state.
  }
  emit();
}

export function toggleDiscreet(): boolean {
  const next = !isDiscreet();
  setDiscreet(next);
  return next;
}

export function useDiscreet(): boolean {
  return useSyncExternalStore(
    (cb) => {
      hydrate();
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => isDiscreet(),
    () => false,
  );
}

/** Formats paise normally or masks as `₹••••` when Discreet Mode is active. */
export function displayMoney(paise: number, hidden = isDiscreet()): string {
  return hidden ? MASK : money(paise);
}
