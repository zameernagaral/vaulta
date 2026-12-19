import { render } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';
import {
  AnimatedCashflowBar,
  RecordsEmptyVault3D,
  SearchLens3D,
  TransactionBadge3D,
} from '../src/components/RecordsModels3D';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockSelectMonth = jest.fn();
const mockSelection = jest.fn(async () => {});
const mockImpact = jest.fn(async () => {});
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
  impactAsync: () => mockImpact(),
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: () => mockSelection(),
}));

let mockReduced = false;
let mockSeq = 0;
let mockRows: { kind: string; id: string; data: Record<string, unknown> }[] = [];
const mockList = jest.fn((kind: string) => mockRows.filter(row => row.kind === kind));
const mockTransactionsFor = jest.fn(() => []);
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
      selectMonth: mockSelectMonth,
      save: mockSave,
      setTheme: jest.fn(),
      cache: {
        uid: 'alice',
        period: '2026-12',
        pendingIds: () => new Set(),
        ready: true,
        list: mockList,
        transactionsFor: mockTransactionsFor,
      },
      status: '',
      sync: jest.fn(),
    },
  }),
}));

function seedEntries() {
  mockRows.push(
    {
      kind: 'transactions',
      id: 'tx_exp_1',
      data: {
        type: 'expense',
        amountPaise: 45000,
        accountId: 'account_0',
        categoryId: 'category_0',
        note: 'Filter coffee',
        occurredAt: '2026-12-18T10:30:00.000Z',
        monthKey: '2026-12',
        deletedAt: null,
      },
    },
    {
      kind: 'transactions',
      id: 'tx_inc_1',
      data: {
        type: 'income',
        amountPaise: 250000,
        accountId: 'account_1',
        categoryId: 'category_6',
        note: 'Freelance payout',
        occurredAt: '2026-12-18T09:30:00.000Z',
        monthKey: '2026-12',
        deletedAt: null,
      },
    },
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockReduced = false;
  jest.spyOn(Reanimated, 'useReducedMotion').mockImplementation(() => mockReduced);
  mockSeq = 0;
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: { kind: string; id: string; data: Record<string, unknown> }) => ({ ...r }));
});

test('Records renders 3D Ledger Hero, spins on tap with haptic, and filters by transaction type', async () => {
  seedEntries();
  await renderRouter('app', { initialUrl: '/(tabs)/records' });

  // 3D hero stage spins on tap
  const hero3D = await screen.findByLabelText('Spin 3D ledger model');
  await fireEvent.press(hero3D);
  expect(mockImpact).toHaveBeenCalledTimes(1);

  expect(screen.queryByText('Transfer')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Filter entries, all'));
  expect(screen.getByText('All')).toBeTruthy();
  expect(screen.getByText('Expense')).toBeTruthy();
  expect(screen.getByText('Income')).toBeTruthy();
  expect(screen.getByText(/Filter coffee/)).toBeTruthy();
  expect(screen.getByText(/Freelance payout/)).toBeTruthy();

  await fireEvent.press(screen.getByText('Expense'));
  expect(screen.getByText(/Filter coffee/)).toBeTruthy();
  expect(screen.queryByText(/Freelance payout/)).toBeNull();

  // Filter to empty type shows friendly reset CTA
  expect(screen.queryByText('Transfer')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Filter entries, expense'));
  await fireEvent.press(screen.getByText('Transfer'));
  expect(await screen.findByText('No matching entries')).toBeTruthy();
  await fireEvent.press(screen.getByText('Show all'));
  expect(await screen.findByText(/Freelance payout/)).toBeTruthy();
});

test('Month navigation opens on demand and handles the year boundary', async () => {
  await renderRouter('app', { initialUrl: '/records' });
  const month = await screen.findByLabelText('Change month, December 2026');
  expect(screen.queryByLabelText('Next month')).toBeNull();
  await fireEvent.press(month);
  await fireEvent.press(screen.getByLabelText('Next month'));
  expect(mockSelectMonth).toHaveBeenCalledWith('2027-01');
  await fireEvent.press(screen.getByLabelText('Previous month'));
  expect(mockSelectMonth).toHaveBeenCalledWith('2026-11');
  await fireEvent.press(month);
  expect(screen.queryByLabelText('Previous month')).toBeNull();
});

test('Tapping a transaction row expands inline Edit/Delete actions instead of blocking Alert', async () => {
  seedEntries();
  await renderRouter('app', { initialUrl: '/(tabs)/records' });

  const coffeeRow = await screen.findByText(/Filter coffee/);
  expect(screen.queryByText('Edit')).toBeNull();

  await fireEvent.press(coffeeRow);
  expect(await screen.findByText('Edit')).toBeTruthy();
  expect(screen.getByText('Delete')).toBeTruthy();
});

test('Search modal toggles collapsible More filters and shows live match summary', async () => {
  seedEntries();
  await renderRouter('app', { initialUrl: '/search' });

  expect(await screen.findByText('2 matches')).toBeTruthy();
  expect(screen.queryByLabelText('From (YYYY-MM-DD)')).toBeNull();

  await fireEvent.press(screen.getByText('More filters'));
  expect(await screen.findByLabelText('From (YYYY-MM-DD)')).toBeTruthy();
  expect(screen.getByLabelText('To (YYYY-MM-DD)')).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Search 2026-12'), 'coffee');
  expect(await screen.findByText('1 match')).toBeTruthy();
});

test('Records 3D primitives render cleanly with reduced motion enabled', async () => {
  mockReduced = true;
  const badge = await render(<TransactionBadge3D kind="income" />);
  await badge.unmount();

  const bar = await render(<AnimatedCashflowBar income={250000} expense={45000} />);
  await bar.unmount();

  const emptyVault = await render(<RecordsEmptyVault3D />);
  await emptyVault.unmount();

  const lens = await render(<SearchLens3D />);
  await lens.unmount();
});

test('Records defers insight reads until expanded and skips monthly recap history', async () => {
  await renderRouter('app', { initialUrl: '/records' });
  expect(mockList).toHaveBeenCalledWith('transactions');
  expect(mockList).not.toHaveBeenCalledWith('ious');
  expect(mockList).not.toHaveBeenCalledWith('impulses');
  await fireEvent.press(screen.getByLabelText('Tools & insights'));
  expect(mockList).toHaveBeenCalledWith('ious');
  expect(mockList).toHaveBeenCalledWith('impulses');
  expect(mockTransactionsFor).not.toHaveBeenCalled();
});
