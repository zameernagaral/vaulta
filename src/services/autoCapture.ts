import * as SecureStore from 'expo-secure-store';
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import type { Cache } from './cache';
import type { Ledger } from './ledger';
import { localDate } from './model';
import { parseUpiSnippet, type UpiProvider } from './upi';

export type AutoCaptureMode = 'smart' | 'auto' | 'review';

export type RawNotificationEvent = {
  id: string;
  packageName: string;
  title: string;
  text: string;
  postedAt: number;
};

export type ParsedNotification = {
  eventId: string;
  packageName: string;
  sourceApp: string;
  rawText: string;
  type: 'expense' | 'income';
  amountPaise: number;
  merchant: string;
  note: string;
  provider: UpiProvider | 'Bank';
  upiId: string | null;
  needsName: boolean;
  categoryId: string | null;
  categoryName: string | null;
  accountId: string | null;
  accountName: string | null;
  confidence: 'high' | 'medium';
  matchedHistory: boolean;
  occurredAt: string;
};

export type AutoCaptureQueueItem = {
  id: string;
  parsed: ParsedNotification;
  createdAt: number;
  reason: string;
};

export type AutoCapturedRecord = {
  id: string;
  txId: string;
  parsed: ParsedNotification;
  savedAt: number;
  undone?: boolean;
};

export type AutoCaptureState = {
  mode: AutoCaptureMode;
  queue: AutoCaptureQueueItem[];
  recent: AutoCapturedRecord[];
};

export type AutoCaptureProcessResult = {
  autoSaved: AutoCapturedRecord[];
  queued: AutoCaptureQueueItem[];
  skippedDuplicates: number;
  ignoredNoise: number;
};

type NativeAutoCaptureBridge = {
  isNotificationAccessEnabled: () => Promise<boolean>;
  openNotificationAccessSettings: () => Promise<boolean>;
  isCaptureEnabled: () => Promise<boolean>;
  setCaptureEnabled: (enabled: boolean) => Promise<boolean>;
  drainPendingEvents: () => Promise<string>;
  peekPendingCount: () => Promise<number>;
  addListener?: (eventName: string) => void;
  removeListeners?: (count: number) => void;
};

const PACKAGE_LABELS: Record<string, { label: string; provider: UpiProvider | 'Bank' }> = {
  'com.google.android.apps.nbu.paisa.user': { label: 'GPay', provider: 'GPay' },
  'com.phonepe.app': { label: 'PhonePe', provider: 'PhonePe' },
  'net.one97.paytm': { label: 'Paytm', provider: 'Paytm' },
  'in.amazon.mShop.android.shopping': { label: 'Amazon Pay', provider: 'Amazon Pay' },
  'in.org.npci.upiapp': { label: 'BHIM', provider: 'BHIM' },
  'com.dreamplug.androidapp': { label: 'CRED', provider: 'UPI' },
  'money.super.payments': { label: 'super.money', provider: 'UPI' },
  'com.fampay.in': { label: 'FamPay', provider: 'UPI' },
  'com.google.android.apps.messaging': { label: 'SMS', provider: 'Bank' },
  'com.samsung.android.messaging': { label: 'SMS', provider: 'Bank' },
  'com.android.mms': { label: 'SMS', provider: 'Bank' },
  'com.oneplus.mms': { label: 'SMS', provider: 'Bank' },
  'com.miui.sms': { label: 'SMS', provider: 'Bank' },
  'com.truecaller': { label: 'SMS', provider: 'Bank' },
  'com.sbi.lotusintouch': { label: 'SBI', provider: 'Bank' },
  'com.sbi.SBIFreedomPlus': { label: 'SBI', provider: 'Bank' },
  'com.snapwork.hdfc': { label: 'HDFC', provider: 'Bank' },
  'com.csam.icici.bank.imobile': { label: 'ICICI', provider: 'Bank' },
  'com.axis.mobile': { label: 'Axis', provider: 'Bank' },
  'com.msf.kbank.mobile': { label: 'Kotak', provider: 'Bank' },
  'com.indianbank.indsmart': { label: 'Indian Bank', provider: 'Bank' },
  'com.canarabank.mobility': { label: 'Canara Bank', provider: 'Bank' },
  'com.idfcfirstbank.optimus': { label: 'IDFC FIRST', provider: 'Bank' },
  'com.jupiter.money': { label: 'Jupiter', provider: 'Bank' },
  'com.epifi.paisa': { label: 'Fi Money', provider: 'Bank' },
  'com.slice.pay': { label: 'Slice', provider: 'Bank' },
};

const DEDUPE_WINDOW_MS = 3 * 60 * 1000;
const MAX_STORED_ITEMS = 30;

const REJECT_PATTERNS = [
  /\b(?:otp|one[\s-]time\s+password|verification\s+code|login\s+code|mpin|cvv)\b/i,
  /\b(?:failed|declined|unsuccessful|rejected|could\s+not\s+be\s+processed|insufficient\s+(?:balance|funds))\b/i,
  /\b(?:win\s+up\s*to|get\s+(?:flat\s+)?(?:₹|rs\.?)\s*\d+\s+(?:off|cashback)|pre[\s-]?approved|apply\s+now|eligible\s+for|instant\s+loan|offer\s+valid|use\s+code|flat\s+\d+%\s+off|upto\s+\d+%)\b/i,
  /\b(?:bill\s+is\s+due|payment\s+due\s+on|reminder\s+to\s+pay|emi\s+due|request(?:ed)?\s+(?:₹|rs\.?|money)|collect\s+request)\b/i,
];

const TRANSACTION_VERB_REGEX =
  /\b(?:paid|sent|debited|received|credited|spent|withdrawn|payment\s+of|cashback|refund|transferred|trf)\b/i;

const BANK_DEBIT_REGEX = /\b(?:debited|spent|withdrawn|paid|sent|purchase|deducted)\b/i;
const BANK_CREDIT_REGEX = /\b(?:credited|received|deposited|refund|cashback|salary)\b/i;

const listeners = new Set<() => void>();
const memoryCache = new Map<string, AutoCaptureState>();

function getBridge(): NativeAutoCaptureBridge | null {
  if (Platform.OS !== 'android') return null;
  const mod = NativeModules?.VaultaAutoCapture as NativeAutoCaptureBridge | undefined;
  return mod && typeof mod.drainPendingEvents === 'function' ? mod : null;
}

export function isNativeAutoCaptureAvailable(): boolean {
  return getBridge() !== null;
}

export async function isNotificationAccessEnabled(): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return false;
  try {
    return !!(await bridge.isNotificationAccessEnabled());
  } catch {
    return false;
  }
}

export async function openNotificationAccessSettings(): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return false;
  try {
    return !!(await bridge.openNotificationAccessSettings());
  } catch {
    return false;
  }
}

export async function isNativeCaptureEnabled(): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return false;
  try {
    return !!(await bridge.isCaptureEnabled());
  } catch {
    return false;
  }
}

export async function setNativeCaptureEnabled(enabled: boolean): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return false;
  try {
    return !!(await bridge.setCaptureEnabled(enabled));
  } catch {
    return false;
  }
}

export async function drainNativeEvents(): Promise<RawNotificationEvent[]> {
  const bridge = getBridge();
  if (!bridge) return [];
  try {
    const rawJson = await bridge.drainPendingEvents();
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RawNotificationEvent =>
        !!item &&
        typeof item.id === 'string' &&
        typeof item.packageName === 'string' &&
        typeof item.text === 'string' &&
        typeof item.postedAt === 'number',
    );
  } catch {
    return [];
  }
}

export function subscribeNativeAutoCapture(
  onEvent: (event: RawNotificationEvent) => void,
): () => void {
  const bridge = getBridge();
  if (!bridge) return () => {};
  const emitter = new NativeEventEmitter(bridge as never);
  const sub = emitter.addListener('VaultaAutoCaptureEvent', (payload: unknown) => {
    if (typeof payload !== 'string') return;
    try {
      const parsed = JSON.parse(payload) as RawNotificationEvent;
      if (parsed && typeof parsed.id === 'string' && typeof parsed.text === 'string') {
        onEvent(parsed);
      }
    } catch {
      // Ignore malformed native payload.
    }
  });
  return () => sub.remove();
}

function storageKey(uid: string): string {
  return 'vaulta.autocapture.' + uid;
}

function defaultState(): AutoCaptureState {
  return { mode: 'smart', queue: [], recent: [] };
}

export function getAutoCaptureState(uid: string): AutoCaptureState {
  const cached = memoryCache.get(uid);
  if (cached) return cached;
  try {
    const raw = SecureStore.getItem(storageKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AutoCaptureState>;
      const state: AutoCaptureState = {
        mode:
          parsed.mode === 'auto' || parsed.mode === 'review' || parsed.mode === 'smart'
            ? parsed.mode
            : 'smart',
        queue: Array.isArray(parsed.queue) ? parsed.queue.slice(0, MAX_STORED_ITEMS) : [],
        recent: Array.isArray(parsed.recent) ? parsed.recent.slice(0, MAX_STORED_ITEMS) : [],
      };
      memoryCache.set(uid, state);
      return state;
    }
  } catch {
    // Fall back to default state on storage errors.
  }
  const fresh = defaultState();
  memoryCache.set(uid, fresh);
  return fresh;
}

function persistState(uid: string, next: AutoCaptureState) {
  const trimmed: AutoCaptureState = {
    mode: next.mode,
    queue: next.queue.slice(0, MAX_STORED_ITEMS),
    recent: next.recent.slice(0, MAX_STORED_ITEMS),
  };
  memoryCache.set(uid, trimmed);
  try {
    SecureStore.setItem(storageKey(uid), JSON.stringify(trimmed));
  } catch {
    // Keep in-memory state if SecureStore write fails.
  }
  for (const fn of listeners) fn();
}

export function subscribeAutoCaptureState(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setAutoCaptureMode(uid: string, mode: AutoCaptureMode) {
  const state = getAutoCaptureState(uid);
  if (state.mode === mode) return;
  persistState(uid, { ...state, mode });
}

export function clearAutoCaptureState(uid: string) {
  memoryCache.delete(uid);
  try {
    SecureStore.deleteItemAsync(storageKey(uid)).catch(() => {});
  } catch {
    // Ignore cleanup errors.
  }
  for (const fn of listeners) fn();
}

function parseAmountPaise(text: string): number {
  const match = /(?:₹|\b(?:rs\.?|inr\.?))\s*([0-9][0-9,]*(?:\.\d{1,2})?)\b/i.exec(text);
  if (!match) return 0;
  const cleaned = match[1].replace(/,/g, '');
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * 100);
}

function extractBankMerchant(text: string, type: 'expense' | 'income'): string {
  const patterns =
    type === 'expense'
      ? [
          /\b(?:at\s+|to\s+|info[:\s]+(?:upi\/)?|vpa\s+|merchant[:\s]+)([A-Za-z0-9][A-Za-z0-9 .&'-]{1,40}?)(?=\s+(?:on|via|from|using|ref|utr|upi|bal|avl|for|with|\d{2}[/-])|[.,;()/\n]|$)/i,
          /\bupi\/(?:dr|p2m|p2a)\/\d+\/([A-Za-z0-9][A-Za-z0-9 .&'-]{1,36})/i,
        ]
      : [
          /\b(?:from\s+|by\s+|info[:\s]+(?:upi\/)?|towards\s+)([A-Za-z0-9][A-Za-z0-9 .&'-]{1,40}?)(?=\s+(?:on|via|to|ref|utr|upi|bal|avl|\d{2}[/-])|[.,;()/\n]|$)/i,
        ];

  for (const re of patterns) {
    const m = re.exec(text);
    if (m?.[1]) {
      const candidate = m[1].trim().replace(/\s+/g, ' ');
      if (
        candidate.length >= 2 &&
        !/^(?:your|a\/c|acct|account|bank|card|xx\d+|upi|rs|inr)$/i.test(candidate)
      ) {
        return candidate;
      }
    }
  }
  if (/\bsalary\b/i.test(text)) return 'Salary';
  if (/\bcashback\b/i.test(text)) return 'Cashback';
  if (/\brefund\b/i.test(text)) return 'Refund';
  if (/\batm\b/i.test(text)) return 'ATM Withdrawal';
  return '';
}

function pickFallbackCategory(
  cache: Cache,
  type: 'expense' | 'income',
  haystack: string,
): { categoryId: string | null; categoryName: string | null } {
  const cats = cache.list('categories').filter((c) => c.data.kind === type && !c.data.redirect);
  if (!cats.length) return { categoryId: null, categoryName: null };

  const lower = haystack.toLowerCase();
  if (type === 'income') {
    const salary = cats.find((c) => /salary|payroll/i.test(c.data.name));
    if (salary && /\bsalary|payroll|stipend\b/i.test(lower)) {
      return { categoryId: salary.id, categoryName: salary.data.name };
    }
    const refund = cats.find((c) => /refund|cashback|other/i.test(c.data.name));
    if (refund && /\brefund|cashback|reward\b/i.test(lower)) {
      return { categoryId: refund.id, categoryName: refund.data.name };
    }
  }

  for (const cat of cats) {
    const words = cat.data.name
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 3);
    if (words.some((w) => lower.includes(w))) {
      return { categoryId: cat.id, categoryName: cat.data.name };
    }
  }

  const fallback =
    cats.find((c) => /other|misc|general/i.test(c.data.name)) ??
    [...cats].sort((a, b) => b.data.usageCount - a.data.usageCount)[0];
  return fallback
    ? { categoryId: fallback.id, categoryName: fallback.data.name }
    : { categoryId: null, categoryName: null };
}

function pickBankAccount(
  cache: Cache,
  haystack: string,
): { accountId: string | null; accountName: string | null } {
  const active = cache
    .list('accounts')
    .filter((a) => !a.data.isArchived)
    .sort((a, b) => a.data.sortOrder - b.data.sortOrder);
  if (!active.length) return { accountId: null, accountName: null };

  const lower = haystack.toLowerCase();
  const exact = active.find((a) => lower.includes(a.data.name.toLowerCase()));
  if (exact) return { accountId: exact.id, accountName: exact.data.name };

  if (/\b(?:sbi|hdfc|icici|axis|kotak|indian\s+bank|canara|pnb|bob|a\/c|acct|card|neft|imps|rtgs|salary)\b/i.test(lower)) {
    const bank = active.find((a) => a.data.type === 'bank');
    if (bank) return { accountId: bank.id, accountName: bank.data.name };
  }

  const upi = active.find((a) => a.data.name.toLowerCase().includes('upi'));
  if (upi) return { accountId: upi.id, accountName: upi.data.name };

  const bank = active.find((a) => a.data.type === 'bank');
  if (bank) return { accountId: bank.id, accountName: bank.data.name };

  return { accountId: active[0].id, accountName: active[0].data.name };
}

/**
 * Parses an Android payment/bank/SMS notification into a structured transaction suggestion.
 * Returns null for OTPs, promos, failed alerts, or non-payment notifications.
 */
export function parsePaymentNotification(
  event: RawNotificationEvent,
  cache: Cache,
): ParsedNotification | null {
  const combined = [event.title.trim(), event.text.trim()].filter(Boolean).join(' — ').trim();
  if (!combined) return null;

  for (const reject of REJECT_PATTERNS) {
    if (reject.test(combined)) return null;
  }

  if (!TRANSACTION_VERB_REGEX.test(combined)) return null;

  const pkgInfo = PACKAGE_LABELS[event.packageName];
  const sourceApp = pkgInfo?.label ?? 'Payment';
  const occurredAt = new Date(
    Number.isFinite(event.postedAt) && event.postedAt > 0 ? event.postedAt : Date.now(),
  ).toISOString();

  // First try Vaulta's existing rich UPI & history-aware parser.
  const enrichedForUpi =
    pkgInfo && pkgInfo.provider !== 'Bank' && !combined.toLowerCase().includes(pkgInfo.label.toLowerCase())
      ? `${combined} via ${pkgInfo.label}`
      : combined;

  const upi = parseUpiSnippet(enrichedForUpi, cache);
  if (upi) {
    const resolvedProvider: UpiProvider | 'Bank' =
      pkgInfo?.provider === 'Bank' && upi.provider === 'UPI' && !/\bupi\b/i.test(combined)
        ? 'Bank'
        : upi.provider;

    const resolvedMerchant =
      upi.merchant || (!upi.needsName ? extractBankMerchant(combined, upi.type) : '');
    const resolvedNote =
      upi.merchant
        ? upi.note
        : resolvedMerchant
          ? `${resolvedMerchant} · ${resolvedProvider === 'Bank' ? sourceApp : resolvedProvider}`
          : upi.note;

    const fallbackCat =
      upi.categoryId === null
        ? pickFallbackCategory(cache, upi.type, `${resolvedMerchant} ${combined}`)
        : { categoryId: upi.categoryId, categoryName: upi.categoryName };

    const confidence: 'high' | 'medium' =
      !upi.needsName &&
      !!resolvedMerchant &&
      !!fallbackCat.categoryId &&
      !!upi.accountId &&
      (upi.confidence === 'high' || !!pkgInfo)
        ? 'high'
        : 'medium';

    return {
      eventId: event.id,
      packageName: event.packageName,
      sourceApp,
      rawText: combined.slice(0, 500),
      type: upi.type,
      amountPaise: upi.amountPaise,
      merchant: resolvedMerchant,
      note: resolvedNote.slice(0, 120),
      provider: resolvedProvider,
      upiId: upi.upiId,
      needsName: upi.needsName,
      categoryId: fallbackCat.categoryId,
      categoryName: fallbackCat.categoryName,
      accountId: upi.accountId,
      accountName: upi.accountName,
      confidence,
      matchedHistory: upi.matchedHistory,
      occurredAt,
    };
  }

  // Fallback parser for bank/card/ATM alerts that don't mention UPI keywords.
  const amountPaise = parseAmountPaise(combined);
  if (!(amountPaise > 0)) return null;

  const isCredit = BANK_CREDIT_REGEX.test(combined) && !BANK_DEBIT_REGEX.test(combined);
  const type: 'expense' | 'income' = isCredit ? 'income' : 'expense';
  const merchant = extractBankMerchant(combined, type);
  const cat = pickFallbackCategory(cache, type, `${merchant} ${combined}`);
  const acc = pickBankAccount(cache, `${merchant} ${combined}`);
  const note = merchant ? `${merchant} · ${sourceApp}` : `Auto · ${sourceApp}`;

  return {
    eventId: event.id,
    packageName: event.packageName,
    sourceApp,
    rawText: combined.slice(0, 500),
    type,
    amountPaise,
    merchant,
    note: note.slice(0, 120),
    provider: pkgInfo?.provider ?? 'Bank',
    upiId: null,
    needsName: !merchant,
    categoryId: cat.categoryId,
    categoryName: cat.categoryName,
    accountId: acc.accountId,
    accountName: acc.accountName,
    confidence: merchant && cat.categoryId && acc.accountId ? 'high' : 'medium',
    matchedHistory: false,
    occurredAt,
  };
}

/**
 * Prevents double-logging when both a UPI app (e.g. GPay) and a Bank SMS fire for the same payment.
 */
export function isDuplicatePayment(
  parsed: ParsedNotification,
  cache: Cache,
  state: AutoCaptureState,
): boolean {
  const targetMs = Date.parse(parsed.occurredAt);
  if (!Number.isFinite(targetMs)) return false;

  // Check existing non-deleted transactions in the ledger cache.
  for (const row of cache.list('transactions')) {
    if (row.data.deletedAt !== null) continue;
    if (row.data.type !== parsed.type) continue;
    if (row.data.amountPaise !== parsed.amountPaise) continue;
    const txMs = Date.parse(row.data.occurredAt);
    if (Number.isFinite(txMs) && Math.abs(txMs - targetMs) <= DEDUPE_WINDOW_MS) {
      return true;
    }
  }

  // Check queued review items.
  for (const item of state.queue) {
    if (item.parsed.eventId === parsed.eventId) return true;
    if (item.parsed.type !== parsed.type || item.parsed.amountPaise !== parsed.amountPaise) continue;
    const itemMs = Date.parse(item.parsed.occurredAt);
    if (Number.isFinite(itemMs) && Math.abs(itemMs - targetMs) <= DEDUPE_WINDOW_MS) {
      return true;
    }
  }

  // Check recently auto-saved records (excluding undone ones so user can re-add if needed).
  for (const rec of state.recent) {
    if (rec.undone) continue;
    if (rec.parsed.eventId === parsed.eventId) return true;
    if (rec.parsed.type !== parsed.type || rec.parsed.amountPaise !== parsed.amountPaise) continue;
    const recMs = Date.parse(rec.parsed.occurredAt);
    if (Number.isFinite(recMs) && Math.abs(recMs - targetMs) <= DEDUPE_WINDOW_MS) {
      return true;
    }
  }

  return false;
}

function saveParsedTransaction(ledger: Ledger, parsed: ParsedNotification): string {
  if (!parsed.accountId || !parsed.categoryId) {
    throw new Error('Missing account or category for auto-capture');
  }
  const monthKey = localDate(new Date(parsed.occurredAt)).slice(0, 7);
  return ledger.save('transactions', {
    type: parsed.type,
    amountPaise: parsed.amountPaise,
    accountId: parsed.accountId,
    toAccountId: null,
    categoryId: parsed.categoryId,
    note: parsed.note.slice(0, 500),
    occurredAt: parsed.occurredAt,
    monthKey,
    recurringId: null,
    linkedExpenseId: null,
    deletedAt: null,
  });
}

function buildQueueReason(parsed: ParsedNotification): string {
  if (parsed.needsName || !parsed.merchant) return 'Confirm merchant name & category';
  if (!parsed.categoryId) return 'Pick a category to save';
  if (!parsed.accountId) return 'Pick an account to save';
  if (parsed.confidence !== 'high') return 'Quick check before saving';
  return 'Waiting for review';
}

/**
 * Processes raw Android notifications through Smart Auto-Add:
 * - High-confidence matches auto-save directly into the ledger (in 'smart' or 'auto' mode).
 * - Ambiguous matches (or all matches in 'review' mode) go into the 1-tap Review Inbox.
 */
export function processIncomingNotifications(
  ledger: Ledger,
  events: RawNotificationEvent[],
  onAutoSaved?: (record: AutoCapturedRecord) => void,
): AutoCaptureProcessResult {
  const uid = ledger.cache.uid;
  let state = getAutoCaptureState(uid);
  const autoSaved: AutoCapturedRecord[] = [];
  const queued: AutoCaptureQueueItem[] = [];
  let skippedDuplicates = 0;
  let ignoredNoise = 0;

  for (const event of events) {
    const parsed = parsePaymentNotification(event, ledger.cache);
    if (!parsed) {
      ignoredNoise++;
      continue;
    }
    if (isDuplicatePayment(parsed, ledger.cache, state)) {
      skippedDuplicates++;
      continue;
    }

    const canSave = !!parsed.accountId && !!parsed.categoryId;
    const shouldAutoSave =
      canSave &&
      (state.mode === 'auto' ||
        (state.mode === 'smart' && parsed.confidence === 'high' && !parsed.needsName));

    if (shouldAutoSave) {
      const txId = saveParsedTransaction(ledger, parsed);
      const record: AutoCapturedRecord = {
        id: 'rec_' + event.id,
        txId,
        parsed,
        savedAt: Date.now(),
      };
      state = {
        ...state,
        recent: [record, ...state.recent].slice(0, MAX_STORED_ITEMS),
      };
      autoSaved.push(record);
      onAutoSaved?.(record);
    } else {
      const item: AutoCaptureQueueItem = {
        id: 'q_' + event.id,
        parsed,
        createdAt: Date.now(),
        reason: buildQueueReason(parsed),
      };
      state = {
        ...state,
        queue: [item, ...state.queue].slice(0, MAX_STORED_ITEMS),
      };
      queued.push(item);
    }
  }

  if (autoSaved.length > 0 || queued.length > 0) {
    persistState(uid, state);
  }

  return { autoSaved, queued, skippedDuplicates, ignoredNoise };
}

export function approveQueuedItem(ledger: Ledger, itemId: string): AutoCapturedRecord | null {
  const uid = ledger.cache.uid;
  const state = getAutoCaptureState(uid);
  const item = state.queue.find((q) => q.id === itemId);
  if (!item) return null;

  const fallbackCat =
    item.parsed.categoryId === null
      ? pickFallbackCategory(ledger.cache, item.parsed.type, item.parsed.rawText)
      : { categoryId: item.parsed.categoryId, categoryName: item.parsed.categoryName };
  const fallbackAcc =
    item.parsed.accountId === null
      ? pickBankAccount(ledger.cache, item.parsed.rawText)
      : { accountId: item.parsed.accountId, accountName: item.parsed.accountName };

  const readyParsed: ParsedNotification = {
    ...item.parsed,
    categoryId: fallbackCat.categoryId,
    categoryName: fallbackCat.categoryName,
    accountId: fallbackAcc.accountId,
    accountName: fallbackAcc.accountName,
  };
  if (!readyParsed.accountId || !readyParsed.categoryId) return null;

  const txId = saveParsedTransaction(ledger, readyParsed);
  const record: AutoCapturedRecord = {
    id: 'rec_' + item.parsed.eventId,
    txId,
    parsed: readyParsed,
    savedAt: Date.now(),
  };
  persistState(uid, {
    ...state,
    queue: state.queue.filter((q) => q.id !== itemId),
    recent: [record, ...state.recent].slice(0, MAX_STORED_ITEMS),
  });
  return record;
}

export function approveAllQueued(ledger: Ledger): AutoCapturedRecord[] {
  const uid = ledger.cache.uid;
  const queueIds = getAutoCaptureState(uid).queue.map((q) => q.id);
  const approved: AutoCapturedRecord[] = [];
  for (const id of queueIds) {
    const rec = approveQueuedItem(ledger, id);
    if (rec) approved.push(rec);
  }
  return approved;
}

export function dismissQueuedItem(uid: string, itemId: string) {
  const state = getAutoCaptureState(uid);
  persistState(uid, {
    ...state,
    queue: state.queue.filter((q) => q.id !== itemId),
  });
}

export function undoAutoCaptured(ledger: Ledger, txId: string): boolean {
  const uid = ledger.cache.uid;
  const row = ledger.cache.list('transactions').find((t) => t.id === txId);
  if (row && row.data.deletedAt === null) {
    ledger.save('transactions', { ...row.data, deletedAt: Date.now() }, txId);
  }
  const state = getAutoCaptureState(uid);
  const found = state.recent.some((r) => r.txId === txId);
  if (found) {
    persistState(uid, {
      ...state,
      recent: state.recent.map((r) => (r.txId === txId ? { ...r, undone: true } : r)),
    });
  }
  return !!row || found;
}

export function buildSampleNotification(
  kind: 'gpay' | 'salary' | 'bank_sms' | 'unknown_vpa',
): RawNotificationEvent {
  const now = Date.now();
  if (kind === 'gpay') {
    return {
      id: `sim_gpay_${now}`,
      packageName: 'com.google.android.apps.nbu.paisa.user',
      title: 'Google Pay',
      text: 'You paid ₹180 to Chai Point',
      postedAt: now,
    };
  }
  if (kind === 'salary') {
    return {
      id: `sim_salary_${now}`,
      packageName: 'com.google.android.apps.messaging',
      title: 'VM-HDFCBK',
      text: 'Rs 45,000.00 credited to your A/c XX5678 on 28Dec26 - Salary',
      postedAt: now,
    };
  }
  if (kind === 'bank_sms') {
    return {
      id: `sim_sms_${now}`,
      packageName: 'com.google.android.apps.messaging',
      title: 'AD-SBIBNK',
      text: 'A/c XX1234 debited by Rs.450.00 on 28Dec26 Info: UPI/Swiggy',
      postedAt: now,
    };
  }
  return {
    id: `sim_vpa_${now}`,
    packageName: 'com.phonepe.app',
    title: 'PhonePe',
    text: 'Paid ₹320 to 9876543210@ybl',
    postedAt: now,
  };
}
