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
    save<K extends Exclude<Kind, 'profile'>>(kind: K, data: Data<K> | null, id = `tx_${seq++}`) {
      cache.save(kind, id, data, `rev_${seq++}`);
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
      text: 'A/c XX1234 debited by Rs.450.00 on 28Dec26 Info: UPI/Swiggy',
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
});
