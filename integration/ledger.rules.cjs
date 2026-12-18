const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
const {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  writeBatch,
} = require('firebase/firestore');
const { seed, commit, page, readMonth, wipeCloud } = require('../src/services/remote');
const { kinds } = require('../src/services/model');
let env, alice, bob, guest;
const uid = 'alice';
const period = '2026-12';
const change = {
  kind: 'transactions',
  id: 'tx',
  previous: null,
  revision: 'one',
  date: '2026-12-18',
  data: {
    type: 'expense',
    accountId: 'account_0',
    amountPaise: 18000,
    categoryId: 'category_1',
    toAccountId: null,
    monthKey: period,
    note: '',
    occurredAt: '2026-12-18T10:00:00.000Z',
    deletedAt: null,
    recurringId: null,
  },
};
beforeAll(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Emulator required');
  env = await initializeTestEnvironment({ projectId: 'demo-vaulta' });
  alice = env.authenticatedContext(uid, { auth_time: Math.floor(Date.now() / 1000) }).firestore();
  bob = env.authenticatedContext('bob').firestore();
  guest = env.unauthenticatedContext().firestore();
});
beforeEach(async () => {
  await env.clearFirestore();
  await seed(alice, uid);
});
afterAll(async () => env?.cleanup());
test('cross-user and anonymous access, arbitrary paths and unbounded scans are denied', async () => {
  for (const db of [bob, guest]) {
    const path = doc(db, 'users/alice/accounts/account_0');
    await assertFails(getDoc(path));
    await assertFails(setDoc(path, (await getDoc(doc(alice, path.path))).data()));
    await assertFails(deleteDoc(path));
    await assertFails(page(db, uid, 'transactions', period));
  }
  await assertFails(setDoc(doc(alice, 'users/alice/other/test'), {}));
  await assertFails(getDocs(collection(alice, 'users/alice/accounts')));
  await assertFails(
    setDoc(doc(alice, 'users/alice/transactions/test'), {
      ...change.data,
      amountPaise: -1,
      revision: 'x',
      updatedAt: 1,
    }),
  );
});
test('deletion covers every ledger collection and only the recently authenticated owner can start it', async () => {
  const collections = kinds.filter((kind) => kind !== 'profile');
  const stale = env.authenticatedContext(uid, { auth_time: Math.floor(Date.now() / 1000) - 600 }).firestore();
  for (const db of [stale, guest, bob]) {
    await assertFails(setDoc(doc(db, 'users/alice'), { deleting: true }));
  }
  // Even legacy rows that no longer parse must be removed.
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const batch = writeBatch(db);
    for (const kind of collections) batch.set(doc(db, 'users', uid, kind, 'legacy'), { legacy: true });
    await batch.commit();
  });
  for (const kind of collections) {
    await assertFails(getDoc(doc(bob, 'users', uid, kind, 'legacy')));
    await assertFails(page(bob, uid, kind, period));
  }
  await wipeCloud(alice, uid);
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const kind of kinds) {
      expect((await getDocs(collection(db, 'users', uid, kind))).empty).toBe(true);
    }
    expect((await getDoc(doc(db, 'users', uid))).exists()).toBe(false);
  });
});
test('seed, repeat commit, edit, transfer, soft delete and stale version', async () => {
  await commit(alice, uid, change);
  await commit(alice, uid, change);
  await seed(alice, uid);
  const rows = await readMonth(alice, uid, period);
  expect(rows.filter((r) => r.kind === 'accounts')).toHaveLength(7);
  expect(rows.filter((r) => r.kind === 'categories')).toHaveLength(17);
  const balance = async (n) =>
    (await getDoc(doc(alice, 'users/alice/accounts/account_' + n))).data().balance;
  expect(await balance(0)).toBe(-18000);
  const edit = {
    ...change,
    previous: 'one',
    revision: 'two',
    data: {
      ...change.data,
      type: 'transfer',
      toAccountId: 'account_1',
      categoryId: null,
      amountPaise: 500,
    },
  };
  await commit(alice, uid, edit);
  expect(await balance(0)).toBe(-500);
  expect(await balance(1)).toBe(500);
  await expect(commit(alice, uid, change)).rejects.toThrow('Revision conflict');
  await commit(alice, uid, {
    ...edit,
    previous: 'two',
    revision: 'three',
    data: { ...edit.data, deletedAt: 1 },
  });
  expect(await balance(0)).toBe(0);
  expect(await balance(1)).toBe(0);
});
test('stable pagination across ties and multi-batch wipe isolates owner', async () => {
  await seed(bob, 'bob');
  const batch = writeBatch(alice);
  for (let i = 0; i < 103; i++)
    batch.set(doc(alice, 'users/alice/transactions/t' + i), {
      ...change.data,
      revision: 'v',
      updatedAt: 1,
    });
  await batch.commit();
  const first = await page(alice, uid, 'transactions', period);
  const second = await page(alice, uid, 'transactions', period, first.at(-1));
  expect(new Set([...first, ...second].map((d) => d.id)).size).toBe(100);
  await setDoc(doc(alice, 'users/alice'), { deleting: true });
  await assertFails(
    setDoc(doc(alice, 'users/alice/transactions/new'), {
      ...change.data,
      revision: 'v',
      updatedAt: 1,
    }),
  );
  await wipeCloud(alice, uid);
  expect(await page(alice, uid, 'transactions', period)).toHaveLength(0);
  expect((await getDoc(doc(alice, 'users/alice/profile/settings'))).exists()).toBe(false);
  expect((await getDoc(doc(bob, 'users/bob/profile/settings'))).exists()).toBe(true);
});

test('wrong password preserves records, confirmed wipe removes auth and ledger', async () => {
  const { initializeApp, deleteApp } = require('firebase/app');
  const {
    getAuth,
    connectAuthEmulator,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
  } = require('firebase/auth');
  const { getFirestore, connectFirestoreEmulator, terminate } = require('firebase/firestore');
  const { deleteAccountAndData } = require('../src/services/deletion');
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) throw Error('Auth emulator required');
  const app = initializeApp({ projectId: 'demo-vaulta', apiKey: 'demo-vaulta' }, 'wipe-test');
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://' + process.env.FIREBASE_AUTH_EMULATOR_HOST, {
    disableWarnings: true,
  });
  const db = getFirestore(app);
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  connectFirestoreEmulator(db, host, Number(port));
  try {
    const email = 'wipe@example.test',
      password = 'local-emulator-only';
    const { user } = await createUserWithEmailAndPassword(auth, email, password);
    const clear = jest.fn();
    await seed(db, user.uid);
    await expect(
      deleteAccountAndData(auth, db, user.uid, 'wrong-password', clear),
    ).rejects.toThrow();
    expect(clear).not.toHaveBeenCalled();
    expect(await page(db, user.uid, 'accounts', period)).toHaveLength(7);
    await deleteAccountAndData(auth, db, user.uid, password, clear);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(auth.currentUser).toBeNull();
    await expect(signInWithEmailAndPassword(auth, email, password)).rejects.toThrow();
    await env.withSecurityRulesDisabled(async (context) => {
      expect(await page(context.firestore(), user.uid, 'accounts', period)).toHaveLength(0);
    });
  } finally {
    await terminate(db);
    await deleteApp(app);
  }
});

test('paying and replaying one bill updates the ledger and bill atomically', async () => {
  const { collect } = require('../src/services/remote');
  const data = {
    title: 'Rent',
    type: 'expense',
    accountId: 'account_0',
    categoryId: 'category_1',
    amountPaise: 18000,
    dayOfMonth: 18,
    lastPaidMonth: null,
    isActive: true,
  };
  await commit(alice, uid, { ...change, kind: 'recurring', id: 'rent', revision: 'setup', data });
  const payment = {
    ...change,
    id: 'bill_rent_' + period,
    data: { ...change.data, recurringId: 'rent' },
  };
  await commit(alice, uid, payment);
  await commit(alice, uid, payment);
  expect((await collect(alice, uid, 'recurring'))[0].data.lastPaidMonth).toBe(period);
  expect(await collect(alice, uid, 'transactions')).toHaveLength(1);
  expect((await getDoc(doc(alice, 'users/alice/accounts/account_0'))).data().balance).toBe(-18000);
});
