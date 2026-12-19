import { render } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';
import { VaultShield3D } from '../src/components/SpendableVaultHero';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockSelection = jest.fn(async () => {});
jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  notificationAsync: jest.fn(async () => {}),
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

beforeEach(() => {
  jest.clearAllMocks();
  mockReduced = false;
  jest.spyOn(Reanimated, 'useReducedMotion').mockImplementation(() => mockReduced);
  mockSeq = 0;
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: { kind: string; id: string; data: Record<string, unknown> }) => ({ ...r }));

  const balances: Record<string, number> = {
    account_0: 500000, // Cash: ₹5,000
    account_1: 1000000, // Savings: ₹10,000
    account_5: 5000000, // Indian Bank EF: ₹50,000 (Protected)
    account_6: 2500000, // Investment: ₹25,000 (Protected)
  };
  mockRows = mockRows.map((r) =>
    r.kind === 'accounts' && balances[r.id] !== undefined
      ? {
          ...r,
          data: {
            ...r.data,
            openingBalance: balances[r.id],
            balance: balances[r.id],
          },
        }
      : r,
  );
});

test('Accounts screen shows Spendable cash separate from Protected vault and Net worth', async () => {
  await renderRouter('app', { initialUrl: '/accounts' });

  expect(await screen.findByText('Spendable cash')).toBeTruthy();
  expect(screen.getByLabelText('₹15,000')).toBeTruthy();
  expect(screen.getByText('Protected vault')).toBeTruthy();
  expect(screen.getByLabelText('₹75,000')).toBeTruthy();
  expect(screen.getByText(/Net worth ₹90,000/)).toBeTruthy();
  expect(screen.getByText('2 protected · 5 spendable')).toBeTruthy();
});

test('tapping Protect on Savings shields it with confirmation banner and haptic feedback', async () => {
  await renderRouter('app', { initialUrl: '/accounts' });

  const protectButtons = await screen.findAllByLabelText('Protect Savings from spendable cash');
  await fireEvent.press(protectButtons[0]);

  expect(mockSelection).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(
    'accounts',
    expect.objectContaining({
      name: 'Savings',
      isProtected: true,
    }),
    'account_1',
  );
  expect(screen.getByText('Savings shielded · Excluded from spendable cash')).toBeTruthy();

  const unshieldButton = screen.getByLabelText('Remove shield from Indian Bank EF');
  await fireEvent.press(unshieldButton);

  expect(mockSelection).toHaveBeenCalledTimes(2);
  expect(mockSave).toHaveBeenCalledWith(
    'accounts',
    expect.objectContaining({
      name: 'Indian Bank EF',
      isProtected: false,
    }),
    'account_5',
  );
  expect(screen.getByText('Indian Bank EF unshielded · Included in spendable cash')).toBeTruthy();
});

test('Filter chips filter between Spendable and Protected accounts with live counts', async () => {
  await renderRouter('app', { initialUrl: '/accounts' });

  expect(await screen.findByText('Spendable (5)')).toBeTruthy();
  expect(screen.getByText('Protected (2)')).toBeTruthy();

  await fireEvent.press(screen.getByText('Protected (2)'));
  expect(screen.queryByText('Savings')).toBeNull();
  expect(screen.getByText('Indian Bank EF')).toBeTruthy();
  expect(screen.getByLabelText('Remove shield from Investment')).toBeTruthy();

  await fireEvent.press(screen.getByText('Spendable (5)'));
  expect(screen.getByText('Savings')).toBeTruthy();
  expect(screen.queryByText('Indian Bank EF')).toBeNull();
});

test('Accounts screen shows inline error when shield toggle fails without crashing', async () => {
  mockSave.mockImplementationOnce(() => {
    throw Error('Write failed');
  });

  await renderRouter('app', { initialUrl: '/accounts' });
  const protectButton = await screen.findByLabelText('Protect Savings from spendable cash');
  await fireEvent.press(protectButton);

  expect(await screen.findByText('Could not update account shield. Try again.')).toBeTruthy();
});

test('Account editor allows creating a Protected account', async () => {
  await renderRouter('app', { initialUrl: '/editor?kind=accounts' });

  await fireEvent.changeText(await screen.findByLabelText('Name'), 'PPF Vault');
  await fireEvent.changeText(screen.getByLabelText('Opening balance (₹)'), '12000');
  await fireEvent.press(screen.getByText('Protected'));
  await fireEvent.press(screen.getByText('Save'));

  expect(mockSave).toHaveBeenCalledWith(
    'accounts',
    expect.objectContaining({
      name: 'PPF Vault',
      openingBalance: 1200000,
      balance: 1200000,
      isProtected: true,
    }),
    undefined,
  );
});

test('Records home links directly to Accounts where Spendable cash is displayed', async () => {
  await renderRouter('app');

  await fireEvent.press(await screen.findByLabelText('Open accounts and balances'));
  expect(await screen.findByText('Spendable cash')).toBeTruthy();
  expect(screen.getByLabelText('₹15,000')).toBeTruthy();
});

test('VaultShield3D renders active and inactive models cleanly with reduced motion', async () => {
  mockReduced = true;
  const activeView = await render(<VaultShield3D size={56} active animate />);
  await activeView.unmount();

  const inactiveView = await render(<VaultShield3D size={34} active={false} animate />);
  await inactiveView.unmount();
});
