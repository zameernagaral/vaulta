import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockSelection = jest.fn(async () => {});
const mockImpact = jest.fn(async (_style?: unknown) => {});
const mockNotification = jest.fn(async (_type?: unknown) => {});
let mockReduced = false;

jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light' },
  notificationAsync: (type: unknown) => mockNotification(type),
  impactAsync: (style: unknown) => mockImpact(style),
  selectionAsync: () => mockSelection(),
}));

jest.mock('expo-sensors', () => ({
  Gyroscope: {
    isAvailableAsync: jest.fn(async () => false),
    setUpdateInterval: jest.fn(),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

const mockSetReminder = jest.fn<Promise<void>, unknown[]>(async () => {});
const mockReminders = jest.fn<Promise<string[]>, unknown[]>(async () => []);
jest.mock('../src/services/reminders', () => ({
  reminders: (...args: unknown[]) => mockReminders(...args),
  reminderKey: (uid: string, id: string) => `bill:${uid}:${id}`,
  setReminder: (...args: unknown[]) => mockSetReminder(...args),
  reminderHelp: jest.fn(),
}));

let mockSeq = 0;
let mockRows: { kind: string; id: string; data: Record<string, unknown> }[] = [];
const mockSave = jest.fn((kind: string, data: Record<string, unknown>, id?: string) => {
  const docId = id ?? `${kind}_${++mockSeq}`;
  const idx = mockRows.findIndex((r) => r.kind === kind && r.id === docId);
  if (idx >= 0) mockRows[idx] = { kind, id: docId, data };
  else mockRows.push({ kind, id: docId, data });
  return docId;
});

jest.mock('../src/services/session', () => ({
  useFirebaseSession: () => ({
    access: 'active',
    theme: 'dark',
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
  mockReminders.mockResolvedValue([]);
  jest.spyOn(Reanimated, 'useReducedMotion').mockImplementation(() => mockReduced);
  mockSeq = 0;
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: { kind: string; id: string; data: Record<string, unknown> }) => ({ ...r }));
});

test('shows serene single-CTA empty stages and creates starter goal and bill', async () => {
  await renderRouter('app', { initialUrl: '/recurring-goals' });

  // Defaults to Goals when no bills exist
  expect(await screen.findByText('No savings jars yet')).toBeTruthy();
  await fireEvent.press(screen.getByText('Start Emergency Fund'));
  expect(mockSave).toHaveBeenCalledWith(
    'goals',
    expect.objectContaining({ title: 'Emergency Fund', targetPaise: 5_000_000 }),
  );

  // Switch to Bills empty stage
  await fireEvent.press(screen.getByText('Bills'));
  expect(await screen.findByText('No recurring bills yet')).toBeTruthy();
  await fireEvent.press(screen.getByText('Add House Rent'));
  expect(mockSave).toHaveBeenCalledWith(
    'recurring',
    expect.objectContaining({ title: 'House Rent', amountPaise: 1_500_000 }),
  );
});

test('uses progressive disclosure on rows and supports 1-tap Pay and Quick Pour', async () => {
  mockRows.push(
    {
      kind: 'recurring',
      id: 'bill_wifi',
      data: {
        title: 'Wi-Fi',
        type: 'expense',
        amountPaise: 99_900,
        accountId: 'account_1',
        categoryId: 'category_1',
        dayOfMonth: 10,
        lastPaidMonth: null,
        isActive: true,
      },
    },
    {
      kind: 'goals',
      id: 'goal_laptop',
      data: {
        title: 'Laptop',
        targetPaise: 5_000_000,
        savedPaise: 1_000_000,
        targetDate: null,
        color: 'champagne',
        icon: 'devices',
      },
    },
  );

  await renderRouter('app', { initialUrl: '/recurring-goals' });

  // Defaults to Bills when bills exist; Goals are hidden until switched
  expect(await screen.findByText('Wi-Fi')).toBeTruthy();
  expect(screen.queryByText('Laptop')).toBeNull();
  expect(screen.queryByText('Edit bill')).toBeNull();

  // Tap row to reveal secondary actions (progressive disclosure)
  await fireEvent.press(screen.getByLabelText('Wi-Fi details'));
  expect(screen.getByText('Set reminder')).toBeTruthy();
  expect(screen.getByText('Edit bill')).toBeTruthy();

  // 1-tap Pay
  await fireEvent.press(screen.getByLabelText('Mark Wi-Fi paid'));
  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      note: 'Wi-Fi',
      amountPaise: 99_900,
      recurringId: 'bill_wifi',
    }),
    'bill_bill_wifi_2026-12',
  );

  // Switch to Goals mode
  await fireEvent.press(screen.getByText('Goals · 1'));
  expect(await screen.findByText('Laptop')).toBeTruthy();
  expect(screen.queryByText('Wi-Fi')).toBeNull();

  // 1-tap Quick Pour
  await fireEvent.press(screen.getByLabelText('Add ₹500 to Laptop'));
  expect(mockSave).toHaveBeenCalledWith(
    'goals',
    expect.objectContaining({
      title: 'Laptop',
      savedPaise: 1_050_000,
    }),
    'goal_laptop',
  );
});
