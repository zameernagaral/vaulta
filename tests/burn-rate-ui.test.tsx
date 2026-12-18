import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockSelection = jest.fn(async () => {});
let mockReduced = false;
jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: () => mockSelection(),
}));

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
});

afterEach(() => {
  jest.useRealTimers();
});

function seedPaceData() {
  const foodCat = mockRows.find((r) => r.kind === 'categories' && r.id === 'category_0');
  if (foodCat) {
    foodCat.data = { ...foodCat.data, name: 'Food' };
  }
  const groceriesCat = mockRows.find(
    (r) => r.kind === 'categories' && r.data.name === 'Groceries',
  )!;

  mockRows.push(
    {
      kind: 'budgets',
      id: '2026-12_category_0',
      data: { monthKey: '2026-12', categoryId: 'category_0', limitPaise: 1_000_000 },
    },
    {
      kind: 'budgets',
      id: `2026-12_${groceriesCat.id}`,
      data: { monthKey: '2026-12', categoryId: groceriesCat.id, limitPaise: 1_000_000 },
    },
    {
      kind: 'transactions',
      id: 'tx_food_1',
      data: {
        type: 'expense',
        amountPaise: 740_000,
        accountId: 'account_2',
        toAccountId: null,
        categoryId: 'category_0',
        note: 'Meals',
        occurredAt: '2026-12-18T10:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
    {
      kind: 'transactions',
      id: 'tx_groc_1',
      data: {
        type: 'expense',
        amountPaise: 400_000,
        accountId: 'account_1',
        toAccountId: null,
        categoryId: groceriesCat.id,
        note: 'Supermarket',
        occurredAt: '2026-12-18T11:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
  );
}

test('Burn-rate sheet shows 3D empty state when no budgets exist', async () => {
  await renderRouter('app', { initialUrl: '/burn-rate' });
  expect(await screen.findByText('No budgets to pace')).toBeTruthy();
  expect(screen.getByText('Set budgets')).toBeTruthy();
});

test('Populated /burn-rate shows visual legend, coach tip, expandable Details/Hide forecast, filters, and Adjust limit', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));
  seedPaceData();

  await renderRouter('app', { initialUrl: '/burn-rate' });

  expect(
    await screen.findByText('Day 18 of 31 (58%), 74% of Food budget used'),
  ).toBeTruthy();
  expect(screen.getAllByText('Burning fast').length).toBeGreaterThanOrEqual(1);
  expect(screen.getByText('Spent so far')).toBeTruthy();
  expect(screen.getByText('Today · Day 18')).toBeTruthy();
  expect(screen.getByText(/0\.98× pace/)).toBeTruthy();
  expect(screen.getAllByText(/You're under pace/).length).toBeGreaterThanOrEqual(1);
  expect(
    screen.getByText('Day 18 of 31 (58%), 40% of Groceries budget used'),
  ).toBeTruthy();

  // Food starts expanded (critical), Groceries starts collapsed
  expect(screen.getByLabelText('Hide pace details for Food')).toBeTruthy();
  const grocToggle = screen.getByLabelText('Show pace details for Groceries');
  await fireEvent.press(grocToggle);
  expect(mockSelection).toHaveBeenCalled();
  expect(screen.getByLabelText('Hide pace details for Groceries')).toBeTruthy();

  await fireEvent.press(screen.getByText('Fast (1)'));
  expect(mockSelection).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('Groceries')).toBeNull();
  expect(screen.getByText('Food')).toBeTruthy();

  await fireEvent.press(screen.getByText('On pace (1)'));
  expect(screen.getByText('Groceries')).toBeTruthy();
  expect(screen.queryByText('Food')).toBeNull();

  await fireEvent.press(screen.getByText('All (2)'));
  await fireEvent.press(screen.getByLabelText('Adjust budget limit for Food'));
  expect(await screen.findByText('Monthly limit (₹)')).toBeTruthy();
  expect(screen.getByDisplayValue('10000')).toBeTruthy();
});

test('Burn-rate sheet renders celebratory all-on-pace state when Fast filter is empty', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));

  const groceriesCat = mockRows.find(
    (r) => r.kind === 'categories' && r.data.name === 'Groceries',
  )!;
  mockRows.push(
    {
      kind: 'budgets',
      id: `2026-12_${groceriesCat.id}`,
      data: { monthKey: '2026-12', categoryId: groceriesCat.id, limitPaise: 1_000_000 },
    },
    {
      kind: 'transactions',
      id: 'tx_groc_only',
      data: {
        type: 'expense',
        amountPaise: 200_000,
        accountId: 'account_1',
        toAccountId: null,
        categoryId: groceriesCat.id,
        note: 'Milk',
        occurredAt: '2026-12-18T11:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
  );

  await renderRouter('app', { initialUrl: '/burn-rate' });
  await fireEvent.press(await screen.findByText('Fast (0)'));
  expect(await screen.findByText('All categories on pace')).toBeTruthy();
});

test('Burn-rate sheet renders cleanly with reduced motion enabled', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));
  mockReduced = true;
  seedPaceData();

  await renderRouter('app', { initialUrl: '/burn-rate' });
  expect(
    await screen.findByText('Day 18 of 31 (58%), 74% of Food budget used'),
  ).toBeTruthy();
});

test('Records and Budgets tabs render upgraded pace cards and open /burn-rate', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));
  seedPaceData();

  await renderRouter('app');

  expect(
    await screen.findByText('Day 18 of 31 (58%), 74% of Food budget used'),
  ).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Open burn-rate pace breakdown'));
  expect(await screen.findByText('Burn-rate pace')).toBeTruthy();

  await fireEvent.press(screen.getByText('Close'));
  await fireEvent.press(await screen.findByText('Budgets'));
  expect(
    await screen.findByText('Day 18 of 31 (58%), 57% of monthly budget used'),
  ).toBeTruthy();
  expect(screen.getByText('Today · Day 18')).toBeTruthy();

  await fireEvent.press(screen.getByText('Burn rate'));
  expect(await screen.findByText('Burn-rate pace')).toBeTruthy();
});
