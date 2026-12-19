import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockSave = jest.fn();
const mockData = require('../src/services/model').seeds(1);

jest.mock('../src/services/session', () => ({
  useFirebaseSession: () => ({
    access: 'active',
    erase: jest.fn(async () => {}),
    theme: 'dark',
    unlock: jest.fn(async () => {}),
    ledger: {
      online: true,
      save: mockSave,
      setTheme: jest.fn(),
      cache: {
        uid: 'alice',
        period: '2026-12',
        pendingIds: () => new Set<string>(),
        ready: true,
        list: (kind: string) => mockData.filter((r: { kind: string }) => r.kind === kind),
        transactionsFor: () => [],
      },
      status: '',
      sync: jest.fn(),
    },
  }),
}));

beforeEach(() => {
  mockSave.mockClear();
});

test('Minimalist Categories shows 3D spotlight stage, caps initial tiles to 6, and switches Expense/Income', async () => {
  await renderRouter('app', { initialUrl: '/categories' });

  // Spotlight stage defaults to first category with single primary CTA
  expect(await screen.findByText('Log Bills & Recharge')).toBeTruthy();
  expect(screen.getByText('Set limit →')).toBeTruthy();

  // Hick's Law: only 6 tiles shown initially, with a quiet "Show 6 more ↓" control
  expect(screen.getByText('Show 6 more ↓')).toBeTruthy();
  expect(screen.queryByText('Travel')).toBeNull();

  // Selecting another tile updates the 3D spotlight stage
  await fireEvent.press(screen.getByLabelText('Groceries'));
  expect(await screen.findByText('Log Groceries')).toBeTruthy();

  // Expanding reveals the remaining categories
  await fireEvent.press(screen.getByText('Show 6 more ↓'));
  expect(await screen.findByText('Travel')).toBeTruthy();

  // Switch to Income
  await fireEvent.press(screen.getByText('Income'));
  await fireEvent.press(await screen.findByLabelText('Salary'));
  expect(await screen.findByText('Log Salary')).toBeTruthy();
});

test('On-demand search toggle filters categories cleanly', async () => {
  await renderRouter('app', { initialUrl: '/categories' });

  // Search input is hidden by default to keep screen minimal
  expect(screen.queryByLabelText('Find category')).toBeNull();

  await fireEvent.press(await screen.findByLabelText('Search categories'));
  const input = await screen.findByLabelText('Find category');
  await fireEvent.changeText(input, 'travel');
  expect(screen.getByText('Log Travel')).toBeTruthy();
  expect(screen.queryByLabelText('Groceries')).toBeNull();
});

test('Minimalist Category Editor supports starter chip, 3D icon, and metallic swatch', async () => {
  await renderRouter('app', { initialUrl: '/categories' });
  await fireEvent.press(await screen.findByLabelText('Add category'));

  expect(await screen.findByText('Icon')).toBeTruthy();
  expect(screen.getByText('Finish')).toBeTruthy();

  // Tap a 1-tap starter chip, then customize icon & finish
  await fireEvent.press(screen.getByLabelText('Starter Rent'));
  await fireEvent.press(screen.getByLabelText('Icon Gifts'));
  await fireEvent.press(screen.getByLabelText('Vault Mint'));
  await fireEvent.press(screen.getByText('Save'));

  expect(mockSave).toHaveBeenCalledWith(
    'categories',
    expect.objectContaining({
      name: 'Rent',
      kind: 'expense',
      icon: 'gifts',
      color: 'emerald',
      isSystem: false,
    }),
    undefined,
  );
});
