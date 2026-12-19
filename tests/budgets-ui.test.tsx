import { render } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';
import {
  AnimatedBudgetMeter,
  BudgetEmptyVault3D,
  BudgetEnvelope3D,
  BudgetVaultDial3D,
} from '../src/components/BudgetModels3D';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockSelection = jest.fn(async () => {});
const mockNotify = jest.fn(async () => {});
jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  notificationAsync: () => mockNotify(),
  selectionAsync: () => mockSelection(),
}));

const mockSave = jest.fn();
const mockPreviousBudgets = jest.fn(async (_period?: string) => []);
let mockReduced = false;
let mockRows: { kind: string; id: string; data: Record<string, unknown> }[] = [];

jest.mock('../src/services/session', () => ({
  useFirebaseSession: () => ({
    access: 'active',
    theme: 'automatic',
    unlock: jest.fn(async () => {}),
    ledger: {
      online: true,
      save: (...args: unknown[]) => mockSave(...args),
      previousBudgets: (period: string) => mockPreviousBudgets(period),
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
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: { kind: string; id: string; data: Record<string, unknown> }) => ({ ...r }));
});

describe('Budget 3D models', () => {
  test('renders 3D dial, envelope, empty vault, and meter in standard and reduced motion', async () => {
    for (const reduced of [false, true]) {
      mockReduced = reduced;
      const tree = await render(
        <>
          <BudgetVaultDial3D usedPct={62} health="healthy" animate />
          <BudgetEnvelope3D usedPct={88} health="near" animate />
          <BudgetEmptyVault3D />
          <AnimatedBudgetMeter usedPct={100} health="over" />
        </>,
      );
      expect(tree.toJSON()).toBeTruthy();
      await tree.unmount();
    }
  });
});

describe('BudgetsHub UI', () => {
  test('renders empty 3D vault state and morphs single stage on category tap for 1-tap preset', async () => {
    await renderRouter('app', { initialUrl: '/budgets' });

    expect(await screen.findByText('No budgets set')).toBeTruthy();
    expect(screen.getByText('Copy previous budgets')).toBeTruthy();

    // Tap first category row to morph the single stage into that category
    const firstRow = screen.getAllByRole('button', { name: /Select .* budget/i })[0];
    await fireEvent.press(firstRow);

    const presetBtn = await screen.findByRole('button', { name: /Set .* budget to ₹1,000/i });
    await fireEvent.press(presetBtn);

    expect(mockSave).toHaveBeenCalledWith(
      'budgets',
      expect.objectContaining({
        monthKey: '2026-12',
        limitPaise: 100_000,
      }),
      expect.stringContaining('2026-12_'),
    );
  });

  test('renders minimalist 3D hero dial, morphs to category stage for +₹500 adjust, activity & editor', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));

    mockRows.push(
      {
        kind: 'budgets',
        id: '2026-12_category_0',
        data: { monthKey: '2026-12', categoryId: 'category_0', limitPaise: 500_000 },
      },
      {
        kind: 'transactions',
        id: 'tx_food_1',
        data: {
          type: 'expense',
          amountPaise: 420_000,
          accountId: 'account_0',
          categoryId: 'category_0',
          note: 'Lunch thali',
          occurredAt: '2026-12-14T12:00:00.000Z',
          deletedAt: null,
        },
      },
    );

    await renderRouter('app', { initialUrl: '/budgets' });

    expect(await screen.findByText('Left to spend')).toBeTruthy();
    expect(screen.getByText(/Alerts \(1\)/)).toBeTruthy();

    // Tap the budgeted category row to focus it in the single 3D stage
    const firstRow = screen.getAllByRole('button', { name: /Select .* budget/i })[0];
    await fireEvent.press(firstRow);

    // Quick +₹500 inline adjustment on focused stage
    await fireEvent.press(await screen.findByRole('button', { name: /Increase .* limit by ₹500/i }));
    expect(mockSave).toHaveBeenCalledWith(
      'budgets',
      { monthKey: '2026-12', categoryId: 'category_0', limitPaise: 550_000 },
      '2026-12_category_0',
    );

    // Toggle recent activity drawer
    await fireEvent.press(screen.getByRole('button', { name: /Toggle recent activity/i }));
    expect(screen.getByText('Lunch thali')).toBeTruthy();

    // Return to overview via ← Overview
    await fireEvent.press(screen.getByRole('button', { name: 'Back to month overview' }));
    expect(await screen.findByText('Left to spend')).toBeTruthy();

    // Re-select and open budget editor to verify quick presets
    await fireEvent.press(screen.getAllByRole('button', { name: /Select .* budget/i })[0]);
    await fireEvent.press(await screen.findByRole('button', { name: /Edit .* budget/i }));
    expect(await screen.findByText('Quick presets')).toBeTruthy();

    jest.useRealTimers();
  });
});
