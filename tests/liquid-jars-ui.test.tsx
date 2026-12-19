import { AppState } from 'react-native';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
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

let gyroListener: ((data: { x: number; y: number; z: number }) => void) | null = null;
const mockGyroRemove = jest.fn(() => {
  gyroListener = null;
});
const mockGyroAvailable = jest.fn(async () => true);
const mockGyroSetInterval = jest.fn();
const mockGyroAddListener = jest.fn((cb: (data: { x: number; y: number; z: number }) => void) => {
  gyroListener = cb;
  return { remove: mockGyroRemove };
});

jest.mock('expo-sensors', () => ({
  Gyroscope: {
    isAvailableAsync: () => mockGyroAvailable(),
    setUpdateInterval: (ms: number) => mockGyroSetInterval(ms),
    addListener: (cb: (data: { x: number; y: number; z: number }) => void) =>
      mockGyroAddListener(cb),
  },
}));

let mockSeq = 0;
let mockRows: { kind: string; id: string; data: Record<string, unknown> }[] = [];
const mockSave = jest.fn((kind: string, data: Record<string, unknown>, id?: string) => {
  const docId = id ?? 'goal_' + ++mockSeq;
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
  AppState.currentState = 'active';
  mockReduced = false;
  gyroListener = null;
  mockGyroAvailable.mockResolvedValue(true);
  jest.spyOn(Reanimated, 'useReducedMotion').mockImplementation(() => mockReduced);
  mockSeq = 0;
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: { kind: string; id: string; data: Record<string, unknown> }) => ({ ...r }));
});

afterEach(() => {
  jest.useRealTimers();
});

function seedGoalRows() {
  mockRows.push(
    {
      kind: 'goals',
      id: 'goal_emergency',
      data: {
        title: 'Emergency Fund',
        targetPaise: 500_000,
        savedPaise: 200_000,
        targetDate: null,
        color: 'emerald',
        icon: 'shield',
      },
    },
    {
      kind: 'goals',
      id: 'goal_gadget',
      data: {
        title: 'Gadget Fund',
        targetPaise: 100_000,
        savedPaise: 100_000,
        targetDate: null,
        color: 'champagne',
        icon: 'devices',
      },
    },
  );
}

describe('Gyroscope Liquid-Fill Savings Jars UI', () => {
  it('renders empty state with zero mocks and creates Emergency Fund starter jar', async () => {
    await renderRouter('app', { initialUrl: '/liquid-jars' });

    expect(await screen.findByText('No savings jars yet')).toBeTruthy();
    expect(screen.queryByText('Emergency Fund')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Emergency Fund · ₹50,000' }));

    expect(mockSave).toHaveBeenCalledWith(
      'goals',
      expect.objectContaining({
        title: 'Emergency Fund',
        targetPaise: 5_000_000,
        savedPaise: 0,
        color: 'emerald',
      }),
    );
    expect(mockNotification).toHaveBeenCalledWith('success');
  });

  it('renders minimalist single stage, switches jars, and pours via 3D keycaps', async () => {
    seedGoalRows();
    await renderRouter('app', { initialUrl: '/liquid-jars' });

    expect(
      await screen.findByRole('progressbar', { name: 'Emergency Fund, 40% saved' }),
    ).toBeTruthy();
    expect(screen.getByText('Emergency Fund · 40%')).toBeTruthy();
    expect(screen.getByText('2 jars · ₹3,000 saved')).toBeTruthy();

    // Switch to Gadget Fund via pill
    await fireEvent.press(screen.getByRole('button', { name: 'Gadget Fund' }));
    expect(mockSelection).toHaveBeenCalled();
    expect(
      screen.getByRole('progressbar', { name: 'Gadget Fund, 100% saved' }),
    ).toBeTruthy();
    expect(screen.getByText('Goal met')).toBeTruthy();

    // Switch back to Emergency Fund and tap +₹500 keycap
    await fireEvent.press(screen.getByRole('button', { name: 'Emergency Fund' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add ₹500 to Emergency Fund' }));

    expect(mockSave).toHaveBeenCalledWith(
      'goals',
      expect.objectContaining({
        title: 'Emergency Fund',
        savedPaise: 250_000,
      }),
      'goal_emergency',
    );
    expect(mockImpact).toHaveBeenCalledWith('light');
    expect(screen.getByText('Added ₹500 to Emergency Fund')).toBeTruthy();
  });

  it('fires success notification haptic when a contribution completes a jar', async () => {
    mockRows.push({
      kind: 'goals',
      id: 'goal_near',
      data: {
        title: 'Headphones',
        targetPaise: 100_000,
        savedPaise: 60_000,
        targetDate: null,
        color: 'cobalt',
        icon: 'savings',
      },
    });

    await renderRouter('app', { initialUrl: '/liquid-jars' });

    expect(await screen.findByText('Headphones · 60%')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add ₹500 to Headphones' }));
    expect(mockNotification).toHaveBeenCalledWith('success');
    expect(screen.getByText('Headphones reached 100% · Goal met')).toBeTruthy();
  });

  it('skips Gyroscope subscription when reduced motion is enabled', async () => {
    mockReduced = true;
    seedGoalRows();
    await renderRouter('app', { initialUrl: '/liquid-jars' });

    await waitFor(() => expect(screen.getByText('Reduced motion')).toBeTruthy());
    expect(mockGyroAvailable).not.toHaveBeenCalled();
    expect(mockGyroAddListener).not.toHaveBeenCalled();
  });

  it('shows inline error if saving a contribution fails', async () => {
    seedGoalRows();
    mockSave.mockImplementationOnce(() => {
      throw new Error('Write blocked');
    });

    await renderRouter('app', { initialUrl: '/liquid-jars' });

    expect(await screen.findByText('Emergency Fund · 40%')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add ₹500 to Emergency Fund' }));
    expect(screen.getByText('Could not update savings jar. Try again.')).toBeTruthy();
  });

  it('opens Savings jars from Budgets tab and supports theme selection in goal editor', async () => {
    await renderRouter('app', { initialUrl: '/budgets' });

    await fireEvent.press(await screen.findByRole('button', { name: 'Savings jars' }));
    expect(await screen.findByText('No savings jars yet')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Custom jar' }));
    expect(await screen.findByText('Liquid theme')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cobalt' }));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Laptop');
    await fireEvent.changeText(screen.getByLabelText('Target (₹)'), '80000');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(mockSave).toHaveBeenCalledWith(
      'goals',
      expect.objectContaining({
        title: 'Laptop',
        targetPaise: 8_000_000,
        color: 'cobalt',
      }),
      undefined,
    );
  });

  it('supports inline custom amount validation and pour on the stage', async () => {
    seedGoalRows();
    await renderRouter('app', { initialUrl: '/liquid-jars' });

    expect(await screen.findByText('Emergency Fund · 40%')).toBeTruthy();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Add custom amount to Emergency Fund' }),
    );
    expect(screen.getByLabelText('Custom amount (₹)')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Custom amount (₹)'), '0');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Pour custom amount into Emergency Fund' }),
    );
    expect(screen.getByText('Enter a positive rupee amount.')).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Custom amount (₹)'), '250');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Pour custom amount into Emergency Fund' }),
    );

    expect(mockSave).toHaveBeenCalledWith(
      'goals',
      expect.objectContaining({
        title: 'Emergency Fund',
        savedPaise: 225_000,
      }),
      'goal_emergency',
    );
    expect(screen.getByText('Added ₹250 to Emergency Fund')).toBeTruthy();
    expect(screen.queryByLabelText('Custom amount (₹)')).toBeNull();
  });

  it('subscribes to Gyroscope when available, reacts to events, and unsubscribes on unmount', async () => {
    seedGoalRows();
    const viewTree = await renderRouter('app', { initialUrl: '/liquid-jars' });

    await waitFor(() => expect(mockGyroAddListener).toHaveBeenCalled());
    expect(mockGyroSetInterval).toHaveBeenCalledWith(64);
    expect(screen.getByText('Gyro live')).toBeTruthy();

    act(() => {
      gyroListener?.({ x: 0.4, y: -0.6, z: 0.1 });
    });

    viewTree.unmount();
    expect(mockGyroRemove).toHaveBeenCalled();
  });
});
