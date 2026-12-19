import { render } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';
import {
  CashbackBevelKeycap,
  CashbackLinkEmblem3D,
  CashbackMagneticBridge3D,
  CashbackSnapCelebration3D,
  CashbackVaultStage3D,
} from '../src/components/CashbackVault3D';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));
jest.mock('../src/services/clipboard', () => ({ readClipboardText: jest.fn(async () => null) }));

const mockNotify = jest.fn(async () => {});
const mockSelection = jest.fn(async () => {});
jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  notificationAsync: () => mockNotify(),
  selectionAsync: () => mockSelection(),
}));

let mockReduced = false;
let mockSeq = 0;
let mockRows: { kind: string; id: string; data: Record<string, unknown> }[] = [];
const mockSave = jest.fn((kind: string, data: Record<string, unknown>, id?: string) => {
  const docId = id ?? 'doc_' + ++mockSeq;
  const idx = mockRows.findIndex((r) => r.kind === kind && r.id === docId);
  if (idx >= 0) mockRows[idx] = { kind, id: docId, data };
  else mockRows.push({ kind, id: docId, data });
  return docId;
});

jest.mock('../src/services/session', () => ({
  useFirebaseSession: () => ({
    access: 'active',
    theme: 'automatic',
    unlock: jest.fn(async () => {}),
    ledger: {
      online: true,
      save: mockSave,
      setTheme: jest.fn(),
      cache: {
        uid: 'alice',
        period: '2026-12',
        pendingIds: () => new Set(),
        ready: true,
        list: (kind: string) => mockRows.filter((r) => r.kind === kind),
      },
      status: '',
      sync: jest.fn(),
    },
  }),
}));

function seedTransactions() {
  mockRows.push(
    {
      kind: 'transactions',
      id: 'exp_shop',
      data: {
        type: 'expense',
        amountPaise: 100000,
        accountId: 'account_3',
        toAccountId: null,
        categoryId: 'category_5',
        note: 'Headphones',
        occurredAt: '2026-12-10T10:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
    {
      kind: 'transactions',
      id: 'exp_food',
      data: {
        type: 'expense',
        amountPaise: 85000,
        accountId: 'account_4',
        toAccountId: null,
        categoryId: 'category_0',
        note: 'Dinner',
        occurredAt: '2026-12-11T10:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
    {
      kind: 'transactions',
      id: 'cb_amazon',
      data: {
        type: 'income',
        amountPaise: 20000,
        accountId: 'account_3',
        toAccountId: null,
        categoryId: 'category_14',
        note: 'Amazon Pay reward',
        occurredAt: '2026-12-12T10:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
    {
      kind: 'transactions',
      id: 'inc_salary',
      data: {
        type: 'income',
        amountPaise: 500000,
        accountId: 'account_1',
        toAccountId: null,
        categoryId: 'category_12',
        note: 'Monthly salary',
        occurredAt: '2026-12-01T10:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockReduced = false;
  jest.spyOn(Reanimated, 'useReducedMotion').mockImplementation(() => mockReduced);
  mockSeq = 0;
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: { kind: string; id: string; data: Record<string, unknown> }) => ({ ...r }));
});

test('/cashback-link hub renders empty state when month has no transactions and summary when populated', async () => {
  await renderRouter('app', { initialUrl: '/cashback-link' });

  expect(await screen.findByText('True net spend')).toBeTruthy();
  expect(screen.getByText('No entries for this month')).toBeTruthy();

  seedTransactions();
  mockReduced = true;
  await renderRouter('app', { initialUrl: '/cashback-link' });

  expect(await screen.findByText('Ready to link')).toBeTruthy();
  expect(screen.getByText('Amazon Pay')).toBeTruthy();
  expect(screen.getAllByLabelText('₹1,850')).toHaveLength(2);
  expect(screen.getByText('Choose expense')).toBeTruthy();
});

test('/cashback-link?cashbackId=... links Amazon Pay cashback with haptics and shows inline error if save throws', async () => {
  seedTransactions();
  await renderRouter('app', { initialUrl: '/cashback-link?cashbackId=cb_amazon' });

  expect(await screen.findByText('Choose expense')).toBeTruthy();
  expect(screen.getByText('Net after link: ₹800')).toBeTruthy();

  mockSave.mockImplementationOnce(() => {
    throw Error('Write blocked');
  });
  const linkButton = screen.getByLabelText('Link cashback to Shopping ₹1,000');
  await fireEvent.press(linkButton);
  expect(await screen.findByText('Write blocked')).toBeTruthy();

  await fireEvent.press(linkButton);
  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'income',
      amountPaise: 20000,
      linkedExpenseId: 'exp_shop',
    }),
    'cb_amazon',
  );
  expect(screen.getByText('Cashback linked · net spend updated')).toBeTruthy();
});

test('/cashback-link?expenseId=... logs & links a new Payzapp cashback and supports unlinking', async () => {
  seedTransactions();
  await renderRouter('app', { initialUrl: '/cashback-link?expenseId=exp_food' });

  expect(await screen.findByText('Log & link cashback')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Cashback amount (₹)'), '50');
  await fireEvent.press(screen.getByText('Payzapp Wallet'));
  await fireEvent.changeText(screen.getByLabelText('Note (optional)'), 'Payzapp dining 50');
  await fireEvent.press(screen.getByLabelText('✓ Log & link cashback'));

  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'income',
      amountPaise: 5000,
      accountId: 'account_4',
      linkedExpenseId: 'exp_food',
      note: 'Payzapp dining 50',
    }),
  );

  // Re-render expense mode to verify linked cashback shows Unlink action
  await renderRouter('app', { initialUrl: '/cashback-link?expenseId=exp_food' });
  const unlinkBtn = await screen.findByLabelText('Unlink ₹50 cashback');
  await fireEvent.press(unlinkBtn);

  expect(mockSelection).toHaveBeenCalled();
  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      linkedExpenseId: null,
    }),
    expect.any(String),
  );
});

test('/quick-add displays expense linker for Amazon Pay income and saves linkedExpenseId', async () => {
  seedTransactions();
  await renderRouter('app', { initialUrl: '/quick-add' });

  await fireEvent.press(await screen.findByText('Income'));
  await fireEvent.changeText(screen.getByLabelText('Amount (₹)'), '100');
  await fireEvent.press(screen.getByText('Account'));
  await fireEvent.press(screen.getByText('Amazon Pay'));
  await fireEvent.press(screen.getByText('Category'));
  await fireEvent.press(screen.getByText('Refund & Cashback'));

  expect(await screen.findByText('Link to expense (Net Spend)')).toBeTruthy();
  await fireEvent.press(screen.getByText('Shopping · ₹1,000'));
  expect(screen.getByText('Reduces Shopping net spend (₹1,000)')).toBeTruthy();

  await fireEvent.press(screen.getByText('✓ Save'));
  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'income',
      amountPaise: 10000,
      accountId: 'account_3',
      linkedExpenseId: 'exp_shop',
    }),
    undefined,
  );
});

test('/analysis reflects true net spend in Expense Overview and Leaks, excludes applied cashback from Income, and keeps Account Analysis physical', async () => {
  seedTransactions();
  // Link cb_amazon (₹200) to exp_shop (₹1,000 Shopping) -> Shopping net = ₹800, Food & Dining = ₹850
  mockRows = mockRows.map((r) =>
    r.id === 'cb_amazon' ? { ...r, data: { ...r.data, linkedExpenseId: 'exp_shop' } } : r,
  );

  await renderRouter('app', { initialUrl: '/analysis' });

  expect(await screen.findByText('Net spend after ₹200 cashback')).toBeTruthy();
  expect(screen.getByText('−₹200 cashback')).toBeTruthy();
  expect(screen.getByLabelText('₹1,650')).toBeTruthy();
  expect(screen.getByText('1. Food & Dining')).toBeTruthy();
  expect(screen.getByText('2. Shopping')).toBeTruthy();

  // Switch to Income Overview: ₹5,000 salary only (₹200 applied cashback excluded)
  await fireEvent.press(screen.getByText('Income Overview'));
  expect(screen.getAllByLabelText('₹5,000').length).toBeGreaterThanOrEqual(1);
  expect(screen.queryByText('Refund & Cashback')).toBeNull();

  // Switch to Account Analysis: Amazon Pay reflects physical -1000 + 200 = -800
  await fireEvent.press(screen.getByText('Account Analysis'));
  expect(screen.getByText('Amazon Pay')).toBeTruthy();
  expect(screen.getByLabelText('-₹800')).toBeTruthy();
});

test('/records displays net spend subtitle on linked expenses and navigates to /cashback-link', async () => {
  seedTransactions();
  mockRows = mockRows.map((r) =>
    r.id === 'cb_amazon' ? { ...r, data: { ...r.data, linkedExpenseId: 'exp_shop' } } : r,
  );

  await renderRouter('app');
  await fireEvent.press(await screen.findByLabelText('Tools & insights'));

  expect(await screen.findByText('Net-spend cashback')).toBeTruthy();
  expect(screen.getByText('₹200 cashback linked · Net spend ₹1,650')).toBeTruthy();
  expect(screen.getByText(/Net ₹800 \(−₹200 cashback\)/)).toBeTruthy();
  expect(screen.getByText(/Linked cashback/)).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Link wallet cashback to expenses'));
  expect(await screen.findByText('Cashback Linking')).toBeTruthy();
});

test('5% preset fills cashback amount and Hub filter chips switch views', async () => {
  seedTransactions();
  mockRows = mockRows.map((r) =>
    r.id === 'cb_amazon' ? { ...r, data: { ...r.data, linkedExpenseId: 'exp_shop' } } : r,
  );

  await renderRouter('app', { initialUrl: '/cashback-link' });
  expect(await screen.findByText('Linked cashbacks')).toBeTruthy();

  await fireEvent.press(screen.getByText('Ready (0)'));
  expect(await screen.findByText('No unlinked cashbacks')).toBeTruthy();

  await fireEvent.press(screen.getByText('Linked (1)'));
  expect(await screen.findByText('Linked cashbacks')).toBeTruthy();

  await renderRouter('app', { initialUrl: '/cashback-link?expenseId=exp_shop' });
  await fireEvent.press(await screen.findByLabelText('Set cashback amount 5%'));
  await fireEvent.press(screen.getByLabelText('✓ Log & link cashback'));

  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'income',
      amountPaise: 5000,
      linkedExpenseId: 'exp_shop',
    }),
  );
});

test('CashbackLinkEmblem3D renders active and inactive 3D models cleanly with reduced motion', async () => {
  mockReduced = true;
  const activeView = await render(<CashbackLinkEmblem3D size={54} active animate />);
  await activeView.unmount();

  const inactiveView = await render(<CashbackLinkEmblem3D size={36} active={false} animate />);
  await inactiveView.unmount();
});

test('Hub 1-tap Quick link snaps cashback to best-matching expense and supports 1-tap Undo', async () => {
  seedTransactions();
  await renderRouter('app', { initialUrl: '/cashback-link' });

  expect(await screen.findByText(/Best match: Shopping \(Same wallet\)/)).toBeTruthy();
  const quickLinkBtn = screen.getByLabelText('Quick link ₹200 cashback to Shopping');
  await fireEvent.press(quickLinkBtn);

  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({ linkedExpenseId: 'exp_shop' }),
    'cb_amazon',
  );

  const undoBtn = await screen.findByLabelText('Undo last cashback link');
  await fireEvent.press(undoBtn);
  expect(mockSave).toHaveBeenLastCalledWith(
    'transactions',
    expect.objectContaining({ linkedExpenseId: null }),
    'cb_amazon',
  );
  expect(await screen.findByText('Link undone')).toBeTruthy();
});

test('3D Vault Stage, Magnetic Bridge, Snap Celebration, and Bevel Keycap render cleanly', async () => {
  const stage = await render(<CashbackVaultStage3D size={92} active savedPct={15} />);
  expect(stage.getByText('15%')).toBeTruthy();
  await stage.unmount();

  const bridge = await render(
    <CashbackMagneticBridge3D
      expenseLabel="Shopping"
      expensePaise={100000}
      cashbackLabel="Amazon Pay"
      cashbackPaise={20000}
      netPaise={80000}
      isPreview
    />,
  );
  expect(bridge.getByText('Projected net spend')).toBeTruthy();
  expect(bridge.getByText('₹800')).toBeTruthy();
  await bridge.unmount();

  const celebration = await render(
    <CashbackSnapCelebration3D amountPaise={5000} triggerKey={1} />,
  );
  await celebration.unmount();

  const onPress = jest.fn();
  const keycap = await render(
    <CashbackBevelKeycap label="5%" tone="primary" active onPress={onPress} />,
  );
  await fireEvent.press(keycap.getByLabelText('5%'));
  expect(onPress).toHaveBeenCalledTimes(1);
  await keycap.unmount();
});
