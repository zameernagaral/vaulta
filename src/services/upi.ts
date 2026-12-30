import type { Cache } from './cache';

function prevPeriod(period: string, delta: number): string {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export type UpiProvider = 'GPay' | 'PhonePe' | 'Paytm' | 'Amazon Pay' | 'BHIM' | 'UPI';

export type UpiSuggestion = {
  raw: string;
  type: 'expense' | 'income';
  amountPaise: number;
  merchant: string;
  note: string;
  provider: UpiProvider;
  upiId: string | null;
  needsName: boolean;
  categoryId: string | null;
  categoryName: string | null;
  accountId: string | null;
  accountName: string | null;
  confidence: 'high' | 'medium';
  matchedHistory: boolean;
};

const MAX_SNIPPET_LENGTH = 1500;

const EXPENSE_KEYWORDS: readonly [string, readonly string[]][] = [
  [
    'Snacks & Tea',
    [
      'chai',
      'tea',
      'coffee',
      'cafe',
      'starbucks',
      'blue tokai',
      'third wave',
      'chaayos',
      'bakery',
      'snack',
      'snacks',
      'samosa',
      'juice',
      'ice cream',
      'baskin',
      'naturals',
    ],
  ],
  [
    'Food & Dining',
    [
      'swiggy',
      'zomato',
      'eatsure',
      'dominos',
      'pizza',
      'burger',
      'kfc',
      'mcdonald',
      'mcdonalds',
      'biryani',
      'restaurant',
      'dhaba',
      'dining',
      'food',
      'lunch',
      'dinner',
      'breakfast',
      'haldiram',
    ],
  ],
  [
    'Groceries',
    [
      'blinkit',
      'zepto',
      'instamart',
      'bigbasket',
      'dmart',
      'd-mart',
      'grocer',
      'groceries',
      'grocery',
      'supermarket',
      'kirana',
      'milk',
      'dairy',
      'vegetables',
      'fruits',
      'bbnow',
      'jiomart',
    ],
  ],
  [
    'Transport & Fuel',
    [
      'uber',
      'ola',
      'rapido',
      'metro',
      'irctc',
      'fuel',
      'petrol',
      'diesel',
      'hpcl',
      'bpcl',
      'iocl',
      'indian oil',
      'shell',
      'fastag',
      'toll',
      'parking',
      'cab',
      'auto',
      'rickshaw',
      'bus',
    ],
  ],
  [
    'Bills & Recharge',
    [
      'airtel',
      'jio',
      'vodafone',
      'bsnl',
      'recharge',
      'electricity',
      'bescom',
      'tata power',
      'adani electricity',
      'mahavitaran',
      'gas',
      'igl',
      'mgl',
      'water bill',
      'broadband',
      'act fibernet',
      'wifi',
      'dth',
      'tata play',
      'postpaid',
      'bill',
    ],
  ],
  [
    'Shopping',
    [
      'amazon',
      'flipkart',
      'myntra',
      'ajio',
      'meesho',
      'nykaa',
      'zudio',
      'westside',
      'decathlon',
      'croma',
      'reliance digital',
      'apple',
      'uniqlo',
      'zara',
      'mall',
      'store',
    ],
  ],
  [
    'Health & Pharmacy',
    [
      'apollo',
      'pharmeasy',
      '1mg',
      'medplus',
      'netmeds',
      'pharmacy',
      'chemist',
      'medical',
      'clinic',
      'hospital',
      'doctor',
      'diagnostic',
      'dentist',
    ],
  ],
  [
    'Entertainment',
    ['bookmyshow', 'pvr', 'inox', 'cinema', 'movie', 'ticket', 'steam', 'playstation', 'concert'],
  ],
  [
    'Subscriptions',
    [
      'spotify',
      'netflix',
      'youtube',
      'prime video',
      'hotstar',
      'jiohotstar',
      'sonyliv',
      'zee5',
      'icloud',
      'google one',
      'chatgpt',
      'claude',
      'membership',
      'subscription',
    ],
  ],
  [
    'Travel',
    [
      'makemytrip',
      'goibibo',
      'cleartrip',
      'indigo',
      'air india',
      'akasa',
      'vistara',
      'spicejet',
      'oyo',
      'airbnb',
      'hotel',
      'flight',
      'train',
      'redbus',
    ],
  ],
  ['Gifts & Family', ['gift', 'flower', 'ferns', 'igp', 'family', 'mom', 'dad']],
];

const INCOME_KEYWORDS: readonly [string, readonly string[]][] = [
  ['Refund & Cashback', ['cashback', 'cash back', 'refund', 'reward', 'reversal']],
  ['Salary', ['salary', 'payroll', 'stipend', 'wages']],
  ['Freelance', ['freelance', 'consulting', 'invoice', 'client']],
  ['Dividends & Interest', ['dividend', 'interest', 'coupon']],
];

function parseDecimalToPaise(rawNum: string): number {
  const normalized = rawNum.replace(/,/g, '').trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) return NaN;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(paise) && paise > 0 ? paise : NaN;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsKeyword(haystack: string, keyword: string): boolean {
  return new RegExp(`\\b${escapeRegex(keyword)}\\b`, 'i').test(haystack);
}

function detectProvider(text: string): { provider: UpiProvider; explicit: boolean } {
  if (/\b(?:google\s+pay|gpay)\b/i.test(text)) return { provider: 'GPay', explicit: true };
  if (/\b(?:phonepe|phone\s+pe)\b/i.test(text)) return { provider: 'PhonePe', explicit: true };
  if (/\bpaytm\b/i.test(text)) return { provider: 'Paytm', explicit: true };
  if (/\bamazon\s+pay\b/i.test(text)) return { provider: 'Amazon Pay', explicit: true };
  if (/\bbhim\b/i.test(text)) return { provider: 'BHIM', explicit: true };
  return { provider: 'UPI', explicit: /\bupi\b/i.test(text) };
}

function detectDirection(text: string): 'expense' | 'income' {
  const withoutGotPaid = text.replace(/\bgot\s+paid\b/gi, '');
  const hasOutgoing = /\b(?:debited|paid|sent|spent|withdrawn|deducted|charged|trf\s+to|transferred\s+to)\b/i.test(
    withoutGotPaid,
  );
  const hasExplicitIncome = /\b(?:received|deposited|got\s+paid|cashback|refund)\b/i.test(text);
  const hasStrongIncome = /\b(?:received|got\s+paid)\b/i.test(text) || /^\s*(?:cashback|refund)\b/i.test(text);
  const hasOwnAccountCredited =
    /\b(?:credited\s+to\s+(?:your\s+)?(?:a\/c|acct|account|wallet|bank)|(?:a\/c|acct|account|wallet)\s+[a-z0-9x*]+\s+(?:is\s+|has\s+been\s+)?credited|credited\s+(?:by|with)\s+(?:₹|rs\.?|inr\.?|\d))\b/i.test(
      text,
    );
  const hasRecipientVpaCredited = /\bcredited\s+to\s+(?:vpa\s+)?[a-z0-9._-]+@[a-z0-9-]+/i.test(text);

  if (hasOutgoing && !hasStrongIncome && !hasOwnAccountCredited) return 'expense';
  if (hasExplicitIncome || hasOwnAccountCredited) return 'income';
  if (/\bcredited\b/i.test(text) && !hasRecipientVpaCredited) return 'income';
  return 'expense';
}

function extractUpiId(text: string): string | null {
  const match = /\b([a-z0-9._-]{2,64}@[a-z0-9-]{2,32})(?![a-z0-9.-]*\.[a-z]{2,})/i.exec(text);
  return match ? match[1].toLowerCase() : null;
}

function isOpaqueUpiHandle(handle: string): boolean {
  if (/^\d{6,}$/.test(handle)) return true;
  if (/^(?:paytmqr|bharatpe|q\d+|gpay[-_]\d+|pos\.|merchant\d+|mab\.|ezetap|pinelabs)/i.test(handle)) {
    return true;
  }
  const digitCount = handle.match(/\d/g)?.length ?? 0;
  const letterCount = handle.match(/[a-z]/gi)?.length ?? 0;
  return letterCount < 3 || digitCount >= handle.length * 0.5;
}

function humanizeUpiHandle(upiId: string): string | null {
  const handle = upiId.split('@')[0] ?? '';
  if (!handle || isOpaqueUpiHandle(handle)) return null;
  const words = handle
    .replace(/\d+$/, '')
    .split(/[._-]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (words.length === 0) return null;
  return words
    .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
    .slice(0, 60);
}

/** Formats a UPI transaction note preserving the UPI ID so future snippets recall the name and category. */
export function formatUpiNote(
  merchant: string,
  upiId: string | null,
  provider: UpiProvider,
): string {
  const cleanName = merchant.trim();
  const label = cleanName
    ? upiId && !cleanName.toLowerCase().includes(upiId.toLowerCase())
      ? `${cleanName} (${upiId})`
      : cleanName
    : (upiId ?? '');
  return [label, provider].filter(Boolean).join(' · ').slice(0, 120);
}

function cleanMerchant(raw: string): string {
  return raw
    .replace(/(?:₹|\b(?:rs\.?|inr))\s*[0-9][0-9,]*(?:\.\d{1,2})?.*$/i, '')
    .replace(
      /\b(?:via|using|through|on|by|from)\s+(?:gpay|google\s+pay|phonepe|phone\s+pe|paytm|amazon\s+pay|bhim|upi(?:\s+lite)?)\b.*$/i,
      '',
    )
    .replace(/\b(?:upi\s*ref|ref\s*no\.?|txnid|txn\s*id|transaction\s*id|order\s*id|utr)\b.*$/i, '')
    .replace(/\b(?:successful|successfully|completed|confirmed|done)\b.*$/i, '')
    .replace(/^[\s:\-–—]+|[\s.,;:!?\-–—]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

function extractMerchant(text: string, type: 'expense' | 'income'): string {
  if (type === 'income') {
    const match = /\b(?:received\s+from|credited\s+(?:by|from)|from\s+vpa|from)\s+([^\n,;|]+)/i.exec(text);
    return match ? cleanMerchant(match[1]) : '';
  }
  const primary =
    /\b(?:trf\s+to|transferred\s+to|credited\s+to\s+(?:vpa\s+)?|paid\s+to|sent\s+to|to\s+vpa|to)\s+([^\n,;|]+)/i.exec(
      text,
    );
  if (primary) {
    const cleaned = cleanMerchant(primary[1]);
    if (cleaned) return cleaned;
  }
  const fallback = /\b(?:at|for)\s+([^\n,;|]+)/i.exec(text);
  return fallback ? cleanMerchant(fallback[1]) : '';
}

function extractSavedNameFromNote(note: string, upiId: string): string {
  const lower = note.toLowerCase();
  const parenIndex = lower.indexOf(`(${upiId})`);
  if (parenIndex > 0) {
    return note.slice(0, parenIndex).trim().slice(0, 60);
  }
  const head = note.split('·')[0]?.trim() ?? '';
  if (!head || head.toLowerCase() === upiId || head.includes('@')) return '';
  return head.slice(0, 60);
}

function recallFromHistory(
  cache: Cache,
  type: 'expense' | 'income',
  merchant: string,
  upiId: string | null,
): {
  categoryId: string | null;
  categoryName: string | null;
  matchedHistory: boolean;
  recalledName: string | null;
} {
  const rawCategories = cache.list('categories');
  const redirects = new Map(rawCategories.map((c) => [c.id, c.data.redirect]));
  const resolveCategoryId = (id: string) => {
    let current = id;
    for (let i = 0; i < rawCategories.length; i++) {
      const next = redirects.get(current);
      if (!next) break;
      current = next;
    }
    return current;
  };
  const activeCategories = rawCategories.filter((c) => !c.data.redirect && c.data.kind === type);
  const seenTx = new Set<string>();
  const allTxs = [
    ...cache.list('transactions'),
    ...(cache.transactionsFor?.(prevPeriod(cache.period, -1)) ?? []),
    ...(cache.transactionsFor?.(prevPeriod(cache.period, -2)) ?? []),
  ].filter((t) => {
    if (seenTx.has(t.id)) return false;
    seenTx.add(t.id);
    return !t.data.deletedAt && t.data.type === type;
  });
  const history = allTxs.sort((a, b) => b.data.occurredAt.localeCompare(a.data.occurredAt));

  if (upiId) {
    for (const tx of history) {
      if (tx.data.note.toLowerCase().includes(upiId)) {
        const recalledName = extractSavedNameFromNote(tx.data.note, upiId) || null;
        const resolvedId = tx.data.categoryId ? resolveCategoryId(tx.data.categoryId) : '';
        const matchedCat = resolvedId ? activeCategories.find((c) => c.id === resolvedId) : undefined;
        return {
          categoryId: matchedCat?.id ?? null,
          categoryName: matchedCat?.data.name ?? null,
          matchedHistory: !!matchedCat,
          recalledName,
        };
      }
    }
  }

  const normalizedMerchant = merchant.trim().toLowerCase();
  if (normalizedMerchant.length >= 3) {
    for (const tx of history) {
      if (tx.data.categoryId && tx.data.note.toLowerCase().includes(normalizedMerchant)) {
        const resolvedId = resolveCategoryId(tx.data.categoryId);
        const matchedCat = activeCategories.find((c) => c.id === resolvedId);
        if (matchedCat) {
          return {
            categoryId: matchedCat.id,
            categoryName: matchedCat.data.name,
            matchedHistory: true,
            recalledName: null,
          };
        }
      }
    }
  }

  return { categoryId: null, categoryName: null, matchedHistory: false, recalledName: null };
}

function suggestCategoryByKeyword(
  cache: Cache,
  type: 'expense' | 'income',
  haystack: string,
): { categoryId: string | null; categoryName: string | null } {
  const activeCategories = cache
    .list('categories')
    .filter((c) => !c.data.redirect && c.data.kind === type);
  const rules = type === 'income' ? INCOME_KEYWORDS : EXPENSE_KEYWORDS;
  for (const [categoryName, keywords] of rules) {
    if (keywords.some((kw) => containsKeyword(haystack, kw))) {
      const matchedCat = activeCategories.find(
        (c) => c.data.name.toLowerCase() === categoryName.toLowerCase(),
      );
      if (matchedCat) {
        return { categoryId: matchedCat.id, categoryName: matchedCat.data.name };
      }
    }
  }
  return { categoryId: null, categoryName: null };
}

function suggestAccount(
  cache: Cache,
  snippetLower: string,
): { accountId: string | null; accountName: string | null } {
  const activeByOrder = cache
    .list('accounts')
    .filter((a) => !a.data.isArchived)
    .sort((a, b) => a.data.sortOrder - b.data.sortOrder);
  if (activeByOrder.length === 0) return { accountId: null, accountName: null };

  const activeByNameLen = [...activeByOrder].sort((a, b) => b.data.name.length - a.data.name.length);

  for (const account of activeByNameLen) {
    if (containsKeyword(snippetLower, account.data.name.toLowerCase())) {
      return { accountId: account.id, accountName: account.data.name };
    }
  }

  for (const account of activeByNameLen) {
    const stem = account.data.name
      .toLowerCase()
      .replace(/\b(?:ef|wallet|account|a\/c)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (stem.length >= 4 && containsKeyword(snippetLower, stem)) {
      return { accountId: account.id, accountName: account.data.name };
    }
  }

  const hasBankSignal =
    /\b(?:bank|a\/c|acct|account|hdfc|sbi|icici|axis|kotak|idfc|indusind|canara|pnb|bob|baroda|federal|rbl|hsbc|citi)\b/i.test(
      snippetLower,
    );
  if (hasBankSignal) {
    const bankAccount = activeByOrder.find((a) => a.data.type === 'bank');
    if (bankAccount) return { accountId: bankAccount.id, accountName: bankAccount.data.name };
  }

  const upiAccount = activeByOrder.find((a) => a.data.name.toLowerCase().includes('upi'));
  if (upiAccount) return { accountId: upiAccount.id, accountName: upiAccount.data.name };

  const bankAccount = activeByOrder.find((a) => a.data.type === 'bank');
  if (bankAccount) return { accountId: bankAccount.id, accountName: bankAccount.data.name };

  return { accountId: activeByOrder[0].id, accountName: activeByOrder[0].data.name };
}

function parseUpiUri(trimmed: string, cache: Cache): UpiSuggestion | null {
  const queryStart = trimmed.indexOf('?');
  if (queryStart < 0) return null;
  const params = new URLSearchParams(trimmed.slice(queryStart + 1));
  const amountPaise = parseDecimalToPaise(params.get('am') ?? '');
  if (!(amountPaise > 0)) return null;

  const pn = cleanMerchant(params.get('pn') ?? '');
  const paRaw = (params.get('pa') ?? '').trim().toLowerCase();
  const upiId = /^[a-z0-9._-]{2,64}@[a-z0-9-]{2,32}$/.test(paRaw) ? paRaw : null;
  const tn = (params.get('tn') ?? '').trim();

  const history = recallFromHistory(cache, 'expense', pn, upiId);
  let merchant = pn || history.recalledName || '';
  let needsName = false;
  if (!merchant && upiId) {
    const humanized = humanizeUpiHandle(upiId);
    if (humanized) merchant = humanized;
    else needsName = true;
  }

  const noteParts = pn
    ? [merchant, tn && tn.toLowerCase() !== merchant.toLowerCase() ? tn : '', 'UPI']
        .filter(Boolean)
        .join(' · ')
        .slice(0, 120)
    : formatUpiNote(merchant, upiId, 'UPI');

  const haystack = `${merchant} ${tn} ${trimmed}`.toLowerCase();
  const keywordCat = history.categoryId
    ? { categoryId: history.categoryId, categoryName: history.categoryName }
    : suggestCategoryByKeyword(cache, 'expense', haystack);
  const acc = suggestAccount(cache, haystack);

  return {
    raw: trimmed,
    type: 'expense',
    amountPaise,
    merchant,
    note: noteParts || 'UPI',
    provider: 'UPI',
    upiId,
    needsName,
    categoryId: keywordCat.categoryId,
    categoryName: keywordCat.categoryName,
    accountId: acc.accountId,
    accountName: acc.accountName,
    confidence: merchant ? 'high' : 'medium',
    matchedHistory: history.matchedHistory,
  };
}

/**
 * Parses a copied or shared GPay/PhonePe/Paytm/Amazon Pay/BHIM/bank UPI snippet
 * and suggests amount, direction, note, category (from history or merchant keywords), and account.
 */
export function parseUpiSnippet(raw: string, cache: Cache): UpiSuggestion | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_SNIPPET_LENGTH) return null;

  if (/^upi:\/\/pay\?/i.test(trimmed)) {
    return parseUpiUri(trimmed, cache);
  }

  if (/\b(?:otp|one[\s-]time\s+password|verification\s+code)\b/i.test(trimmed)) {
    return null;
  }

  const hasSignal =
    /\b(?:paid|sent|debited|deducted|withdrawn|charged|received|credited|deposited|payment|cashback|refund|trf|transferred|gpay|google\s+pay|phonepe|phone\s+pe|paytm|upi|bhim|amazon\s+pay)\b/i.test(
      trimmed,
    );
  if (!hasSignal) return null;

  const amountMatch = /(?:₹|\b(?:rs\.?|inr\.?))\s*([0-9][0-9,]*(?:\.\d{1,2})?)\b/i.exec(trimmed);
  if (!amountMatch) return null;

  const amountPaise = parseDecimalToPaise(amountMatch[1]);
  if (!(amountPaise > 0)) return null;

  const type = detectDirection(trimmed);
  const { provider, explicit } = detectProvider(trimmed);
  const upiId = extractUpiId(trimmed);
  const extracted = extractMerchant(trimmed, type);
  const merchantIsJustVpa =
    !extracted || (upiId !== null && extracted.toLowerCase() === upiId) || extracted.includes('@');

  const history = recallFromHistory(cache, type, merchantIsJustVpa ? '' : extracted, upiId);

  let merchant = merchantIsJustVpa ? '' : extracted;
  let needsName = false;

  if (!merchant && history.recalledName) {
    merchant = history.recalledName;
  } else if (!merchant && upiId) {
    const humanized = humanizeUpiHandle(upiId);
    if (humanized) {
      merchant = humanized;
    } else {
      needsName = true;
    }
  }

  const fallbackLabel =
    !merchant && !upiId && type === 'income'
      ? /\bcashback\b/i.test(trimmed)
        ? 'Cashback'
        : /\brefund\b/i.test(trimmed)
          ? 'Refund'
          : ''
      : '';

  const note = merchant
    ? formatUpiNote(merchant, upiId, provider)
    : formatUpiNote(fallbackLabel, upiId, provider);

  const haystack = `${merchant} ${trimmed}`.toLowerCase();
  const keywordCat = history.categoryId
    ? { categoryId: history.categoryId, categoryName: history.categoryName }
    : suggestCategoryByKeyword(cache, type, haystack);
  const acc = suggestAccount(cache, haystack);

  return {
    raw: trimmed,
    type,
    amountPaise,
    merchant,
    note,
    provider,
    upiId,
    needsName,
    categoryId: keywordCat.categoryId,
    categoryName: keywordCat.categoryName,
    accountId: acc.accountId,
    accountName: acc.accountName,
    confidence: merchant && explicit ? 'high' : 'medium',
    matchedHistory: history.matchedHistory,
  };
}

/** Extracts shared payment snippet text from incoming Android Share-Sheet or deep-link URLs. */
export function extractSharedSnippetFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('upi://pay')) {
    return trimmed.slice(0, 1000);
  }
  if (!lower.startsWith('vaulta://') && !lower.startsWith('exp://') && !lower.startsWith('/')) {
    return null;
  }
  const queryIndex = trimmed.indexOf('?');
  if (queryIndex < 0) return null;
  const pathPart = lower.slice(0, queryIndex);
  if (!pathPart.includes('upi-quick-fill') && !pathPart.includes('quick-add')) {
    return null;
  }
  const params = new URLSearchParams(trimmed.slice(queryIndex + 1));
  const snippet = (params.get('text') ?? params.get('snippet') ?? '').trim();
  return snippet ? snippet.slice(0, MAX_SNIPPET_LENGTH) : null;
}
