import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import {
  approveQueuedItem,
  buildSampleNotification,
  clearAutoCaptureState,
  dismissQueuedItem,
  getAutoCaptureState,
  parsePaymentNotification,
  processIncomingNotifications,
  setAutoCaptureMode,
  undoAutoCaptured,
  type RawNotificationEvent,
} from '../src/services/autoCapture';
import { Cache } from '../src/services/cache';
import type { Ledger } from '../src/services/ledger';
import { localDate, seeds, type Data, type Kind } from '../src/services/model';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const withAndroidAutoCapture = require('../plugins/withAndroidAutoCapture');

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

function makeFakeLedger(cache: Cache): Ledger {
  let seq = 1;
  return {
    cache,
    stopped: false,
    deleting: false,
    save<K extends Exclude<Kind, 'profile'>>(
      kind: K, data: Data<K> | null, id = `tx_${seq++}`, options?: { allowOtherMonth?: boolean },
    ) {
      cache.save(kind, id, data, `rev_${seq++}`, options);
      return id;
    },
  } as unknown as Ledger;
}

let db: SQLiteDatabase;
let cache: Cache;
let ledger: Ledger;
const period = localDate().slice(0, 7);
const rows = seeds(1).map((r) => ({ ...r, date: '', previous: null, revision: 'seed' }));

beforeEach(() => {
  db = database();
  cache = new Cache(db, 'alice', period);
  cache.refresh(rows);
  ledger = makeFakeLedger(cache);
  clearAutoCaptureState('alice');
});

afterEach(() => {
  clearAutoCaptureState('alice');
  db.closeSync();
});

test('parses GPay, Bank SMS debit, Salary credit, and HDFC card spend notifications', () => {
  const now = Date.now();

  const gpay = parsePaymentNotification(
    {
      id: 'ev1',
      packageName: 'com.google.android.apps.nbu.paisa.user',
      title: 'Google Pay',
      text: 'You paid ₹180 to Chai Point',
      postedAt: now,
    },
    cache,
  );
  expect(gpay).toMatchObject({
    type: 'expense',
    amountPaise: 18000,
    merchant: 'Chai Point',
    provider: 'GPay',
    sourceApp: 'GPay',
    categoryName: 'Snacks & Tea',
    confidence: 'high',
    needsName: false,
  });

  const salary = parsePaymentNotification(
    {
      id: 'ev2',
      packageName: 'com.google.android.apps.messaging',
      title: 'VM-HDFCBK',
      text: 'Rs 45,000.00 credited to your A/c XX5678 on 28Dec26 - Salary',
      postedAt: now,
    },
    cache,
  );
  expect(salary).toMatchObject({
    type: 'income',
    amountPaise: 4500000,
    merchant: 'Salary',
    sourceApp: 'SMS',
    confidence: 'high',
  });

  const card = parsePaymentNotification(
    {
      id: 'ev3',
      packageName: 'com.snapwork.hdfc',
      title: 'HDFC Bank',
      text: 'Spent Rs.1,299 on HDFC Card XX9012 at AMAZON',
      postedAt: now,
    },
    cache,
  );
  expect(card).toMatchObject({
    type: 'expense',
    amountPaise: 129900,
    merchant: 'AMAZON',
    sourceApp: 'HDFC',
    confidence: 'high',
  });
});

const hdfcExamples = [
  ['Sent Rs.3352.26\nFrom HDFC Bank A/C *4816\nTo Amazon Pay on Delivery\nOn 30/12/26\nRef 100000000001', 'expense', 335226, 'Amazon Pay on Delivery'],
  ['Credit Alert!\nRs.500.00 credited to HDFC Bank A/c XX4816 on 29-12-26 from VPA *45-7@bank (UPI 100000000002)', 'income', 50000, 'UPI credit'],
  ['Sent Rs.185.99\nFrom HDFC Bank A/C *4816\nTo Smart Jamkhandi TXOH\nOn 27/12/26\nRef 100000000003', 'expense', 18599, 'Smart Jamkhandi TXOH'],
  ['UPI Mandate:\nSent Rs.600.00\nfrom HDFC Bank A/c 4816\nTo ICCL - Mutual Funds - \n11/12/26\nRef 100000000004', 'transfer', 60000, 'ICCL - Mutual Funds'],
  ['UPI Mandate:\nSent Rs.550.00\nfrom HDFC Bank A/c 4816\nTo Google\n29/12/26\nRef 100000000005', 'expense', 55000, 'Google'],
] as const;

function hdfcAlert(index: number, id = `hdfc-${index}`): RawNotificationEvent {
  const [body] = hdfcExamples[index];
  return {
    id,
    packageName: 'com.google.android.apps.messaging',
    title: 'VM-HDFCBK',
    text: body.includes('credited') ? body : body + '\nNot You?\nCall 18002586161/SMS BLOCK UPI to 7308080808',
    postedAt: Date.parse('2026-12-30T15:00:00+05:30'),
  };
}

test.each(hdfcExamples)('auto-saves HDFC alert %s', (body, type, amountPaise, merchant) => {
  cache.period = '2026-12';
  cache.refresh(rows);
  const result = processIncomingNotifications(ledger, [hdfcAlert(hdfcExamples.findIndex(([text]) => text === body))]);
  const record = result.autoSaved[0];
  expect(record?.parsed).toMatchObject({ type, amountPaise, merchant, accountName: 'Savings' });
  const tx = cache.findTransaction(record.txId)?.data;
  expect(tx).toMatchObject({ amountPaise, type, accountId: 'account_1', monthKey: '2026-12' });
  const [, day] = body.match(/(\d{2})[-/]12[-/]26/) ?? [];
  expect(tx?.occurredAt).toMatch(new RegExp(`^2026-12-${day}T`));
  if (type === 'transfer') expect(tx).toMatchObject({ toAccountId: 'account_6', categoryId: null });
  if (merchant === 'Google') expect(record.parsed.categoryName).toBe('Subscriptions');
  if (merchant === 'Amazon Pay on Delivery') expect(record.parsed.categoryName).toBe('Shopping');
});

test('uses the account suffix and keeps distinct same-amount bank transfers', () => {
  const savings = cache.list('accounts').find((a) => a.data.name === 'Savings')!;
  for (const suffix of ['1234', '4816']) {
    cache.save('accounts', `hdfc_${suffix}`, { ...savings.data, name: `HDFC •${suffix}` }, `rev_${suffix}`);
  }
  const first = hdfcAlert(2);
  const second = { ...first, id: 'second', text: first.text.replace('100000000003', '100000000006') };
  const replay = { ...first, id: 'replay', postedAt: first.postedAt + 15 * 60_000 };
  const result = processIncomingNotifications(ledger, [first, second, replay]);
  expect(result.autoSaved.map((record) => record.parsed.accountId)).toEqual(['hdfc_4816', 'hdfc_4816']);
  expect(result.skippedDuplicates).toBe(1);
  clearAutoCaptureState('alice');
  expect(processIncomingNotifications(ledger, [replay]).skippedDuplicates).toBe(1);
});

test('a matching bank SMS corrects a wallet-first auto-add without a second expense or confirmation', () => {
  cache.period = '2026-12';
  cache.refresh(rows);
  const bank = hdfcAlert(0);
  const wallet: RawNotificationEvent = {
    id: 'amazon-first',
    packageName: 'in.amazon.mShop.android.shopping',
    title: 'Amazon Pay',
    text: 'You paid Rs.3352.26 to Amazon Pay on Delivery',
    postedAt: bank.postedAt - 20_000,
  };
  const notify = jest.fn();
  const { autoSaved: [first] } = processIncomingNotifications(ledger, [wallet], notify);
  expect(first.parsed.accountName).toBe('Amazon Pay');
  processIncomingNotifications(ledger, [bank], notify);
  expect(cache.list('transactions')).toHaveLength(1);
  expect(cache.findTransaction(first.txId)?.data.accountId).toBe('account_1');
  expect(notify).toHaveBeenCalledTimes(1);
});

test('links a matching Google bill to the SMS month and undo reopens it', () => {
  cache.period = '2027-01';
  cache.refresh(rows);
  const category = cache.list('categories').find((c) => c.data.name === 'Subscriptions')!;
  cache.save('recurring', 'google_one', {
    title: 'Google One', type: 'expense', accountId: 'account_1', categoryId: category.id,
    amountPaise: 55000, dayOfMonth: 29, isActive: true, lastPaidMonth: null,
  }, 'bill_rev');
  const alert = hdfcAlert(4);
  const { autoSaved: [record] } = processIncomingNotifications(ledger, [alert]);
  expect(record.txId).toBe('bill_google_one_2026-12');
  expect(cache.findTransaction(record.txId)?.data).toMatchObject({
    recurringId: 'google_one', monthKey: '2026-12', accountId: 'account_1',
  });
  expect(cache.list('recurring')[0].data.lastPaidMonth).toBe('2026-12');
  expect(processIncomingNotifications(ledger, [{ ...alert, id: 'again' }]).skippedDuplicates).toBe(1);
  expect(undoAutoCaptured(ledger, record.txId)).toBe(true);
  expect(cache.list('recurring')[0].data.lastPaidMonth).toBeNull();
});

test('queues a bank payment when the matching account is ambiguous', () => {
  const savings = cache.list('accounts').find((a) => a.data.name === 'Savings')!;
  cache.save('accounts', 'other_bank', { ...savings.data, name: 'SBI' }, 'other_rev');
  setAutoCaptureMode('alice', 'auto');
  const result = processIncomingNotifications(ledger, [hdfcAlert(0)]);
  expect(result.autoSaved).toHaveLength(0);
  expect(result.queued[0].parsed.accountId).toBeNull();
  expect(approveQueuedItem(ledger, result.queued[0].id)).toBeNull();
});

test.each([
  ['com.hdfcbank.payzapp', 'PayZapp', '₹299.50 deducted from your PayZapp Wallet for Swiggy.', 'expense', 'Payzapp Wallet', 29950],
  ['com.hdfcbank.payzapp', 'Payment successful', 'INR 145 deducted towards BookMyShow.', 'expense', 'Payzapp Wallet', 14500],
  ['com.google.android.apps.messaging', 'AD-PAYZAP', 'Rs.99 deducted from your PayZapp Wallet.', 'expense', 'Payzapp Wallet', 9900],
  ['com.google.android.apps.nbu.paisa.user', 'Google Pay', 'You paid ₹120 to Amazon Pay using UPI Lite', 'expense', 'UPI Lite', 12000],
  ['com.google.android.apps.nbu.paisa.user', 'Google Pay', 'You paid ₹310 to Swiggy', 'expense', 'Savings', 31000],
  ['com.google.android.apps.messaging', 'AD-SBIUPI', 'A/c XX1234 debited by Rs.150.00 on 28Dec26 Info: UPI/Swiggy', 'expense', 'SBI 1234', 15000],
  ['com.google.android.apps.messaging', 'AD-ICICIB', 'ICICI Bank A/c XX5678 credited with INR 1,250.00 on 28-12-26 from Rahul', 'income', 'ICICI 5678', 125000],
  ['com.google.android.apps.messaging', 'AD-AXISBK', 'INR 249 deducted from your A/c ending 9876 towards Netflix on 28/12/26', 'expense', 'Axis 9876', 24900],
  ['com.google.android.apps.nbu.paisa.user', 'Google Pay', '₹500 added to UPI Lite from SBI A/c XX1234', 'transfer', 'SBI 1234', 50000],
  ['com.hdfcbank.payzapp', 'PayZapp', 'Rs.300 added to your PayZapp Wallet from ICICI A/c XX5678', 'transfer', 'ICICI 5678', 30000],
  ['com.hdfcbank.payzapp', 'PayZapp', 'You paid ₹180 to Swiggy using SBI A/c XX1234', 'expense', 'SBI 1234', 18000],
] as const)('saves %s alert %s (%s)', (packageName, title, text, type, accountName, amountPaise) => {
  const savings = cache.list('accounts').find((a) => a.data.name === 'Savings')!;
  if (accountName !== 'Savings' && accountName !== 'UPI Lite' && accountName !== 'Payzapp Wallet') {
    for (const name of ['SBI 1234', 'ICICI 5678', 'Axis 9876']) {
      cache.save('accounts', name.replace(' ', '_'), { ...savings.data, name }, 'bank_rev');
    }
  }
  const result = processIncomingNotifications(ledger, [{ id: 'payment', packageName, title, text, postedAt: Date.now() }]);
  const record = result.autoSaved[0];
  expect(record?.parsed).toMatchObject({ type, accountName, amountPaise });
  if (type === 'transfer') {
    expect(cache.findTransaction(record.txId)?.data).toMatchObject({
      toAccountId: packageName === 'com.hdfcbank.payzapp' ? 'account_4' : 'account_2',
      categoryId: null,
    });
  }
});

test('bank and wallet notifications for the same UPI Lite load save one transfer', () => {
  const postedAt = Date.now();
  const result = processIncomingNotifications(ledger, [
    {
      id: 'app',
      packageName: 'com.google.android.apps.nbu.paisa.user',
      title: 'Google Pay',
      text: '₹500 added to UPI Lite from SBI A/c XX1234. UPI ref 100000000010',
      postedAt,
    },
    {
      id: 'sms',
      packageName: 'com.google.android.apps.messaging',
      title: 'AD-SBIUPI',
      text: 'A/c XX1234 debited by Rs.500.00 to UPI Lite. Ref 100000000010',
      postedAt: postedAt + 10_000,
    },
  ]);
  expect(result.skippedDuplicates).toBe(1);
  expect(cache.list('transactions').map((tx) => tx.data)).toMatchObject([
    { type: 'transfer', accountId: 'account_1', toAccountId: 'account_2', amountPaise: 50000 },
  ]);
});

test('PayZapp keeps repeat charges and queues a card deduction without a matching ledger account', () => {
  const base = {
    packageName: 'com.hdfcbank.payzapp',
    title: 'PayZapp',
    text: 'Rs.99 deducted from PayZapp Wallet for Swiggy.',
    postedAt: Date.now(),
  };
  const result = processIncomingNotifications(ledger, [
    { ...base, id: 'one' },
    { ...base, id: 'two', postedAt: base.postedAt + 1_000 },
    { ...base, id: 'card', text: 'Rs.99 deducted from your Pixel Credit Card for Swiggy.' },
  ]);
  expect(result.autoSaved).toHaveLength(2);
  expect(result.queued).toHaveLength(1);
  expect(result.queued[0].parsed.accountId).toBeNull();
});

test('keeps simultaneous payments from two different bank accounts', () => {
  const savings = cache.list('accounts').find((a) => a.data.name === 'Savings')!;
  cache.save('accounts', 'sbi', { ...savings.data, name: 'SBI 1234' }, 'sbi_rev');
  cache.save('accounts', 'icici', { ...savings.data, name: 'ICICI 5678' }, 'icici_rev');
  const postedAt = Date.now();
  const result = processIncomingNotifications(ledger, [
    {
      id: 'bank-app', title: 'SBI', packageName: 'com.sbi.lotusintouch',
      text: 'A/c XX1234 debited by INR 200 towards Swiggy.', postedAt,
    },
    {
      id: 'sms', title: 'AD-ICICIB', packageName: 'com.google.android.apps.messaging',
      text: 'A/c XX5678 debited by INR 200 towards Swiggy.', postedAt,
    },
  ]);
  expect(result.autoSaved.map((record) => record.parsed.accountId)).toEqual(['sbi', 'icici']);
});

test('rejects OTPs, failed transactions, promotional offers, and collect requests', () => {
  const now = Date.now();
  const noise: RawNotificationEvent[] = [
    {
      id: 'n1',
      packageName: 'com.google.android.apps.messaging',
      title: 'VM-HDFCBK',
      text: '482910 is your OTP for Rs 500 transaction on HDFC Card',
      postedAt: now,
    },
    {
      id: 'n2',
      packageName: 'com.phonepe.app',
      title: 'PhonePe',
      text: 'Payment of ₹250 to Swiggy failed due to bank server error',
      postedAt: now,
    },
    {
      id: 'n3',
      packageName: 'net.one97.paytm',
      title: 'Paytm',
      text: 'Win up to ₹500 cashback on your next electricity bill payment!',
      postedAt: now,
    },
    {
      id: 'n4',
      packageName: 'com.google.android.apps.nbu.paisa.user',
      title: 'Google Pay',
      text: 'Rahul requested ₹400 on Google Pay',
      postedAt: now,
    },
    {
      id: 'n5',
      packageName: 'com.google.android.apps.messaging',
      title: 'VM-HDFCBK',
      text: 'UPI Mandate registered. Rs.550 will be debited from HDFC Bank A/C *4816 to Google on 29/12/26.',
      postedAt: now,
    },
  ];

  for (const ev of noise) {
    expect(parsePaymentNotification(ev, cache)).toBeNull();
  }
});

test('Smart Auto-Add saves clear matches, deduplicates GPay + Bank SMS, and queues unknown VPAs', () => {
  const now = Date.now();
  const onAutoSaved = jest.fn();

  const events: RawNotificationEvent[] = [
    {
      id: 'e_gpay',
      packageName: 'com.google.android.apps.nbu.paisa.user',
      title: 'Google Pay',
      text: 'You paid ₹450 to Swiggy',
      postedAt: now,
    },
    // Bank SMS for the exact same ₹450 payment 20 seconds later -> must be deduplicated!
    {
      id: 'e_sms_dup',
      packageName: 'com.google.android.apps.messaging',
      title: 'AD-SBIBNK',
      text: 'A/c XX1234 debited by Rs.450.00 Info: UPI/Swiggy',
      postedAt: now + 20_000,
    },
    // Unknown numeric VPA -> ambiguous, must queue in Needs Review!
    {
      id: 'e_unknown',
      packageName: 'com.phonepe.app',
      title: 'PhonePe',
      text: 'Paid ₹320 to 9876543210@ybl',
      postedAt: now + 30_000,
    },
  ];

  const result = processIncomingNotifications(ledger, events, onAutoSaved);

  expect(result.autoSaved).toHaveLength(1);
  expect(result.skippedDuplicates).toBe(1);
  expect(result.queued).toHaveLength(1);
  expect(onAutoSaved).toHaveBeenCalledTimes(1);

  const activeTxs = cache.list('transactions').filter((t) => t.data.deletedAt === null);
  expect(activeTxs).toHaveLength(1);
  expect(activeTxs[0].data.amountPaise).toBe(45000);

  const state = getAutoCaptureState('alice');
  expect(state.queue).toHaveLength(1);
  expect(state.recent).toHaveLength(1);

  // Approving the queued item saves it to the ledger and removes it from queue.
  const approved = approveQueuedItem(ledger, state.queue[0].id);
  expect(approved).not.toBeNull();
  expect(getAutoCaptureState('alice').queue).toHaveLength(0);
  expect(cache.list('transactions').filter((t) => t.data.deletedAt === null)).toHaveLength(2);

  // Undoing the auto-added transaction soft-deletes it cleanly.
  expect(undoAutoCaptured(ledger, result.autoSaved[0].txId)).toBe(true);
  expect(cache.list('transactions').filter((t) => t.data.deletedAt === null)).toHaveLength(1);
  expect(getAutoCaptureState('alice').recent.find((r) => r.txId === result.autoSaved[0].txId)?.undone).toBe(true);
});

test('Review First mode queues clear matches and Dismiss drops them without saving', () => {
  setAutoCaptureMode('alice', 'review');
  const sample = buildSampleNotification('gpay');
  const result = processIncomingNotifications(ledger, [sample]);

  expect(result.autoSaved).toHaveLength(0);
  expect(result.queued).toHaveLength(1);
  expect(cache.list('transactions')).toHaveLength(0);

  dismissQueuedItem('alice', result.queued[0].id);
  expect(getAutoCaptureState('alice').queue).toHaveLength(0);
  expect(cache.list('transactions')).toHaveLength(0);
});

test('Android config plugin generates Kotlin listener and registers package idempotently', () => {
  const sampleMainApp = `
class MainApplication : Application(), ReactApplication {
  override val reactNativeHost: ReactNativeHost =
      object : DefaultReactNativeHost(this) {
        override fun getPackages(): List<ReactPackage> =
            PackageList(this).packages.apply {
              // Packages that cannot be autolinked yet can be added manually here
            }
      }
}
`;
  const once = withAndroidAutoCapture.injectMainApplicationPackage(sampleMainApp);
  expect(once).toContain('add(VaultaAutoCapturePackage())');
  const twice = withAndroidAutoCapture.injectMainApplicationPackage(once);
  expect(twice).toBe(once);

  const listenerKt = withAndroidAutoCapture.buildListenerServiceKotlin('com.example.vaulta');
  expect(listenerKt).toContain('class VaultaNotificationListenerService : NotificationListenerService()');
  expect(listenerKt).toContain('com.google.android.apps.nbu.paisa.user');
  expect(listenerKt).toContain('com.hdfcbank.payzapp');
  const signals = listenerKt.match(/SIGNAL_REGEX = Regex\(\s*"([^"]+)"/)?.[1].replace(/\\\\/g, '\\');
  expect(new RegExp(signals!, 'i').test('₹299.50 deducted')).toBe(true);
});
