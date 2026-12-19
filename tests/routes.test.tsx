import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Alert } from 'react-native';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));
let mockAccess = 'signedOut';
const mockSetTheme = jest.fn();
const mockErase = jest.fn(async () => {});
const mockPending = jest.fn(() => new Set<string>());
const mockSave = jest.fn();
const mockData = require('../src/services/model').seeds(1);

const mockList = jest.fn((kind: string) => mockData.filter((r: { kind: string }) => r.kind === kind));
const mockReady = jest.fn(() => true);

jest.mock('../src/services/session', () => ({
  useFirebaseSession: () => ({
    access: mockAccess,
    erase: mockErase,
    theme: 'automatic',
    unlock: jest.fn(async () => {}),
    ledger:
      mockAccess === 'active'
        ? {
            online: true,
            save: mockSave,
            setTheme: mockSetTheme,
            cache: {
              uid: 'alice',
              period: '2026-12',
              pendingIds: mockPending,
              get ready() { return mockReady(); },
              list: mockList,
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
  await fireEvent.press(await screen.findByLabelText('Expand'));
  expect(screen.getByLabelText('Collapse')).toBeTruthy();
  expect(screen.queryByText('Type in one line')).toBeNull();
  await fireEvent.press(await screen.findByText('Entry options'));
  await fireEvent.press(await screen.findByText('Type in one line'));
  mockList.mockClear();
  mockReady.mockClear();
  for (const text of ['180 snacks c', '180 snacks cash', '180 snacks upi lite']) {
    await fireEvent.changeText(screen.getByLabelText('Expense'), text);
  }
  expect(mockList).not.toHaveBeenCalled();
  expect(mockReady).not.toHaveBeenCalled();
  expect(screen.getByDisplayValue('180 snacks upi lite')).toBeTruthy();
  expect(await screen.findByText(/Snacks & Tea · UPI Lite/)).toBeTruthy();
  await fireEvent.press(screen.getByText('✓ Save'));
  expect(screen.getByText('Saved')).toBeTruthy();
  expect(screen.queryByText('✓ Save')).toBeNull();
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

test('settings links to the offline policy and gates deletion behind password entry', async () => {
  mockAccess = 'active';
  await renderRouter('app', { initialUrl: '/settings' });
  await fireEvent.press(await screen.findByText('Dark'));
  expect(mockSetTheme).toHaveBeenCalledWith('dark');
  await fireEvent.press(screen.getByText('Data & privacy'));
  expect(screen.queryByLabelText('Password')).toBeNull();
  await fireEvent.press(screen.getByText('Delete account'));
  expect(screen.getByLabelText('Password')).toBeTruthy();
  await fireEvent.press(screen.getByText('Keep my account'));
  await fireEvent.press(screen.getByText('Privacy Policy'));
  expect(await screen.findByText('What we keep')).toBeTruthy();
});

test('closing a cold settings deep link opens Records', async () => {
  mockAccess = 'active';
  await renderRouter('app', { initialUrl: '/settings' });
  await fireEvent.press(await screen.findByText('Close'));
  expect(await screen.findByText('No entries')).toBeTruthy();
});

test('search typing filters the current snapshot without rescanning the SQLite queue', async () => {
  mockAccess = 'active';
  await renderRouter('app', { initialUrl: '/search' });
  const input = await screen.findByLabelText('Search 2026-12');
  mockPending.mockClear();
  await fireEvent.changeText(input, 'tea');
  expect(screen.getByDisplayValue('tea')).toBeTruthy();
  expect(mockPending).not.toHaveBeenCalled();
});

test('Settings calls erase only after explicit destructive confirmation', async () => {
  mockAccess = 'active';
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    await renderRouter('app', { initialUrl: '/settings' });
    await fireEvent.press(await screen.findByText('Data & privacy'));
    await fireEvent.press(screen.getByText('Delete account'));
    await fireEvent.changeText(screen.getByLabelText('Password'), 'demo');
    await fireEvent.press(screen.getByText('Delete'));
    expect(mockErase).not.toHaveBeenCalled();
    const confirm = alert.mock.calls.at(-1)?.[2]?.find((button) => button.style === 'destructive');
    await act(async () => {
      await confirm?.onPress?.();
    });
    expect(mockErase).toHaveBeenCalledWith('demo');
  } finally {
    alert.mockRestore();
  }
});

test('a rejected local save keeps the draft and skips coin feedback until retry', async () => {
  mockAccess = 'active';
  mockSave.mockImplementationOnce(() => {
    throw Error('Local write failed');
  });
  await renderRouter('app');
  await fireEvent.press(await screen.findByLabelText('Add transaction'));
  expect(screen.queryByText('Type in one line')).toBeNull();
  await fireEvent.press(await screen.findByText('Entry options'));
  await fireEvent.press(await screen.findByText('Type in one line'));
  await fireEvent.changeText(await screen.findByLabelText('Expense'), '180 snacks upi lite');
  await fireEvent.press(screen.getByText('✓ Save'));
  expect(screen.getByText(/Could not save/)).toBeTruthy();
  expect(screen.queryByText('Saved')).toBeNull();
  expect(screen.getByDisplayValue('180 snacks upi lite')).toBeTruthy();
  await fireEvent.press(screen.getByText('✓ Save'));
  expect(screen.getByText('Saved')).toBeTruthy();
});

test('quick entry keeps date, note and category when details close or the selected type is tapped', async () => {
  mockAccess = 'active';
  await renderRouter('app', { initialUrl: '/quick-add' });
  expect(screen.queryByLabelText('Note')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Amount (₹)'), '80');
  expect(screen.queryByText('Snacks & Tea')).toBeNull();
  await fireEvent.press(screen.getByText('Category'));
  await fireEvent.press(screen.getByText('Snacks & Tea'));
  await fireEvent.press(screen.getByText('Expense'));
  await fireEvent.press(screen.getByLabelText('Date and note'));
  await fireEvent.changeText(screen.getByLabelText('Date (YYYY-MM-DD)'), '2026-12-03');
  await fireEvent.changeText(screen.getByLabelText('Note'), 'Tea for two');
  await fireEvent.press(screen.getByLabelText('Date and note'));
  expect(screen.getByText('2026-12-03 · Tea for two')).toBeTruthy();
  await fireEvent.press(screen.getByText('✓ Save'));
  expect(mockSave).toHaveBeenCalledWith('transactions', expect.objectContaining({
    amountPaise: 8000,
    categoryId: 'category_1',
    occurredAt: new Date('2026-12-03T12:00:00').toISOString(),
    note: 'Tea for two',
  }), undefined);
});

test('Manage groups account and category destinations and returns from a selected child', async () => {
  mockAccess = 'active';
  await renderRouter('app');
  await fireEvent.press(await screen.findByRole('tab', { name: 'Manage' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Accounts' }));
  expect(await screen.findByRole('header', { name: 'Accounts' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: 'Manage', selected: true }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Categories' }));
  expect(await screen.findByRole('header', { name: 'Categories' })).toBeTruthy();
});

test.each(['accounts', 'categories', 'budgets'])('%s opens without reading unrelated insights', async (route) => {
  mockAccess = 'active';
  mockList.mockClear();
  await renderRouter('app', { initialUrl: '/' + route });
  expect(mockList).toHaveBeenCalledWith('transactions');
  for (const kind of ['ious', 'impulses', 'goals']) {
    expect(mockList).not.toHaveBeenCalledWith(kind);
  }
});
