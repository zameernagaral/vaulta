import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockSelection = jest.fn(async () => {});
const mockImpact = jest.fn(async (_style?: unknown) => {});
const mockNotification = jest.fn(async (_type?: unknown) => {});

jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light' },
  notificationAsync: (type: unknown) => mockNotification(type),
  impactAsync: (style: unknown) => mockImpact(style),
  selectionAsync: () => mockSelection(),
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
const mockSave = jest.fn((kind: string, data: Record<string, unknown> | null, id?: string) => {
  const docId = id ?? `${kind}_${++mockSeq}`;
  if (data === null) {
    mockRows = mockRows.filter((r) => !(r.kind === kind && r.id === docId));
    return docId;
  }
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
  mockReminders.mockResolvedValue([]);
  jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(false);
  mockSeq = 0;
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: { kind: string; id: string; data: Record<string, unknown> }) => ({ ...r }));
});

test('Minimalist Add bill keeps secondary options collapsed, supports 1-tap starter and reminder', async () => {
  await renderRouter('app', { initialUrl: '/editor?kind=recurring' });

  expect(await screen.findByText('Add bill')).toBeTruthy();
  expect(screen.getByLabelText('3D bill preview')).toBeTruthy();

  // Hick's Law: details drawer and 1-31 calendar are hidden until requested
  expect(screen.queryByLabelText('Due-day reminder')).toBeNull();
  expect(screen.queryByLabelText('Day 22')).toBeNull();

  // 1-tap Wi-Fi starter auto-fills title, amount, due day, and matching category
  await fireEvent.press(screen.getByLabelText('Template Wi-Fi Broadband'));
  expect(screen.getByText('Every 10th')).toBeTruthy();

  // Expand progressive disclosure details drawer to enable due-day reminder
  await fireEvent.press(screen.getByLabelText('Bill details and alert options'));
  await fireEvent.press(await screen.findByLabelText('Due-day reminder'));

  // Save bill
  await fireEvent.press(screen.getByText('Save bill'));

  expect(mockSave).toHaveBeenCalledWith(
    'recurring',
    expect.objectContaining({
      title: 'Wi-Fi Broadband',
      amountPaise: 99_900,
      dayOfMonth: 10,
      type: 'expense',
      isActive: true,
    }),
    undefined,
  );
  expect(mockSetReminder).toHaveBeenCalledWith('alice', 'recurring_1', 10, true, true);
});

test('Custom bill uses hero amount input and expandable 1-31 calendar picker', async () => {
  await renderRouter('app', { initialUrl: '/editor?kind=recurring' });

  const amountInput = await screen.findByLabelText('Monthly amount (₹)');
  await fireEvent.changeText(amountInput, '649');

  const nameInput = screen.getByPlaceholderText('e.g. House Rent, Wi-Fi');
  await fireEvent.changeText(nameInput, 'Spotify Duo');

  // Open full 1-31 calendar via "Any" and pick day 22
  await fireEvent.press(screen.getByLabelText('Pick any day'));
  await fireEvent.press(await screen.findByLabelText('Day 22'));
  expect(await screen.findByText('Every 22nd')).toBeTruthy();

  // Save custom bill without ever needing to touch the Details drawer
  await fireEvent.press(screen.getByText('Save bill'));

  expect(mockSave).toHaveBeenCalledWith(
    'recurring',
    expect.objectContaining({
      title: 'Spotify Duo',
      amountPaise: 64_900,
      dayOfMonth: 22,
      isActive: true,
    }),
    undefined,
  );
});
