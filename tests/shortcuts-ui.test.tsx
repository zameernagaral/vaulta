import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockSelection = jest.fn(async () => {});
const mockImpact = jest.fn(async () => {});
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
  selectionAsync: () => mockSelection(),
  impactAsync: () => mockImpact(),
  notificationAsync: jest.fn(async () => {}),
}));

let mockAccess: 'active' | 'signedOut' = 'active';
let mockRows: { kind: string; id: string; data: Record<string, unknown> }[] = [];

jest.mock('../src/services/session', () => ({
  useFirebaseSession: () => ({
    access: mockAccess,
    theme: 'automatic',
    lockEnabled: false,
    unlock: jest.fn(async () => {}),
    toggleLock: jest.fn(async () => {}),
    signOut: jest.fn(async () => {}),
    erase: jest.fn(async () => {}),
    ledger:
      mockAccess === 'active'
        ? {
            online: true,
            save: jest.fn(),
            setTheme: jest.fn(),
            setDailyReminderTime: jest.fn(),
            cache: {
              uid: 'alice',
              period: '2026-12',
              pendingIds: () => new Set(),
              ready: true,
              list: (kind: string) => mockRows.filter((r) => r.kind === kind),
            },
            status: '',
            sync: jest.fn(),
          }
        : null,
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockAccess = 'active';
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: { kind: string; id: string; data: Record<string, unknown> }) => ({ ...r }));
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('app-shortcuts renders minimalist hero + 3 keycaps and jumps to Quick Entry', async () => {
  await renderRouter('app', { initialUrl: '/app-shortcuts' });
  expect(await screen.findByText('Home Shortcuts')).toBeTruthy();
  expect(screen.getByText('Long-press Vaulta icon')).toBeTruthy();
  expect(screen.getByText(/^Starts in /)).toBeTruthy();
  expect(screen.getByText('+ Expense')).toBeTruthy();
  expect(screen.getByText('+ Income')).toBeTruthy();
  expect(screen.getByText('Transfer')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('+ Income shortcut'));
  expect(await screen.findByText('Quick Income')).toBeTruthy();
  expect(screen.getByText('Opened from Home shortcut')).toBeTruthy();
  expect(mockSelection).toHaveBeenCalled();
  await waitFor(() => {
    expect(mockImpact).toHaveBeenCalled();
  });
});

test('app-shortcuts warns concisely when only one active wallet exists', async () => {
  mockRows = mockRows.filter((r) => r.kind !== 'accounts' || r.id === 'account_1');
  await renderRouter('app', { initialUrl: '/app-shortcuts' });
  expect(await screen.findByText('Needs 2+ wallets for Transfer')).toBeTruthy();
  expect(screen.getByText('Open Accounts')).toBeTruthy();
});

test('interactive 3D Vaulta icon highlights shortcut keycaps with haptic feedback', async () => {
  await renderRouter('app', { initialUrl: '/app-shortcuts' });
  expect(await screen.findByText('Long-press Vaulta icon')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Vaulta home icon preview'));
  expect(await screen.findByText('Tap any action')).toBeTruthy();
  expect(mockImpact).toHaveBeenCalled();
});

test('app-shortcuts renders cleanly with reduced motion enabled', async () => {
  jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
  await renderRouter('app', { initialUrl: '/app-shortcuts' });
  expect(await screen.findByText('Home Shortcuts')).toBeTruthy();
  expect(screen.getByText('+ Expense')).toBeTruthy();
});

test('quick-add opened from income shortcut selects Income and allows dismissing banner', async () => {
  await renderRouter('app', { initialUrl: '/quick-add?type=income&source=shortcut' });
  expect(await screen.findByText('Quick Income')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Income' }).props.accessibilityState.selected).toBe(
    true,
  );
  await fireEvent.press(screen.getByText('Dismiss'));
  expect(screen.queryByText('Quick Income')).toBeNull();
});

test('quick-add opened from transfer shortcut shows From and To selectors', async () => {
  await renderRouter('app', { initialUrl: '/quick-add?type=transfer&source=shortcut' });
  expect(await screen.findByText('Quick Transfer')).toBeTruthy();
  expect(screen.getByText('From')).toBeTruthy();
  expect(screen.getByText('To')).toBeTruthy();
});

test('signed-out shortcut deep link stays gated at Sign in', async () => {
  mockAccess = 'signedOut';
  await renderRouter('app', { initialUrl: '/quick-add?type=expense&source=shortcut' });
  expect(await screen.findByText('Sign in')).toBeTruthy();
  expect(screen.queryByText('Quick Expense')).toBeNull();
});

test('settings opens the app-shortcuts preview sheet', async () => {
  await renderRouter('app', { initialUrl: '/settings' });
  await fireEvent.press(await screen.findByText('Preview shortcuts'));
  expect(await screen.findByText('Home Shortcuts')).toBeTruthy();
});
