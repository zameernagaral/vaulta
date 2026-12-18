import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Cache } from '../src/services/cache';
import { localDate, models, seeds } from '../src/services/model';
import { extractSharedSnippetFromUrl, parseUpiSnippet } from '../src/services/upi';

function database() {
  const sql = new DatabaseSync(':memory:');
  type Params = Array<string | number>;
  return {
    execSync: (s: string) => sql.exec(s),
    runSync: (s: string, ...args: Params) => sql.prepare(s).run(...args),
    getAllSync: (s: string, ...args: Params) => sql.prepare(s).all(...args),
    getFirstSync: (s: string, ...args: Params) => sql.prepare(s).get(...args),
    withTransactionSync(fn: () => void) {
      sql.exec('BEGIN');
      try {
        fn();
        sql.exec('COMMIT');
      } catch (e) {
        sql.exec('ROLLBACK');
        throw e;
      }
    },
    closeSync: () => sql.close(),
  } as unknown as SQLiteDatabase;
}

let db: SQLiteDatabase;
let cache: Cache;
const period = localDate().slice(0, 7);
const rows = seeds(1).map((r) => ({ ...r, date: '', previous: null, revision: 'seed' }));

beforeEach(() => {
  db = database();
  cache = new Cache(db, 'alice', period);
  cache.refresh(rows);
});

afterEach(() => db.closeSync());

test('parses GPay, PhonePe, Paytm, Amazon Pay, and generic UPI expense snippets', () => {
  const gpay = parseUpiSnippet('Paid ₹180 to Chai Point via Google Pay', cache);
  expect(gpay).toMatchObject({
    type: 'expense',
    amountPaise: 18000,
    merchant: 'Chai Point',
    note: 'Chai Point · GPay',
    provider: 'GPay',
    categoryName: 'Snacks & Tea',
    confidence: 'high',
    matchedHistory: false,
  });

  const phonepe = parseUpiSnippet('Paid to Swiggy ₹349.50 on PhonePe. UPI Ref: 9123456', cache);
  expect(phonepe).toMatchObject({
    type: 'expense',
    amountPaise: 34950,
    merchant: 'Swiggy',
    note: 'Swiggy · PhonePe',
    provider: 'PhonePe',
    categoryName: 'Food & Dining',
    confidence: 'high',
  });

  const paytm = parseUpiSnippet('Paid Rs. 620 at Blinkit using Paytm UPI Lite', cache);
  expect(paytm).toMatchObject({
    type: 'expense',
    amountPaise: 62000,
    merchant: 'Blinkit',
    note: 'Blinkit · Paytm',
    provider: 'Paytm',
    categoryName: 'Groceries',
    accountName: 'UPI Lite',
  });

  const amazon = parseUpiSnippet('Payment of INR 799 to Airtel Fiber via Amazon Pay successful', cache);
  expect(amazon).toMatchObject({
    type: 'expense',
    amountPaise: 79900,
    merchant: 'Airtel Fiber',
    provider: 'Amazon Pay',
    categoryName: 'Bills & Recharge',
    accountName: 'Amazon Pay',
  });

  const generic = parseUpiSnippet('Debited Rs 215.25 to Uber India via UPI Ref No 8812', cache);
  expect(generic).toMatchObject({
    type: 'expense',
    amountPaise: 21525,
    merchant: 'Uber India',
    provider: 'UPI',
    categoryName: 'Transport & Fuel',
    accountName: 'UPI Lite',
  });
});

test('parses upi://pay URIs and Indian comma-grouped amounts accurately', () => {
  const uri = parseUpiSnippet(
    'upi://pay?pa=bluetokai@okaxis&pn=Blue%20Tokai%20Coffee&am=240.75&tn=Iced%20Latte',
    cache,
  );
  expect(uri).toMatchObject({
    type: 'expense',
    amountPaise: 24075,
    merchant: 'Blue Tokai Coffee',
    note: 'Blue Tokai Coffee · Iced Latte · UPI',
    provider: 'UPI',
    categoryName: 'Snacks & Tea',
    confidence: 'high',
  });

  const lakh = parseUpiSnippet('Paid ₹1,25,000.50 to Apple Store via GPay', cache);
  expect(lakh).toMatchObject({
    amountPaise: 12500050,
    merchant: 'Apple Store',
    categoryName: 'Shopping',
  });
});

test('parses income and cashback UPI snippets', () => {
  const received = parseUpiSnippet('Received ₹500 from Priya via Google Pay', cache);
  expect(received).toMatchObject({
    type: 'income',
    amountPaise: 50000,
    merchant: 'Priya',
    note: 'Priya · GPay',
    provider: 'GPay',
    categoryId: null,
  });

  const cashback = parseUpiSnippet('Cashback of ₹50 received on Paytm', cache);
  expect(cashback).toMatchObject({
    type: 'income',
    amountPaise: 5000,
    note: 'Cashback · Paytm',
    provider: 'Paytm',
    categoryName: 'Refund & Cashback',
  });
});

test('prefers learned category from transaction history over keyword defaults', () => {
  const gifts = cache.list('categories').find((c) => c.data.name === 'Gifts & Family')!;
  const snacks = cache.list('categories').find((c) => c.data.name === 'Snacks & Tea')!;
  expect(snacks).toBeTruthy();

  cache.save(
    'transactions',
    'tx_hist_1',
    models.transactions.parse({
      type: 'expense',
      amountPaise: 45000,
      accountId: 'account_2',
      toAccountId: null,
      categoryId: gifts.id,
      note: 'Chai Point · GPay',
      occurredAt: new Date().toISOString(),
      monthKey: period,
      recurringId: null,
      deletedAt: null,
    }),
    'rev1',
  );

  const parsed = parseUpiSnippet('Paid ₹220 to Chai Point via Google Pay', cache);
  expect(parsed).toMatchObject({
    categoryId: gifts.id,
    categoryName: 'Gifts & Family',
    matchedHistory: true,
  });
});

test('falls back to bank or first active account when UPI accounts are archived', () => {
  const upiLite = cache.list('accounts').find((a) => a.data.name === 'UPI Lite')!;
  cache.save('accounts', upiLite.id, { ...upiLite.data, isArchived: true }, 'rev1');

  const parsed = parseUpiSnippet('Paid ₹120 to Metro Card via GPay', cache);
  expect(parsed?.accountName).toBe('Savings');
});

test('rejects non-UPI clipboard text, OTPs, phone numbers, and zero amounts', () => {
  expect(parseUpiSnippet('', cache)).toBeNull();
  expect(parseUpiSnippet('Your OTP for Rs 500 payment is 482910', cache)).toBeNull();
  expect(parseUpiSnippet('Call +91 9876543210 tomorrow', cache)).toBeNull();
  expect(parseUpiSnippet('https://example.com/invoice/1234', cache)).toBeNull();
  expect(parseUpiSnippet('Paid ₹0 to Merchant via GPay', cache)).toBeNull();
  expect(parseUpiSnippet('x'.repeat(1501), cache)).toBeNull();
});

test('extractSharedSnippetFromUrl extracts shared text and upi URIs safely', () => {
  expect(
    extractSharedSnippetFromUrl(
      'vaulta://upi-quick-fill?text=' + encodeURIComponent('Paid ₹180 to Chai Point via GPay'),
    ),
  ).toBe('Paid ₹180 to Chai Point via GPay');

  expect(
    extractSharedSnippetFromUrl(
      'vaulta://quick-add?snippet=' + encodeURIComponent('Sent Rs 250 to Swiggy on PhonePe'),
    ),
  ).toBe('Sent Rs 250 to Swiggy on PhonePe');

  expect(extractSharedSnippetFromUrl('upi://pay?pa=shop@upi&pn=Shop&am=100')).toBe(
    'upi://pay?pa=shop@upi&pn=Shop&am=100',
  );
  expect(extractSharedSnippetFromUrl('vaulta://settings')).toBeNull();
  expect(extractSharedSnippetFromUrl('')).toBeNull();
  expect(extractSharedSnippetFromUrl(null)).toBeNull();
});

test('treats bank debited-and-credited-to-VPA messages as expense and matches named bank account', () => {
  const parsed = parseUpiSnippet(
    'Rs. 500.00 debited from Indian Bank A/c XX1234 and credited to rahul.sharma@okaxis UPI Ref 435123456',
    cache,
  );
  expect(parsed).toMatchObject({
    type: 'expense',
    amountPaise: 50000,
    accountName: 'Indian Bank EF',
    merchant: 'Rahul Sharma',
    upiId: 'rahul.sharma@okaxis',
    needsName: false,
    note: 'Rahul Sharma (rahul.sharma@okaxis) · UPI',
  });

  const credit = parseUpiSnippet(
    'INR 1,200.00 credited to your A/c XX1234 from priya@okicici',
    cache,
  );
  expect(credit).toMatchObject({
    type: 'income',
    amountPaise: 120000,
    merchant: 'Priya',
    upiId: 'priya@okicici',
    needsName: false,
  });
});

test('flags opaque UPI-ID-only snippets for inline naming and recalls saved name + category from history', () => {
  const first = parseUpiSnippet(
    'A/C X1234 debited by Rs 85 trf to 9876543210@ybl Refno 998877',
    cache,
  );
  expect(first).toMatchObject({
    type: 'expense',
    amountPaise: 8500,
    upiId: '9876543210@ybl',
    merchant: '',
    needsName: true,
    note: '9876543210@ybl · UPI',
  });

  const snacks = cache.list('categories').find((c) => c.data.name === 'Snacks & Tea')!;
  cache.save(
    'transactions',
    'tx_vpa_hist',
    models.transactions.parse({
      type: 'expense',
      amountPaise: 8500,
      accountId: 'account_2',
      toAccountId: null,
      categoryId: snacks.id,
      note: 'Chai Wala (9876543210@ybl) · UPI',
      occurredAt: new Date().toISOString(),
      monthKey: period,
      recurringId: null,
      deletedAt: null,
    }),
    'rev1',
  );

  const second = parseUpiSnippet(
    'A/C X1234 debited by Rs 40 trf to 9876543210@ybl',
    cache,
  );
  expect(second).toMatchObject({
    type: 'expense',
    amountPaise: 4000,
    upiId: '9876543210@ybl',
    merchant: 'Chai Wala',
    categoryId: snacks.id,
    categoryName: 'Snacks & Tea',
    matchedHistory: true,
    needsName: false,
    note: 'Chai Wala (9876543210@ybl) · UPI',
  });
});

test('bank signals like HDFC Bank select Savings bank account instead of UPI Lite and match custom HDFC Bank account', () => {
  const withDefaultAccounts = parseUpiSnippet(
    'Sent Rs. 450.00 from HDFC Bank A/C *1234 to swiggy@icici via UPI',
    cache,
  );
  expect(withDefaultAccounts).toMatchObject({
    type: 'expense',
    amountPaise: 45000,
    accountName: 'Savings',
    merchant: 'Swiggy',
  });

  cache.save(
    'accounts',
    'account_hdfc',
    models.accounts.parse({
      name: 'HDFC Bank',
      type: 'bank',
      openingBalance: 0,
      balance: 0,
      accentTheme: 'brushed-gold',
      sortOrder: 7,
      isArchived: false,
      isProtected: false,
    }),
    'rev1',
  );

  const withCustomHdfc = parseUpiSnippet(
    'Sent Rs. 450.00 from HDFC Bank A/C *1234 to swiggy@icici via UPI',
    cache,
  );
  expect(withCustomHdfc).toMatchObject({
    accountId: 'account_hdfc',
    accountName: 'HDFC Bank',
  });
});
