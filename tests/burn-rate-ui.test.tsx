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

test('Minimalist /burn-rate single stage switches Monthly/Category, opens Adjust limit, and returns to Monthly', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));
  seedPaceData();

  await renderRouter('app', { initialUrl: '/burn-rate' });

  expect(await screen.findByText('MONTHLY · DAY 18 OF 31')).toBeTruthy();
  expect(screen.getByText('Safe to spend / day')).toBeTruthy();
  expect(screen.getByText('On pace · Runs out in 13 days')).toBeTruthy();
  expect(screen.getByText('Inspect Food')).toBeTruthy();

  // Switch to Groceries via horizontal target switcher
  await fireEvent.press(screen.getByLabelText('Inspect Groceries pace'));
  expect(mockSelection).toHaveBeenCalled();
  expect(screen.getByText('GROCERIES · DAY 18 OF 31')).toBeTruthy();
  expect(screen.getByText('On pace · Lasts all month')).toBeTruthy();

  // Return to Monthly via quiet footer link
  await fireEvent.press(screen.getByLabelText('Back to Monthly pace'));
  expect(screen.getByText('MONTHLY · DAY 18 OF 31')).toBeTruthy();

  // Jump straight to worst category via primary CTA
  await fireEvent.press(screen.getByText('Inspect Food'));
  expect(screen.getByText('FOOD · DAY 18 OF 31')).toBeTruthy();
  expect(screen.getByText('Burning fast · Runs out in 6 days')).toBeTruthy();

  // Open budget editor for Food
  await fireEvent.press(screen.getByLabelText('Adjust budget limit for Food'));
  expect(await screen.findByText('Monthly limit (₹)')).toBeTruthy();
  expect(screen.getByDisplayValue('10000')).toBeTruthy();
});

test('Minimalist /burn-rate flips 3D Gauge/Hourglass and runs 3-keycap What-If pace simulator', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));
  seedPaceData();

  await renderRouter('app', { initialUrl: '/burn-rate' });

  expect(await screen.findByText('Tap model · Hourglass')).toBeTruthy();

  // Flip 3D model from Gauge to Hourglass
  await fireEvent.press(screen.getByLabelText('Flip to 3D runway hourglass'));
  expect(screen.getByText('Tap model · Gauge')).toBeTruthy();

  // Flip back to Gauge
  await fireEvent.press(screen.getByLabelText('Flip to 3D pace speedometer'));
  expect(screen.getByText('Tap model · Hourglass')).toBeTruthy();

  // Test 3-keycap What-If simulator
  await fireEvent.press(screen.getByLabelText('Simulate spending 100 rupees less per day'));
  expect(screen.getByText('Simulated daily spend')).toBeTruthy();
  expect(screen.getByText(/under budget\./)).toBeTruthy();

  // Reset returns to current pace
  await fireEvent.press(screen.getByLabelText('Reset pace simulation'));
  expect(screen.getByText('Safe to spend / day')).toBeTruthy();
});

test('Burn-rate sheet shows Adjust budgets CTA when all categories are on pace', async () => {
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
  expect(await screen.findByText('Adjust budgets')).toBeTruthy();
  expect(screen.getByText('On pace · Lasts all month')).toBeTruthy();
});

test('Burn-rate sheet renders cleanly with reduced motion enabled', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));
  mockReduced = true;
  seedPaceData();

  await renderRouter('app', { initialUrl: '/burn-rate' });
  expect(await screen.findByText('MONTHLY · DAY 18 OF 31')).toBeTruthy();
});

test('Records and Budgets tabs render upgraded pace cards and open /burn-rate', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));
  seedPaceData();

  await renderRouter('app');
  await fireEvent.press(await screen.findByLabelText('Tools & insights'));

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
