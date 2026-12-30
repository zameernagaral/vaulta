import * as SecureStore from 'expo-secure-store';
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import type { Cache } from './cache';
import type { Ledger } from './ledger';
import { localDate, type Data } from './model';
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
  type: Data<'transactions'>['type'];
  toAccountId?: string | null;
  recurringId?: string | null;
  reference?: string;
  bankAccount?: boolean;
  walletAccount?: boolean;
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
  clearPendingEvents?: () => Promise<boolean>;
  addListener?: (eventName: string) => void;
  removeListeners?: (count: number) => void;
};

const PACKAGE_LABELS: Record<string, { label: string; provider: UpiProvider | 'Bank' }> = {
  'com.google.android.apps.nbu.paisa.user': { label: 'GPay', provider: 'GPay' },
  'com.hdfcbank.payzapp': { label: 'PayZapp', provider: 'UPI' },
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
  'com.fss.pnbpsp': { label: 'PNB', provider: 'Bank' },
  'com.bankofbaroda.mconnect': { label: 'Bank of Baroda', provider: 'Bank' },
  'com.unionbank.ecommerce.mobile.android': { label: 'Union Bank', provider: 'Bank' },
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
  /\b(?:(?:will be|to be) (?:debited|credited|deducted|charged)|(?:payment|transaction|top[- ]?up) (?:is )?pending|mandate (?:registered|created|cancelled|revoked))\b/i,
];

const TRANSACTION_VERB_REGEX =
  /\b(?:paid|sent|debited|deducted|received|credited|deposited|spent|withdrawn|charged|payment\s+of|cashback|refund|transferred|trf)\b/i;

const BANK_DEBIT_REGEX = /\b(?:debited|spent|withdrawn|paid|sent|purchase|deducted|charged)\b/i;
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

const CHUNK_SIZE = 1800;

function readChunked(baseKey: string): string | null {
  try {
    const countRaw = SecureStore.getItem(baseKey + '.n');
    if (countRaw) {
      const count = Number(countRaw);
      if (Number.isInteger(count) && count > 0 && count <= 64) {
        let out = '';
        for (let i = 0; i < count; i++) {
          const part = SecureStore.getItem(`${baseKey}.${i}`);
          if (part === null) return null;
          out += part;
        }
        return out;
      }
    }
    return SecureStore.getItem(baseKey);
  } catch {
    return null;
  }
}

function writeChunked(baseKey: string, value: string): void {
  const prevCount = Number(SecureStore.getItem(baseKey + '.n') ?? '0') || 0;
  const count = Math.ceil(value.length / CHUNK_SIZE);
  for (let i = 0; i < count; i++) {
    SecureStore.setItem(`${baseKey}.${i}`, value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
  }
  SecureStore.setItem(baseKey + '.n', String(count));
  for (let i = count; i < prevCount; i++) {
    SecureStore.deleteItemAsync(`${baseKey}.${i}`).catch(() => {});
  }
}

function deleteChunked(baseKey: string): void {
  try {
    const count = Number(SecureStore.getItem(baseKey + '.n') ?? '0') || 0;
    for (let i = 0; i < count; i++) {
      SecureStore.deleteItemAsync(`${baseKey}.${i}`).catch(() => {});
    }
    SecureStore.deleteItemAsync(baseKey + '.n').catch(() => {});
    SecureStore.deleteItemAsync(baseKey).catch(() => {});
  } catch {
    // Ignore cleanup errors.
  }
}

export function getAutoCaptureState(uid: string): AutoCaptureState {
  const cached = memoryCache.get(uid);
  if (cached) return cached;
  try {
    const raw = readChunked(storageKey(uid));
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
    writeChunked(storageKey(uid), JSON.stringify(trimmed));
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
  deleteChunked(storageKey(uid));
  const bridge = getBridge();
  if (bridge?.clearPendingEvents) {
    void bridge.clearPendingEvents().catch(() => {});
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
          /\b(?:at\s+|to\s+|for\s+|towards?\s+|info[:\s]+(?:upi\/)?|vpa\s+|merchant[:\s]+)([A-Za-z0-9][A-Za-z0-9 .&'-]{1,40}?)(?=\s+(?:on|via|from|using|ref|utr|upi|bal|avl|for|with|successfully|\d{2}[/-])|[.,;()/\n]|$)/i,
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

const ACCOUNT_NUMBER = String.raw`(?:a\s*\/\s*c|acct\.?|account)\s*(?:(?:no\.?|ending(?:\s+in)?)\s*)?[:#]?\s*[*xX•●\s]*(\d{3,})\b`;
const BANK_LABEL = String.raw`(?:([\p{L}][\p{L}\d .&'-]*?)\s+)?`;
const BANK_ACCOUNT_PATTERN = BANK_LABEL + ACCOUNT_NUMBER;
const BANK_SENT = new RegExp(
  String.raw`\b(?:(?:sent|paid|transferred)\s+[^\n]*?|debited|deducted)\s+from\s+(?:your\s+)?${BANK_ACCOUNT_PATTERN}\s+to\s+(.+?)(?=\s+(?:on\s+)?\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b|\s+(?:ref|utr)\b|\n|$)`,
  'iu',
);
const BANK_RECEIVED = new RegExp(
  String.raw`\b(?:credited|deposited)\s+(?:to|in|into)\s+(?:your\s+)?${BANK_ACCOUNT_PATTERN}`,
  'iu',
);
const ACCOUNT_FOLLOWED_BY_ACTION = new RegExp(
  String.raw`\b${ACCOUNT_NUMBER}\s+(?:(?:has been|was|is)\s+)?(debited|deducted|charged|credited|deposited)\b`,
  'iu',
);
const FUNDING_ACCOUNT = new RegExp(
  String.raw`\b(?:from|using|via|with)\s+(?:your\s+)?${BANK_ACCOUNT_PATTERN}`,
  'iu',
);
const WALLET_NAME = String.raw`(?:upi[\s-]*lite|pay\s*zapp\s+(?:prepaid\s+)?wallet)`;
const WALLET_TOP_UP = new RegExp(
  String.raw`\b(?:added|loaded|topped\s+up|transferred)\s+(?:successfully\s+)?(?:to|into)\s+(?:your\s+)?(${WALLET_NAME})\b`,
  'i',
);
const WALLET_DESTINATION = new RegExp(String.raw`\b(?:to|into)\s+(?:your\s+)?(${WALLET_NAME})\b`, 'i');
const WALLET_SOURCE = new RegExp(
  String.raw`\b(?:from|via|using|with|credited\s+to|refunded\s+to)\s+(?:your\s+)?(${WALLET_NAME})\b`,
  'i',
);

const MASKED_BANK_SOURCE = /\b(?:from|using|via|with)\s+(?:your\s+)?([\p{L}][\p{L} .&'-]*?)\s+[*xX•●]+\s*(\d{3,})\b/iu;

const BANK_NAMES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:hdfc|hdfcbk)\b/i, 'HDFC'],
  [/\b(?:sbi(?:upi|bnk|inb)?|state bank of india)\b/i, 'SBI'],
  [/\b(?:icici|icicib)\b/i, 'ICICI'],
  [/\b(?:axis(?:bk|b)?|axibnk)\b/i, 'Axis'],
  [/\b(?:kotak|kotakb)\b/i, 'Kotak'],
  [/\b(?:pnb|pnbbnk|punjab national bank)\b/i, 'PNB'],
  [/\b(?:bob|bobtxn|baroda)\b/i, 'Bank of Baroda'],
  [/\b(?:union bank|unionb)\b/i, 'Union Bank'],
  [/\b(?:indian bank|indbnk)\b/i, 'Indian Bank'],
  [/\b(?:canara|canbnk)\b/i, 'Canara'],
  [/\b(?:idfc(?: first)?|idfcbk)\b/i, 'IDFC FIRST'],
  [/\b(?:federal|fedbnk)\b/i, 'Federal'],
  [/\b(?:indusind|indusb)\b/i, 'IndusInd'],
  [/\b(?:yes bank|yesbnk)\b/i, 'Yes Bank'],
];

function bankNameFrom(text: string) {
  return BANK_NAMES.find(([pattern]) => pattern.test(text))?.[1];
}

function normalizeAccountName(name: string) {
  return name.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();
}

function matchBankAccount(cache: Cache, bankName: string | undefined, digits?: string) {
  const normalizedBank = normalizeAccountName(bankName ?? '').replace(/\bbank\b/g, '').trim().replace(/ +/g, ' ');
  const banks = cache.list('accounts').filter((a) => !a.data.isArchived && a.data.type === 'bank');
  const named = normalizedBank ? banks.filter(({ data: { name } }) =>
    bankNameFrom(name) === bankName ||
    ` ${normalizeAccountName(name)} `.includes(` ${normalizedBank} `),
  ) : [];
  const generic = banks.filter((a) => /^(?:savings(?: account)?|bank(?: account)?)(?:\s+[x*•]*\d{3,})?$/i.test(a.data.name));
  const eligible = named.length ? named : normalizedBank ? generic : banks;
  const numbered = eligible.filter((a) => /\d{3,}/.test(a.data.name));
  const suffix = digits?.slice(-4);
  const exact = suffix ? numbered.filter((a) => a.data.name.match(/\d{3,}/g)?.some((n) => n.endsWith(suffix))) : [];
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  const [only] = eligible;
  if (eligible.length === 1 && (named.length > 0 || banks.length === 1) && (!suffix || !numbered.length)) {
    return only;
  }
  return undefined;
}

function matchWallet(cache: Cache, wallet: string) {
  const lite = /upi[\s-]*lite/i.test(wallet);
  const wallets = cache.list('accounts').filter(({ data }) =>
    !data.isArchived && data.type === 'wallet' &&
    (lite ? /\bupi[\s-]*lite\b/i : /\bpay\s*zapp\b/i).test(data.name),
  );
  return wallets.length === 1 ? wallets[0] : undefined;
}

const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function bankTransactionDate(text: string, postedAt: number): string {
  const numeric = /\b(\d{1,2})([-/])(\d{1,2})\2(\d{4}|\d{2})\b/.exec(text);
  const named = /\b(\d{1,2})[- ]?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[- ]?(\d{4}|\d{2})\b/i.exec(text);
  const day = numeric?.[1] ?? named?.[1];
  const month = numeric?.[3] ?? (named ? String(MONTH_NAMES.indexOf(named[2].toLowerCase()) + 1) : undefined);
  const year = numeric?.[4] ?? named?.[3];
  if (day && month && year) {
    const date = `${year.length === 2 ? '20' + year : year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    const noon = new Date(`${date}T12:00:00+05:30`);
    if (Number.isFinite(+noon) && noon.toISOString().startsWith(date)) {
      const postedDateInIndia = new Date(postedAt + 330 * 60_000).toISOString().slice(0, 10);
      return postedDateInIndia === date ? new Date(postedAt).toISOString() : noon.toISOString();
    }
  }
  return new Date(postedAt).toISOString();
}

function paymentReference(text: string) {
  const match = /\b(?:ref(?:erence)?(?:\s*(?:no\.?|id))?|utr|upi(?:\s+(?:ref|transaction id))?|(?:txn|transaction)\s+id)\s*[:#-]?\s*([a-z]{0,8}\d[a-z0-9-]{7,25})\b/i.exec(text);
  return match?.[1].toUpperCase();
}

function parseBankAccountAlert(text: string, cache: Cache, postedAt: number, senderBank?: string) {
  const received = BANK_RECEIVED.exec(text);
  const sent = BANK_SENT.exec(text);
  const accountFirst = ACCOUNT_FOLLOWED_BY_ACTION.exec(text);
  const funding = FUNDING_ACCOUNT.exec(text) ?? MASKED_BANK_SOURCE.exec(text);
  const directional = [received, sent, funding].filter((m) => m !== null).sort((a, b) => a.index - b.index)[0];
  const match = accountFirst && (!directional || accountFirst.index < directional.index)
    ? undefined : directional;
  const topUp = WALLET_TOP_UP.exec(text)?.[1] ??
    (sent || (accountFirst && BANK_DEBIT_REGEX.test(accountFirst[2]))
      ? WALLET_DESTINATION.exec(text)?.[1] : undefined);
  if (!match && !accountFirst && !topUp) return null;
  if (match?.[1] && /\b(?:wallet|upi[\s-]*lite)\b/i.test(match[1]) && !topUp) return null;
  const amountPaise = parseAmountPaise(text);
  if (!amountPaise) return null;

  const precedingAccount = accountFirst ? text.slice(0, accountFirst.index).split(/\n| — /).at(-1) ?? '' : '';
  const bankLabel = match?.[1]?.trim();
  const bankName = (bankLabel && (bankNameFrom(bankLabel) ?? bankLabel)) ||
    bankNameFrom(precedingAccount) || senderBank ||
    precedingAccount.match(/\b([\p{L}][\p{L} .&'-]*?\s+Bank)\s*$/iu)?.[1];
  const suffix = match?.[2] ?? accountFirst?.[1];
  const account = suffix || bankName ? matchBankAccount(cache, bankName, suffix) : undefined;
  const income = !topUp && ((!!received && received === match) || /^(?:credited|deposited)$/i.test(accountFirst?.[2] ?? '') ||
    (!sent && !accountFirst && BANK_CREDIT_REGEX.test(text) && !BANK_DEBIT_REGEX.test(text)));
  const direction = income ? 'income' : 'expense';
  const merchant = topUp ? (/upi/i.test(topUp) ? 'UPI Lite top-up' : 'PayZapp Wallet top-up') :
    (sent?.[3]?.trim().replace(/\s+-\s*$/, '') ||
      extractBankMerchant(text, direction).replace(/^(?:VPA|your|Rs|INR)\b.*$/i, '') ||
      (income ? (/\b(?:upi|vpa)\b/i.test(text) ? 'UPI credit' : 'Bank credit') : 'Bank debit'));
  const payerVpa = income ? /\bfrom\s+VPA\s+([*\w.\-]+@[\w.\-]+)/i.exec(text)?.[1] : undefined;
  const investment = !income && !topUp && /\b(?:mutual\s+funds?|sip\s+(?:investment|purchase))\b/i.test(merchant);
  const investments = investment
    ? cache.list('accounts').filter((a) => !a.data.isArchived && a.data.type === 'investment')
    : [];
  const namedInvestments = investments.filter((a) => merchant.toLowerCase().includes(a.data.name.toLowerCase()));
  const destination = topUp ? matchWallet(cache, topUp) : namedInvestments.length === 1 ? namedInvestments[0] :
    investments.length === 1 ? investments[0] : undefined;
  const type: ParsedNotification['type'] = investment || topUp ? 'transfer' : direction;
  const occurredAt = bankTransactionDate(text, postedAt);
  const bills = type === 'expense' && account
    ? cache.list('recurring').filter(({ data }) => {
        const title = data.title.toLowerCase();
        const name = merchant.toLowerCase();
        return data.isActive && data.type === 'expense' && data.amountPaise === amountPaise &&
          data.accountId === account.id && (title === name || (name.length >= 4 && title.startsWith(name + ' ')));
      })
    : [];
  const bill = bills.length === 1 ? bills[0] : undefined;
  const candidates = cache.list('categories').filter((c) => !c.data.redirect && c.data.kind === type);
  const billCategory = bill ? candidates.find((c) => c.id === bill.data.categoryId) : undefined;
  const isMandate = /\bupi\s+mandate\b/i.test(text);
  const suggestion = type === 'transfer' ? null : parseUpiSnippet(
    income ? `Received ₹${amountPaise / 100} from ${merchant}` : `Paid ₹${amountPaise / 100} to ${merchant}`, cache,
  );
  const subscription = isMandate && !suggestion?.matchedHistory && /^(?:google(?: one| play| workspace)?|youtube(?: premium)?)$/i.test(merchant)
    ? candidates.find((c) => /^subscriptions?$/i.test(c.data.name))
    : undefined;
  const category = billCategory ?? subscription;
  const fallback = type === 'transfer' ? null : pickFallbackCategory(cache, type, merchant);
  const categoryId = category?.id ?? suggestion?.categoryId ?? fallback?.categoryId ?? null;
  const categoryName = category?.data.name ?? suggestion?.categoryName ?? fallback?.categoryName ?? null;

  return {
    type, amountPaise, merchant, occurredAt,
    note: [merchant, payerVpa, bankName].filter(Boolean).join(' · ').slice(0, 120),
    provider: 'Bank' as const,
    upiId: payerVpa ?? null,
    needsName: false,
    categoryId, categoryName,
    accountId: account?.id ?? null,
    accountName: account?.data.name ?? null,
    toAccountId: destination?.id ?? null,
    recurringId: billCategory ? bill?.id : null,
    confidence: account && (type === 'transfer' ? destination : categoryId) && bills.length <= 1
      ? 'high' as const : 'medium' as const,
    matchedHistory: suggestion?.matchedHistory ?? false,
    reference: paymentReference(text),
    bankAccount: true,
  };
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

  const paymentText = combined.split(/\s+(?:not\s+you\?|not\s+done\s+by\s+you\?)/i)[0];
  for (const reject of REJECT_PATTERNS) {
    if (reject.test(paymentText)) return null;
  }

  if (!TRANSACTION_VERB_REGEX.test(paymentText) && !WALLET_TOP_UP.test(paymentText)) return null;

  const pkgInfo = PACKAGE_LABELS[event.packageName];
  const sourceApp = pkgInfo?.label ?? 'Payment';
  const occurredAt = new Date(
    Number.isFinite(event.postedAt) && event.postedAt > 0 ? event.postedAt : Date.now(),
  ).toISOString();

  const senderBank = bankNameFrom(event.title) ??
    (pkgInfo?.provider === 'Bank' && pkgInfo.label !== 'SMS' ? pkgInfo.label : undefined);
  const bank = parseBankAccountAlert(paymentText, cache, Date.parse(occurredAt), senderBank);
  if (bank) {
    return {
      eventId: event.id, packageName: event.packageName, sourceApp,
      rawText: combined.slice(0, 500), ...bank,
    };
  }

  const payzapp = pkgInfo?.label === 'PayZapp' || /\bpayzapp?\b/i.test(event.title);
  const wallet = WALLET_SOURCE.exec(paymentText)?.[1] ??
    (/^upi[\s-]*lite\b/i.test(event.title) || /^upi[\s-]*lite\s+payment\b/i.test(event.text) ? 'UPI Lite' : undefined);
  const bankFundingHint = /\b(?:a\s*\/\s*c|acct|bank account|credit card|debit card|pixel card)\b/i.test(event.text);
  const payzappUpi = payzapp && /\b(?:payzapp upi|(?:via|using) upi)\b/i.test(paymentText);
  const payzappDeduction = payzapp && !payzappUpi && !bankFundingHint && /\bdeducted\b/i.test(paymentText);
  const selectedWallet = wallet ?? (payzappDeduction ? 'PayZapp' : undefined);
  const googlePay = pkgInfo?.provider === 'GPay' || /\b(?:google pay|gpay)\b/i.test(event.title);
  const needsBank = !selectedWallet && (!!senderBank || googlePay || payzappUpi || bankFundingHint);
  const explicitlyCard = /\b(?:credit card|pixel card)\b/i.test(event.text);
  const accountMatch = selectedWallet ? matchWallet(cache, selectedWallet) :
    needsBank && !explicitlyCard ? matchBankAccount(cache, senderBank) : undefined;
  const overrideAccount = selectedWallet || needsBank || payzapp
    ? { accountId: accountMatch?.id ?? null, accountName: accountMatch?.data.name ?? null }
    : null;

  // First try Vaulta's existing rich UPI & history-aware parser.
  const enrichedForUpi =
    pkgInfo && pkgInfo.provider !== 'Bank' && !combined.toLowerCase().includes(pkgInfo.label.toLowerCase())
      ? `${paymentText} via ${pkgInfo.label}`
      : paymentText;

  const upi = parseUpiSnippet(enrichedForUpi, cache);
  if (upi) {
    const resolvedProvider: UpiProvider | 'Bank' =
      pkgInfo?.provider === 'Bank' && upi.provider === 'UPI' && !/\bupi\b/i.test(combined)
        ? 'Bank'
        : upi.provider;

    const fallbackMerchant = !upi.merchant && !upi.needsName
      ? extractBankMerchant(paymentText, upi.type) ||
        (selectedWallet && accountMatch ? (upi.type === 'income' ? 'Wallet credit' : 'Wallet payment') : '')
      : '';
    const resolvedMerchant = upi.merchant || fallbackMerchant;
    const account = overrideAccount ?? upi;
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
      !!account.accountId &&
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
      accountId: account.accountId,
      accountName: account.accountName,
      bankAccount: needsBank && (!!senderBank || bankFundingHint),
      walletAccount: !!selectedWallet,
      confidence,
      matchedHistory: upi.matchedHistory,
      occurredAt: bankTransactionDate(paymentText, Date.parse(occurredAt)),
      reference: paymentReference(paymentText),
    };
  }

  // Fallback parser for bank/card/ATM alerts that don't mention UPI keywords.
  const amountPaise = parseAmountPaise(combined);
  if (!(amountPaise > 0)) return null;

  const isCredit = BANK_CREDIT_REGEX.test(combined) && !BANK_DEBIT_REGEX.test(combined);
  const type: 'expense' | 'income' = isCredit ? 'income' : 'expense';
  const merchant = extractBankMerchant(paymentText, type);
  const cat = pickFallbackCategory(cache, type, `${merchant} ${combined}`);
  const acc = overrideAccount ?? pickBankAccount(cache, paymentText);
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
    bankAccount: needsBank && (!!senderBank || bankFundingHint),
    walletAccount: !!selectedWallet,
    confidence: merchant && cat.categoryId && acc.accountId ? 'high' : 'medium',
    matchedHistory: false,
    occurredAt: bankTransactionDate(paymentText, Date.parse(occurredAt)),
    reference: paymentReference(paymentText),
  };
}

function sameMerchant(a: string, b: string) {
  const normalize = (name: string) => name.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();
  const left = normalize(a);
  const right = normalize(b);
  return left.length >= 3 && right.length >= 3 &&
    (left === right || left.startsWith(right + ' ') || right.startsWith(left + ' '));
}

function matchesPayment(a: ParsedNotification, b: ParsedNotification) {
  if (a.eventId === b.eventId) return true;
  if (a.amountPaise !== b.amountPaise) return false;
  const sameDirection = (a.type === 'income') === (b.type === 'income');
  if (!sameDirection) return false;
  if (a.reference && b.reference) return a.reference === b.reference;
  const bothHaveFundingDetails = (a.bankAccount || a.walletAccount) && (b.bankAccount || b.walletAccount);
  if ((a.walletAccount || b.walletAccount || bothHaveFundingDetails) && a.accountId !== b.accountId) return false;
  if (Math.abs(Date.parse(a.occurredAt) - Date.parse(b.occurredAt)) > DEDUPE_WINDOW_MS) return false;
  return a.packageName !== b.packageName && sameMerchant(a.merchant, b.merchant);
}

/**
 * Prevents double-logging when both a payment app and a bank alert describe the same transaction.
 */
export function isDuplicatePayment(
  parsed: ParsedNotification,
  cache: Cache,
  state: AutoCaptureState,
): boolean {
  const targetMs = Date.parse(parsed.occurredAt);
  if (!Number.isFinite(targetMs)) return false;
  const monthKey = localDate(new Date(targetMs)).slice(0, 7);
  const captureId = captureTransactionId(parsed, monthKey);
  if (captureId && cache.findTransaction(captureId)?.data.deletedAt === null) return true;
  if (billAlreadyPaid(parsed, cache, monthKey)) return true;
  if (state.queue.some((item) => matchesPayment(parsed, item.parsed))) return true;
  if (state.recent.some((record) => !record.undone && matchesPayment(parsed, record.parsed))) return true;

  const rows = monthKey === cache.period ? cache.list('transactions') : cache.transactionsFor(monthKey) ?? [];
  const knownIds = new Set(state.recent.map((record) => record.txId));
  return rows.some(({ id, data }) =>
    data.deletedAt === null && data.amountPaise === parsed.amountPaise && data.type === parsed.type &&
    !knownIds.has(id) && Math.abs(Date.parse(data.occurredAt) - targetMs) <= DEDUPE_WINDOW_MS &&
    !id.startsWith('capture_') && data.accountId === parsed.accountId &&
    sameMerchant(data.note.split(' · ')[0], parsed.merchant),
  );
}

function billAlreadyPaid(parsed: ParsedNotification, cache: Cache, monthKey: string) {
  return !!parsed.recurringId && cache.list('recurring').some((bill) =>
    bill.id === parsed.recurringId && bill.data.lastPaidMonth === monthKey);
}

function canSaveParsed(parsed: ParsedNotification) {
  return !!parsed.accountId && (parsed.type === 'transfer' ? !!parsed.toAccountId : !!parsed.categoryId);
}

function captureTransactionId(parsed: ParsedNotification, monthKey: string) {
  if (parsed.recurringId) return `bill_${parsed.recurringId}_${monthKey}`;
  if ((parsed.bankAccount || parsed.walletAccount) && parsed.accountId && parsed.reference) {
    return `capture_${parsed.reference}_${monthKey}_${parsed.type}`;
  }
  return undefined;
}

function saveParsedTransaction(ledger: Ledger, parsed: ParsedNotification, existingId?: string): string {
  if (!parsed.accountId || !canSaveParsed(parsed)) {
    throw new Error('Missing account, destination or category for auto-capture');
  }
  const monthKey = localDate(new Date(parsed.occurredAt)).slice(0, 7);
  return ledger.save('transactions', {
    type: parsed.type,
    amountPaise: parsed.amountPaise,
    accountId: parsed.accountId,
    toAccountId: parsed.toAccountId ?? null,
    categoryId: parsed.categoryId,
    note: parsed.note.slice(0, 500),
    occurredAt: parsed.occurredAt,
    monthKey,
    recurringId: parsed.recurringId ?? null,
    linkedExpenseId: null,
    deletedAt: null,
  }, existingId ?? captureTransactionId(parsed, monthKey), { allowOtherMonth: true });
}

function buildQueueReason(parsed: ParsedNotification): string {
  if (parsed.needsName || !parsed.merchant) return 'Confirm merchant name & category';
  if (!parsed.accountId) return 'Pick the account to save';
  if (parsed.type === 'transfer' && !parsed.toAccountId) return 'Pick the destination account';
  if (parsed.type !== 'transfer' && !parsed.categoryId) return 'Pick a category to save';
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

  const parsedEvents = events.map((event) => parsePaymentNotification(event, ledger.cache));
  parsedEvents.sort((a, b) => Number(!!b?.bankAccount) - Number(!!a?.bankAccount));
  for (const parsed of parsedEvents) {
    if (!parsed) {
      ignoredNoise++;
      continue;
    }
    const priorQueue = parsed.bankAccount && parsed.accountId
      ? state.queue.find((item) => !item.parsed.bankAccount && matchesPayment(parsed, item.parsed))
      : undefined;
    const queue = priorQueue ? state.queue.filter((item) => item.id !== priorQueue.id) : state.queue;
    const duplicate = isDuplicatePayment(parsed, ledger.cache, { ...state, queue });
    const canSave = canSaveParsed(parsed);
    const shouldAutoSave =
      canSave &&
      (state.mode === 'auto' ||
        (state.mode === 'smart' && parsed.confidence === 'high' && !parsed.needsName));

    const monthKey = localDate(new Date(parsed.occurredAt)).slice(0, 7);
    const captureId = captureTransactionId(parsed, monthKey);
    const alreadySaved = captureId && ledger.cache.findTransaction(captureId)?.data.deletedAt === null;
    const earlier = parsed.bankAccount && shouldAutoSave && !alreadySaved && !billAlreadyPaid(parsed, ledger.cache, monthKey)
      ? state.recent.find((record) => {
          if (record.undone || record.parsed.bankAccount || !matchesPayment(parsed, record.parsed)) return false;
          const tx = ledger.cache.findTransaction(record.txId)?.data;
          return tx && tx.deletedAt === null && !tx.recurringId && !tx.linkedExpenseId &&
            tx.monthKey === monthKey &&
            tx.type === record.parsed.type && tx.accountId === record.parsed.accountId &&
            tx.categoryId === record.parsed.categoryId && tx.note === record.parsed.note &&
            tx.amountPaise === record.parsed.amountPaise && tx.occurredAt === record.parsed.occurredAt;
        })
      : undefined;
    if (duplicate && !earlier) {
      skippedDuplicates++;
      continue;
    }

    let txId: string | undefined;
    if (shouldAutoSave) {
      try {
        txId = saveParsedTransaction(ledger, parsed, earlier?.txId);
      } catch {
        // A changed account or bill should leave this alert available for review.
      }
    }
    if (txId) {
      const record: AutoCapturedRecord = {
        id: 'rec_' + parsed.eventId,
        txId,
        parsed,
        savedAt: Date.now(),
      };
      state = {
        ...state,
        queue,
        recent: [record, ...state.recent.filter((item) => item.txId !== txId)].slice(0, MAX_STORED_ITEMS),
      };
      autoSaved.push(record);
      if (!earlier) onAutoSaved?.(record);
    } else {
      const item: AutoCaptureQueueItem = {
        id: 'q_' + parsed.eventId,
        parsed,
        createdAt: Date.now(),
        reason: buildQueueReason(parsed),
      };
      state = {
        ...state,
        queue: [item, ...queue].slice(0, MAX_STORED_ITEMS),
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

  if ((item.parsed.bankAccount || item.parsed.walletAccount || !item.parsed.accountId) && !canSaveParsed(item.parsed)) return null;
  const fallbackCat =
    item.parsed.type !== 'transfer' && item.parsed.categoryId === null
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
  if (!canSaveParsed(readyParsed)) return null;
  if (isDuplicatePayment(readyParsed, ledger.cache, { ...state, queue: [] })) return null;

  let txId: string;
  try {
    txId = saveParsedTransaction(ledger, readyParsed);
  } catch {
    return null;
  }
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
  const row = ledger.cache.findTransaction(txId);
  if (row && row.data.deletedAt === null) {
    ledger.save('transactions', { ...row.data, deletedAt: Date.now() }, txId, { allowOtherMonth: true });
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
      text: 'Rs 45,000.00 credited to your A/c XX5678 - Salary',
      postedAt: now,
    };
  }
  if (kind === 'bank_sms') {
    return {
      id: `sim_sms_${now}`,
      packageName: 'com.google.android.apps.messaging',
      title: 'AD-SBIBNK',
      text: 'A/c XX1234 debited by Rs.450.00 Info: UPI/Swiggy',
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
