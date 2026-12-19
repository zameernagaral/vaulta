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

function seedHeatmapData() {
  const foodCat = mockRows.find((r) => r.kind === 'categories' && r.id === 'category_0')!;
  mockRows.push(
    {
      kind: 'budgets',
      id: `2026-12_${foodCat.id}`,
      data: { monthKey: '2026-12', categoryId: foodCat.id, limitPaise: 3_100_000 }, // ₹1,000/day
    },
    {
      kind: 'transactions',
      id: 'tx_within_10',
      data: {
        type: 'expense',
        amountPaise: 45_000, // ₹450
        accountId: 'account_2',
        toAccountId: null,
        categoryId: foodCat.id,
        note: 'Metro card',
        occurredAt: new Date(2026, 11, 10, 12, 0, 0).toISOString(),
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
    {
      kind: 'transactions',
      id: 'tx_over_17',
      data: {
        type: 'expense',
        amountPaise: 250_000, // ₹2,500
        accountId: 'account_1',
        toAccountId: null,
        categoryId: foodCat.id,
        note: 'Big dinner',
        occurredAt: new Date(2026, 11, 17, 12, 0, 0).toISOString(),
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
  );
}

test('No-spend heatmap sheet shows 3D hero, friendly labels, day stepper, Today jump, and filters', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 18, 12, 0, 0));
  seedHeatmapData();

  await renderRouter('app', { initialUrl: '/no-spend-heatmap' });

  expect(await screen.findByText('No-spend heatmap')).toBeTruthy();
  expect(screen.getByText('December 2026')).toBeTruthy();
  expect(screen.getByText('16 / 18 days')).toBeTruthy();
  expect(screen.getByText('89%')).toBeTruthy();
  expect(screen.getByText('₹1,000/day')).toBeTruthy();
  expect(screen.getByText('1 over-limit day — tap any coral tile to inspect.')).toBeTruthy();
  expect(screen.getByText('Fri, 18 Dec')).toBeTruthy();
  expect(screen.getByText('₹0 spent — No-spend day')).toBeTruthy();

  // Step to previous day (Dec 17, over limit) via friendly stepper button
  await fireEvent.press(screen.getByLabelText('Previous day'));
  expect(mockSelection).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Thu, 17 Dec')).toBeTruthy();
  expect(screen.getByText('Over daily limit by ₹1,500')).toBeTruthy();
  expect(screen.getByText(/Big dinner/)).toBeTruthy();

  // Today jump button appears when away from Today and jumps back
  await fireEvent.press(screen.getByLabelText('Jump to today'));
  expect(mockSelection).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Fri, 18 Dec')).toBeTruthy();

  // Step back to Dec 17 then forward to Dec 18 using Next day
  await fireEvent.press(screen.getByLabelText('Previous day'));
  await fireEvent.press(screen.getByLabelText('Next day'));
  expect(screen.getByText('Fri, 18 Dec')).toBeTruthy();

  // Tap day 10 (within limit)
  await fireEvent.press(screen.getByLabelText(/2026-12-10, Within limit/));
  expect(screen.getByText('Thu, 10 Dec')).toBeTruthy();
  expect(screen.getByText(/Metro card/)).toBeTruthy();

  // Tap day 1 (no-spend)
  await fireEvent.press(screen.getByLabelText(/2026-12-01, No spend/));
  expect(screen.getByText('Tue, 1 Dec')).toBeTruthy();
  expect(screen.getByText('₹0 spent — No-spend day')).toBeTruthy();

  // Filter chips fire selection haptics
  await fireEvent.press(screen.getByText('₹0 (16)'));
  await fireEvent.press(screen.getByText('Within (1)'));
  await fireEvent.press(screen.getByText('Over (1)'));
  await fireEvent.press(screen.getByText('All'));
  expect(mockSelection).toHaveBeenCalledTimes(10);
});

test('No-spend heatmap shows Set budgets prompt and celebratory zero over-limit card', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 18, 12, 0, 0));

  await renderRouter('app', { initialUrl: '/no-spend-heatmap' });

  expect(await screen.findByText('Set a monthly budget')).toBeTruthy();
  expect(screen.getByText('Set budgets →')).toBeTruthy();
  expect(screen.getByText('No daily limit')).toBeTruthy();
  expect(screen.getByLabelText(/2026-12-01, No spend/)).toBeTruthy();

  await fireEvent.press(screen.getByText('Over (0)'));
  expect(await screen.findByText('Zero over-limit days')).toBeTruthy();
});

test('No-spend heatmap renders cleanly with reduced motion enabled', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 18, 12, 0, 0));
  mockReduced = true;
  seedHeatmapData();

  await renderRouter('app', { initialUrl: '/no-spend-heatmap' });
  expect(await screen.findByText('16 / 18 days')).toBeTruthy();
  expect(screen.getByText('Fri, 18 Dec')).toBeTruthy();
});

test('Records and Analysis tabs render compact 3D heatmap card and navigate to /no-spend-heatmap', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 18, 12, 0, 0));
  seedHeatmapData();

  await renderRouter('app');
  await fireEvent.press(await screen.findByLabelText('Tools & insights'));

  expect(await screen.findByText('16 of 18 days ₹0 · 1d streak')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Open monthly no-spend day heatmap'));
  expect(await screen.findByText('16 / 18 days')).toBeTruthy();

  await fireEvent.press(screen.getByText('Close'));
  await fireEvent.press(await screen.findByText('Analysis'));
  expect(await screen.findByText('16 of 18 days ₹0 · Best 9d')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Open monthly no-spend day heatmap'));
  expect(await screen.findByText('16 / 18 days')).toBeTruthy();
});

test('Interactive 3D models spin/bounce and under-limit guidance shows cleanly', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 18, 12, 0, 0));
  seedHeatmapData();

  await renderRouter('app', { initialUrl: '/no-spend-heatmap' });

  // Tap 3D hero stage model to spin
  await fireEvent.press(await screen.findByLabelText('Spin 3D heatmap model'));
  expect(mockSelection).toHaveBeenCalledTimes(1);

  // Tap 3D day badge to bounce
  await fireEvent.press(screen.getByLabelText('3D no-spend emblem'));
  expect(mockSelection).toHaveBeenCalledTimes(2);

  // Tap within-limit day (Dec 10, ₹450 of ₹1,000 limit) and check friendly remaining budget guidance
  await fireEvent.press(screen.getByLabelText(/2026-12-10, Within limit/));
  expect(screen.getByText('₹550 left under daily limit')).toBeTruthy();
  expect(screen.getByLabelText('3D within-limit emblem')).toBeTruthy();
  expect(mockSelection).toHaveBeenCalledTimes(3);
});
