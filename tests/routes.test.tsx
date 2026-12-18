import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));
let mockAccess = 'signedOut';
const mockSave = jest.fn();
const mockData = require('../src/services/model').seeds(1);

jest.mock('../src/services/session', () => ({
  useFirebaseSession: () => ({
    access: mockAccess,
    unlock: jest.fn(async () => {}),
    ledger:
      mockAccess === 'active'
        ? {
            online: true,
            save: mockSave,
            cache: {
              uid: 'alice',
              period: '2026-12',
              pendingIds: () => new Set(),
              ready: true,
              list: (kind: string) => mockData.filter((r: { kind: string }) => r.kind === kind),
            },
            status: 'Changes pending',
            sync: jest.fn(),
          }
        : null,
  }),
}));
beforeEach(() => {
  mockAccess = 'signedOut';
});
test('signed-out deep link stays out of the ledger', async () => {
  await renderRouter('app', { initialUrl: '/accounts' });
  expect(await screen.findByText('Sign in')).toBeTruthy();
  expect(screen.queryByText('All accounts')).toBeNull();
  expect(screen.queryByText('Preview shell')).toBeNull();
});

test('session opens Records with pending status and navigates to a budget sheet', async () => {
  mockAccess = 'active';
  await renderRouter('app');
  expect(await screen.findByText('No entries')).toBeTruthy();
  await fireEvent.press(screen.getByText('Retry'));
  await fireEvent.press(screen.getByText('Budgets'));
  await fireEvent.press(await screen.findByText('Bills and goals'));
  expect(await screen.findByText('No savings jars yet')).toBeTruthy();
  await fireEvent.press(screen.getByText('Close'));
  expect(await screen.findByText('No budgets set')).toBeTruthy();
});

test('lock hides the ledger', async () => {
  mockAccess = 'locked';
  await renderRouter('app');
  expect(await screen.findByText('Vaulta locked')).toBeTruthy();
  expect(screen.queryByText('No entries')).toBeNull();
});

test('quick entry expands and accepts an expense', async () => {
  mockAccess = 'active';
  await renderRouter('app');
  await fireEvent.press(await screen.findByLabelText('Add transaction'));
  await fireEvent.press(await screen.findByText('Expand'));
  expect(screen.getByText('Collapse')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Expense'), '180 snacks upi lite');
  expect(screen.getByDisplayValue('180 snacks upi lite')).toBeTruthy();
  expect(await screen.findByText(/Snacks & Tea · UPI Lite/)).toBeTruthy();
  await fireEvent.press(screen.getByText('✓ Save'));
  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'expense',
      amountPaise: 18000,
      accountId: 'account_2',
      categoryId: 'category_1',
    }),
    undefined,
  );
});
