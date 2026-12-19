import { render } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';
import {
  AccountTypeModel3D,
  CardEmvChip3D,
  VaultAllocationRing3D,
} from '../src/components/AccountModels3D';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockSelection = jest.fn(async () => {});
jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: () => mockSelection(),
}));

let mockReduced = false;
let mockRows: { kind: string; id: string; data: Record<string, unknown> }[] = [];

jest.mock('../src/services/session', () => ({
  useFirebaseSession: () => ({
    access: 'active',
    theme: 'automatic',
    unlock: jest.fn(async () => {}),
    ledger: {
      online: true,
      save: jest.fn(),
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
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: { kind: string; id: string; data: Record<string, unknown> }) => ({ ...r }));

  const balances: Record<string, number> = {
    account_0: 500000, // Cash ₹5,000
    account_1: 1000000, // Savings ₹10,000
    account_5: 5000000, // Indian Bank EF ₹50,000
    account_6: 2500000, // Investment ₹25,000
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

  mockRows.push({
    kind: 'transactions',
    id: 'tx_savings_1',
    data: {
      type: 'expense',
      amountPaise: 25000,
      accountId: 'account_1',
      toAccountId: null,
      categoryId: 'category_0',
      note: 'Metro card recharge',
      occurredAt: '2026-12-15T10:00:00.000Z',
      monthKey: '2026-12',
      recurringId: null,
      deletedAt: null,
    },
  });
});

test('Minimalist Accounts screen spotlights the selected 3D account and reveals recent activity on tap', async () => {
  await renderRouter('app', { initialUrl: '/accounts' });

  // Initially Cash (first account) is spotlighted
  expect(await screen.findByText('Transfer from Cash')).toBeTruthy();

  // Tap Savings tile in the 2-column grid to spotlight it
  await fireEvent.press(screen.getByLabelText('Select Savings, ₹10,000'));
  expect(await screen.findByText('Transfer from Savings')).toBeTruthy();
  expect(screen.getByLabelText('Log expense from Savings')).toBeTruthy();
  expect(screen.getByLabelText('Edit Savings')).toBeTruthy();

  // Activity is collapsed by default for minimalism; tapping reveals recent transactions
  expect(screen.queryByText('Metro card recharge')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Toggle recent activity for Savings'));
  expect(await screen.findByText('Metro card recharge')).toBeTruthy();

  // Tapping again collapses activity
  await fireEvent.press(screen.getByLabelText('Toggle recent activity for Savings'));
  expect(screen.queryByText('Metro card recharge')).toBeNull();
});

test('All 3D account models, EMV chip, and allocation ring render cleanly under reduced motion', async () => {
  mockReduced = true;
  for (const type of ['bank', 'cash', 'wallet', 'emergency', 'investment'] as const) {
    const view = await render(
      <AccountTypeModel3D type={type} size={52} animate shielded={type === 'emergency'} />,
    );
    await view.unmount();
  }
  const chip = await render(<CardEmvChip3D shielded />);
  await chip.unmount();

  const ring = await render(<VaultAllocationRing3D spendableRatio={0.42} size={64} />);
  expect(ring.getByText('42%')).toBeTruthy();
  await ring.unmount();
});
