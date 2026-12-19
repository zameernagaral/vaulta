import { render } from '@testing-library/react-native';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';
import { ImpulseLockAnimation, ImpulseSkipAnimation } from '../src/components/ImpulseVault3D';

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

test('Impulse vault screen shows empty state when no impulses exist', async () => {
  await renderRouter('app', { initialUrl: '/impulse-vault' });
  expect(await screen.findByText('Vault is clear')).toBeTruthy();
  expect(screen.getByText('Pause a tempted buy for 48h')).toBeTruthy();
});

test('Adding Sneakers for ₹4500 locks it for 48h and calls ledger.save', async () => {
  await renderRouter('app', { initialUrl: '/impulse-vault' });

  await fireEvent.press(await screen.findByText('Sneakers'));
  await fireEvent.changeText(screen.getByLabelText('Amount (₹)'), '4500');
  await fireEvent.press(screen.getByLabelText('Lock for 48h'));

  expect(mockSave).toHaveBeenCalledWith(
    'impulses',
    expect.objectContaining({
      title: 'Sneakers',
      amountPaise: 450000,
      status: 'cooling',
      goalId: null,
    }),
  );
  expect(mockNotify).toHaveBeenCalled();
  expect(await screen.findByText('Sneakers')).toBeTruthy();
});

test('Expired 48h impulse shows After skip jar preview, Skipped It, and moves exact ₹ with animation', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));

  mockRows.push({
    kind: 'goals',
    id: 'goal_1',
    data: {
      title: 'Emergency Fund',
      targetPaise: 1000000,
      savedPaise: 150000,
      targetDate: null,
      color: 'champagne',
      icon: 'savings',
    },
  });
  mockRows.push({
    kind: 'impulses',
    id: 'imp_1',
    data: {
      title: 'Gaming Mouse',
      amountPaise: 250000,
      note: 'Flash deal',
      categoryId: null,
      createdAt: '2026-12-15T10:00:00.000Z',
      expiresAt: '2026-12-17T10:00:00.000Z',
      status: 'cooling',
      goalId: null,
      resolvedAt: null,
      deletedAt: null,
    },
  });

  await renderRouter('app', { initialUrl: '/impulse-vault' });
  expect(await screen.findByText('48h complete · Ready to decide')).toBeTruthy();
  expect(screen.getByText('After skip: ₹4,000 of ₹10,000')).toBeTruthy();
  expect(screen.getByText('Skipped It')).toBeTruthy();

  await fireEvent.press(screen.getByText('Skipped It'));

  expect(mockSave).toHaveBeenCalledWith(
    'impulses',
    expect.objectContaining({
      status: 'skipped',
      goalId: 'goal_1',
      amountPaise: 250000,
    }),
    'imp_1',
  );
  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('+₹2,500 → Emergency Fund')).toBeTruthy();

  await act(async () => {
    jest.advanceTimersByTime(900);
  });
  expect(screen.queryByText('+₹2,500 → Emergency Fund')).toBeNull();
});

test('1-tap preset and ₹1,500 amount chip lock impulse and display ImpulseLockAnimation', async () => {
  jest.useFakeTimers();
  await renderRouter('app', { initialUrl: '/impulse-vault' });

  await fireEvent.press(await screen.findByText('Gadget'));
  await fireEvent.press(screen.getByLabelText('Set amount ₹1,500'));
  await fireEvent.press(screen.getByLabelText('Lock for 48h'));

  expect(mockSave).toHaveBeenCalledWith(
    'impulses',
    expect.objectContaining({
      title: 'Gadget',
      amountPaise: 150000,
      status: 'cooling',
    }),
  );
  expect(await screen.findByText('Locked Gadget · ₹1,500')).toBeTruthy();
  expect(screen.getByText('48h timer started')).toBeTruthy();

  await act(async () => {
    jest.advanceTimersByTime(750);
  });
  expect(screen.queryByText('48h timer started')).toBeNull();
});

test('ImpulseLockAnimation respects reduced motion and invokes onComplete', async () => {
  jest.useFakeTimers();
  mockReduced = true;
  const onComplete = jest.fn();

  const rendered = await render(
    <ImpulseLockAnimation title="Sneakers" amountPaise={450000} onComplete={onComplete} />,
  );

  expect(rendered.getByText('Locked Sneakers · ₹4,500')).toBeTruthy();
  expect(rendered.getByText('48h timer started')).toBeTruthy();
  expect(mockNotify).toHaveBeenCalledTimes(1);

  await act(async () => {
    jest.advanceTimersByTime(250);
  });
  expect(onComplete).toHaveBeenCalledTimes(1);
  await rendered.unmount();
});

test('Expired impulse with no Savings Goals shows Create savings jar CTA', async () => {
  mockRows.push({
    kind: 'impulses',
    id: 'imp_1',
    data: {
      title: 'Jacket',
      amountPaise: 300000,
      note: '',
      categoryId: null,
      createdAt: '2020-01-01T10:00:00.000Z',
      expiresAt: '2020-01-03T10:00:00.000Z',
      status: 'cooling',
      goalId: null,
      resolvedAt: null,
      deletedAt: null,
    },
  });

  await renderRouter('app', { initialUrl: '/impulse-vault' });
  expect(await screen.findByText('48h complete · Ready to decide')).toBeTruthy();
  expect(screen.getByText('Create savings jar')).toBeTruthy();
});

test('ImpulseSkipAnimation respects reduced motion and invokes onComplete', async () => {
  jest.useFakeTimers();
  mockReduced = true;
  const onComplete = jest.fn();

  const rendered = await render(
    <ImpulseSkipAnimation
      celebration={{
        amountPaise: 150000,
        goalTitle: 'Travel Jar',
        previousSavedPaise: 100000,
        newSavedPaise: 250000,
        targetPaise: 500000,
      }}
      onComplete={onComplete}
    />,
  );

  expect(rendered.getByText('+₹1,500 → Travel Jar')).toBeTruthy();
  expect(rendered.getByText('50%')).toBeTruthy();
  expect(mockNotify).toHaveBeenCalledTimes(1);

  await act(async () => {
    jest.advanceTimersByTime(250);
  });
  expect(onComplete).toHaveBeenCalledTimes(1);
  await rendered.unmount();
});

test('Records screen renders the Impulse vault entry card', async () => {
  await renderRouter('app', { initialUrl: '/(tabs)/records' });
  expect(screen.queryByText('Open vault')).toBeNull();
  await fireEvent.press(await screen.findByRole('button', { name: 'Tools & insights', expanded: false }));
  expect(await screen.findByText('Impulse vault')).toBeTruthy();
  expect(screen.getByText('Open vault')).toBeTruthy();
});

test('Minimalist Hick-law layout: 3D vault wheel, focused composer, History tab, and progressive disclosure', async () => {
  mockRows.push({
    kind: 'goals',
    id: 'goal_1',
    data: {
      title: 'Emergency Fund',
      targetPaise: 1000000,
      savedPaise: 150000,
      targetDate: null,
      color: 'champagne',
      icon: 'savings',
    },
  });
  mockRows.push({
    kind: 'impulses',
    id: 'imp_win',
    data: {
      title: 'Watch',
      amountPaise: 300000,
      note: '',
      categoryId: null,
      createdAt: '2026-12-10T10:00:00.000Z',
      expiresAt: '2026-12-12T10:00:00.000Z',
      status: 'skipped',
      goalId: 'goal_1',
      resolvedAt: '2026-12-12T12:00:00.000Z',
      deletedAt: null,
    },
  });

  await renderRouter('app', { initialUrl: '/impulse-vault' });

  // Interactive 3D vault door wheel spin
  const wheel = await screen.findByLabelText('Spin 3D vault wheel');
  await fireEvent.press(wheel);

  // Switch to History tab via 2-option segmented control & see 3D coin stack banner
  await fireEvent.press(screen.getByText('History (1)'));
  expect(await screen.findByText('1 impulse buy skipped')).toBeTruthy();
  expect(screen.getByText('₹3,000 moved to your savings jars')).toBeTruthy();

  // Progressive disclosure: Remove is hidden until card options menu is tapped
  expect(screen.queryByText('Remove')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Options for Watch'));
  expect(await screen.findByText('Remove')).toBeTruthy();

  // Open focused composer via single thumb-zone CTA
  await fireEvent.press(screen.getByLabelText('Lock temptation'));
  await fireEvent.press(screen.getByLabelText('Set amount ₹1,500'));
  expect(await screen.findByText(/Locks ₹1,500 until/)).toBeTruthy();

  // Collapsible optional note toggle
  expect(screen.queryByLabelText('Note (optional)')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Add optional note or category'));
  expect(await screen.findByLabelText('Note (optional)')).toBeTruthy();
});
