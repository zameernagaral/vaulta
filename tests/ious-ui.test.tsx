import { render } from '@testing-library/react-native';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';
import { IouSettleAnimation } from '../src/components/IouSettleAnimation';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockNotify = jest.fn(async () => {});
let mockReduced = false;
jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  notificationAsync: () => mockNotify(),
  selectionAsync: jest.fn(async () => {}),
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

test('Quick Entry ₹600 ÷4 creates ₹150 expense and 3 separate pending IOUs', async () => {
  await renderRouter('app', { initialUrl: '/quick-add?split=1' });

  await fireEvent.changeText(await screen.findByLabelText('Amount (₹)'), '600');
  await fireEvent.press(screen.getByText('UPI Lite'));
  await fireEvent.press(screen.getByText('Food & Dining'));
  await fireEvent.press(screen.getByText('÷4'));

  expect(screen.getAllByDisplayValue('150')).toHaveLength(4);
  await fireEvent.changeText(screen.getByLabelText('Person 1'), 'Rohan');
  await fireEvent.changeText(screen.getByLabelText('Person 2'), 'Priya');
  await fireEvent.changeText(screen.getByLabelText('Person 3'), 'Kabir');

  expect(screen.getByText(/Your Food & Dining budget: ₹150 · Pending IOUs: 3 people \(₹450\)/)).toBeTruthy();

  await fireEvent.press(screen.getByText('✓ Save'));
  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'expense',
      amountPaise: 15000,
      accountId: 'account_2',
      categoryId: 'category_0',
    }),
  );
  for (const name of ['Rohan', 'Priya', 'Kabir']) {
    expect(mockSave).toHaveBeenCalledWith(
      'ious',
      expect.objectContaining({
        person: name,
        totalPaise: 60000,
        mySharePaise: 15000,
        owedPaise: 15000,
        status: 'pending',
      }),
    );
  }
});

test('Who owes me screen shows empty state when no pending IOUs exist', async () => {
  await renderRouter('app', { initialUrl: '/ious' });
  expect(await screen.findByText('All square')).toBeTruthy();
});

test('Who owes me screen settles a pending IOU with animation and haptic', async () => {
  mockRows.push({
    kind: 'ious',
    id: 'iou_1',
    data: {
      person: 'Friends',
      note: 'Group meal',
      totalPaise: 60000,
      mySharePaise: 20000,
      owedPaise: 40000,
      accountId: 'account_2',
      categoryId: 'category_0',
      transactionId: 'tx_1',
      status: 'pending',
      settledAccountId: null,
      settledAt: null,
      createdAt: '2026-12-18T12:00:00.000Z',
      deletedAt: null,
    },
  });

  await renderRouter('app', { initialUrl: '/ious' });
  expect(await screen.findByText('Friends')).toBeTruthy();
  expect(screen.getByText(/Paid ₹600 \(yours ₹200\) · UPI Lite/)).toBeTruthy();

  await fireEvent.press(screen.getByText('✓ Settled'));
  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(
    'ious',
    expect.objectContaining({
      status: 'settled',
      settledAccountId: 'account_2',
    }),
    'iou_1',
  );
  expect(await screen.findByText('+₹400 → UPI Lite')).toBeTruthy();

  await act(async () => {
    jest.advanceTimersByTime(650);
  });
  expect(screen.queryByText('+₹400 → UPI Lite')).toBeNull();
  expect(screen.getByText('1 of 1 settled')).toBeTruthy();
});

test('Quick Entry + Add person and Split equally divides ₹1,000 across 5 people', async () => {
  await renderRouter('app', { initialUrl: '/quick-add?split=1' });

  await fireEvent.changeText(await screen.findByLabelText('Amount (₹)'), '1000');
  await fireEvent.press(screen.getByText('÷4'));
  await fireEvent.press(screen.getByText('+ Add person'));
  await fireEvent.press(screen.getByText('Split equally'));

  expect(screen.getAllByDisplayValue('200')).toHaveLength(5);
  expect(screen.getByLabelText('Person 4')).toBeTruthy();
});

test('IouSettleAnimation respects reduced motion and cleans up on unmount', async () => {
  jest.useFakeTimers();
  mockReduced = true;
  const onComplete = jest.fn();
  const view = await render(
    <IouSettleAnimation amount="₹400" accountName="Cash" onComplete={onComplete} />,
  );

  expect(view.getByText('+₹400 → Cash')).toBeTruthy();
  expect(mockNotify).toHaveBeenCalledTimes(1);
  await act(async () => {
    jest.advanceTimersByTime(250);
  });
  expect(onComplete).toHaveBeenCalledTimes(1);
  await view.unmount();
});
