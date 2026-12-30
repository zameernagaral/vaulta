import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { render } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Reanimated from 'react-native-reanimated';
import {
  UpiErrorOrb3D,
  UpiPrism3D,
  UpiProviderBadge3D,
  UpiSavedSeal3D,
} from '../src/components/UpiQuickFill3D';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

const mockNotify = jest.fn(async () => {});
jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  notificationAsync: () => mockNotify(),
  selectionAsync: jest.fn(async () => {}),
}));

let mockReduced = false;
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
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue('');
  mockSeq = 0;
  mockRows = require('../src/services/model')
    .seeds(1)
    .map((r: { kind: string; id: string; data: Record<string, unknown> }) => ({ ...r }));
});

test('/upi-quick-fill reads GPay clipboard snippet on tap and fills Quick Entry with haptics', async () => {
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue('Paid ₹180 to Chai Point via Google Pay');

  await renderRouter('app', { initialUrl: '/upi-quick-fill' });
  await fireEvent.press(await screen.findByText('Paste clipboard'));

  expect(await screen.findByText('GPay · Expense')).toBeTruthy();
  expect(screen.getByLabelText('₹180')).toBeTruthy();
  expect(screen.getByText('Chai Point · GPay')).toBeTruthy();
  expect(screen.getByText(/Snacks & Tea/)).toBeTruthy();

  await fireEvent.press(screen.getByText('✓ Fill Quick Entry'));

  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(Haptics.NotificationFeedbackType.Success).toBe('success');
  expect(await screen.findByText('Quick Entry')).toBeTruthy();
  expect(screen.getByDisplayValue('180')).toBeTruthy();
  expect(screen.getByDisplayValue('Chai Point · GPay')).toBeTruthy();
});

test('/upi-quick-fill shows empty state when clipboard is empty and error state for non-UPI text', async () => {
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue('');

  await renderRouter('app', { initialUrl: '/upi-quick-fill' });

  expect(await screen.findByText('Ready for a UPI snippet')).toBeTruthy();

  await fireEvent.press(screen.getByText('Paste clipboard'));
  expect(
    await screen.findByText('Clipboard is empty. Copy a GPay, PhonePe, or Paytm snippet first.'),
  ).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('UPI payment snippet'), 'OTP is 482910');
  expect(
    await screen.findByText(
      'Couldn’t find a UPI amount. Copy a GPay, PhonePe, or Paytm payment snippet with ₹ or Rs.',
    ),
  ).toBeTruthy();
  expect(screen.getByText('Open blank Quick Entry')).toBeTruthy();
});

test('/quick-add shows Paytm clipboard banner after tapping Check clipboard, applies fields, and saves exact transaction', async () => {
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue(
    'Paid Rs. 620 at Blinkit using Paytm UPI Lite',
  );

  await renderRouter('app', { initialUrl: '/quick-add' });
  await fireEvent.press(await screen.findByText('Entry options'));
  await fireEvent.press(await screen.findByText('Check clipboard'));

  expect(await screen.findByText('UPI detected · Paytm')).toBeTruthy();
  expect(screen.getByText(/₹620 · Blinkit · Groceries/)).toBeTruthy();

  await fireEvent.press(screen.getByText('Apply'));

  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('UPI detected · Paytm')).toBeNull();
  expect(screen.getByDisplayValue('620')).toBeTruthy();
  expect(screen.getByDisplayValue('Blinkit · Paytm')).toBeTruthy();

  await fireEvent.press(screen.getByText('✓ Save'));

  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'expense',
      amountPaise: 62000,
      accountId: 'account_2',
      categoryId: 'category_2',
      note: 'Blinkit · Paytm',
    }),
    undefined,
  );
  expect(await screen.findByText('Saved')).toBeTruthy();
});

test('/upi-quick-fill prompts to name opaque UPI IDs and carries Expense + formatted note to Quick Entry', async () => {
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue(
    'A/C X1234 debited by Rs 85 trf to 9876543210@ybl Refno 998877',
  );

  await renderRouter('app', { initialUrl: '/upi-quick-fill' });
  await fireEvent.press(await screen.findByText('Paste clipboard'));

  expect(await screen.findByText('UPI · Expense')).toBeTruthy();
  expect(
    screen.getByText('Only UPI ID found (9876543210@ybl) — name it once to remember next time'),
  ).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Person / Merchant name'), 'Chai Wala');
  expect(screen.getByText('Chai Wala (9876543210@ybl) · UPI')).toBeTruthy();

  await fireEvent.press(screen.getByText('✓ Fill Quick Entry'));

  expect(await screen.findByText('Quick Entry')).toBeTruthy();
  expect(screen.getByDisplayValue('85')).toBeTruthy();
  expect(screen.getByDisplayValue('Chai Wala (9876543210@ybl) · UPI')).toBeTruthy();
});

test('/upi-quick-fill allows 1-tap category and account override before filling Quick Entry', async () => {
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue(
    'Paid ₹180 to Chai Point via Google Pay',
  );

  await renderRouter('app', { initialUrl: '/upi-quick-fill' });
  await fireEvent.press(await screen.findByText('Paste clipboard'));

  expect(await screen.findByText('GPay · Expense')).toBeTruthy();
  await fireEvent.press(screen.getByText('Adjust'));
  await fireEvent.press(screen.getByText('Groceries'));
  await fireEvent.press(screen.getByText('Cash'));
  await fireEvent.press(screen.getByText('✓ Fill Quick Entry'));

  expect(await screen.findByText('Quick Entry')).toBeTruthy();
  await fireEvent.press(screen.getByText('✓ Save'));

  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'expense',
      amountPaise: 18000,
      accountId: 'account_0',
      categoryId: 'category_2',
      note: 'Chai Point · GPay',
    }),
    undefined,
  );
});

test('UpiPrism3D renders active and inactive 3D models cleanly with reduced motion', async () => {
  mockReduced = true;
  const activeView = await render(<UpiPrism3D size={56} active animate />);
  await activeView.unmount();

  const inactiveView = await render(<UpiPrism3D size={36} active={false} animate />);
  await inactiveView.unmount();
});

test('/upi-quick-fill supports 1-tap Save now with 3D saved seal and Paste another reset', async () => {
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue('Paid ₹180 to Chai Point via Google Pay');

  await renderRouter('app', { initialUrl: '/upi-quick-fill' });
  await fireEvent.press(await screen.findByText('Paste clipboard'));

  expect(await screen.findByText('GPay · Expense')).toBeTruthy();

  await fireEvent.press(screen.getByText('✓ Save ₹180'));

  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'expense',
      amountPaise: 18000,
      note: 'Chai Point · GPay',
    }),
  );
  expect(await screen.findByText('Saved to ledger')).toBeTruthy();
  expect(screen.getByLabelText('₹180')).toBeTruthy();

  await fireEvent.press(screen.getByText('Paste another'));
  expect(await screen.findByText('Ready for a UPI snippet')).toBeTruthy();
});

test('/upi-quick-fill collapses details behind Adjust and toggles Hide details', async () => {
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue('Paid ₹180 to Chai Point via Google Pay');

  await renderRouter('app', { initialUrl: '/upi-quick-fill' });
  await fireEvent.press(await screen.findByText('Paste clipboard'));

  expect(await screen.findByText('GPay · Expense')).toBeTruthy();
  expect(screen.queryByLabelText('UPI payment snippet')).toBeNull();

  await fireEvent.press(screen.getByText('Adjust'));
  expect(await screen.findByLabelText('UPI payment snippet')).toBeTruthy();

  await fireEvent.press(screen.getByText('Hide details'));
  expect(screen.queryByLabelText('UPI payment snippet')).toBeNull();
});

test('new 3D UPI models (ProviderBadge, ErrorOrb, SavedSeal) render cleanly with reduced motion', async () => {
  mockReduced = true;
  for (const provider of ['GPay', 'PhonePe', 'Paytm', 'Amazon Pay', 'BHIM', 'UPI'] as const) {
    const view = await render(<UpiProviderBadge3D provider={provider} size={40} animate />);
    await view.unmount();
  }
  const errView = await render(<UpiErrorOrb3D message="No UPI amount" />);
  expect(errView.getByText('No UPI amount')).toBeTruthy();
  await errView.unmount();

  const sealView = await render(
    <UpiSavedSeal3D
      amountLabel="₹180"
      summary="Chai Point · GPay"
      onPasteAnother={jest.fn()}
      onDone={jest.fn()}
    />,
  );
  expect(sealView.getByText('Saved to ledger')).toBeTruthy();
  await sealView.unmount();
});

test('/quick-add opened with pre-filled UPI params saves in 1 tap', async () => {
  await renderRouter('app', {
    initialUrl:
      '/quick-add?upiType=expense&upiAmount=349.5&upiNote=Swiggy+%C2%B7+PhonePe&upiCategory=category_0&upiAccount=account_2',
  });

  expect(await screen.findByDisplayValue('349.5')).toBeTruthy();
  expect(screen.getByDisplayValue('Swiggy · PhonePe')).toBeTruthy();

  await fireEvent.press(screen.getByText('✓ Save'));

  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'expense',
      amountPaise: 34950,
      accountId: 'account_2',
      categoryId: 'category_0',
      note: 'Swiggy · PhonePe',
    }),
    undefined,
  );
  expect(await screen.findByText('Saved')).toBeTruthy();
});

test('/upi-quick-fill prompts to name opaque UPI IDs and carries Expense + formatted note to Quick Entry', async () => {
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue(
    'A/C X1234 debited by Rs 85 trf to 9876543210@ybl Refno 998877',
  );

  await renderRouter('app', { initialUrl: '/upi-quick-fill' });
  await fireEvent.press(await screen.findByText('Paste clipboard'));

  expect(await screen.findByText('UPI · Expense')).toBeTruthy();
  expect(
    screen.getByText('Only UPI ID found (9876543210@ybl) — name it once to remember next time'),
  ).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Person / Merchant name'), 'Chai Wala');
  expect(screen.getByText('Chai Wala (9876543210@ybl) · UPI')).toBeTruthy();

  await fireEvent.press(screen.getByText('✓ Fill Quick Entry'));

  expect(await screen.findByText('Quick Entry')).toBeTruthy();
  expect(screen.getByDisplayValue('85')).toBeTruthy();
  expect(screen.getByDisplayValue('Chai Wala (9876543210@ybl) · UPI')).toBeTruthy();
});

test('/upi-quick-fill allows 1-tap category and account override before filling Quick Entry', async () => {
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue(
    'Paid ₹180 to Chai Point via Google Pay',
  );

  await renderRouter('app', { initialUrl: '/upi-quick-fill' });
  await fireEvent.press(await screen.findByText('Paste clipboard'));

  expect(await screen.findByText('GPay · Expense')).toBeTruthy();
  await fireEvent.press(screen.getByText('Adjust'));
  await fireEvent.press(screen.getByText('Groceries'));
  await fireEvent.press(screen.getByText('Cash'));
  await fireEvent.press(screen.getByText('✓ Fill Quick Entry'));

  expect(await screen.findByText('Quick Entry')).toBeTruthy();
  await fireEvent.press(screen.getByText('✓ Save'));

  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'expense',
      amountPaise: 18000,
      accountId: 'account_0',
      categoryId: 'category_2',
      note: 'Chai Point · GPay',
    }),
    undefined,
  );
});

test('UpiPrism3D renders active and inactive 3D models cleanly with reduced motion', async () => {
  mockReduced = true;
  const activeView = await render(<UpiPrism3D size={56} active animate />);
  await activeView.unmount();

  const inactiveView = await render(<UpiPrism3D size={36} active={false} animate />);
  await inactiveView.unmount();
});

test('/upi-quick-fill supports 1-tap Save now with 3D saved seal and Paste another reset', async () => {
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue('Paid ₹180 to Chai Point via Google Pay');

  await renderRouter('app', { initialUrl: '/upi-quick-fill' });
  await fireEvent.press(await screen.findByText('Paste clipboard'));

  expect(await screen.findByText('GPay · Expense')).toBeTruthy();

  await fireEvent.press(screen.getByText('✓ Save ₹180'));

  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(
    'transactions',
    expect.objectContaining({
      type: 'expense',
      amountPaise: 18000,
      note: 'Chai Point · GPay',
    }),
  );
  expect(await screen.findByText('Saved to ledger')).toBeTruthy();
  expect(screen.getByLabelText('₹180')).toBeTruthy();

  await fireEvent.press(screen.getByText('Paste another'));
  expect(await screen.findByText('Ready for a UPI snippet')).toBeTruthy();
});

test('/upi-quick-fill collapses details behind Adjust and toggles Hide details', async () => {
  (Clipboard.getStringAsync as jest.Mock).mockResolvedValue('Paid ₹180 to Chai Point via Google Pay');

  await renderRouter('app', { initialUrl: '/upi-quick-fill' });
  await fireEvent.press(await screen.findByText('Paste clipboard'));

  expect(await screen.findByText('GPay · Expense')).toBeTruthy();
  expect(screen.queryByLabelText('UPI payment snippet')).toBeNull();

  await fireEvent.press(screen.getByText('Adjust'));
  expect(await screen.findByLabelText('UPI payment snippet')).toBeTruthy();

  await fireEvent.press(screen.getByText('Hide details'));
  expect(screen.queryByLabelText('UPI payment snippet')).toBeNull();
});

test('new 3D UPI models (ProviderBadge, ErrorOrb, SavedSeal) render cleanly with reduced motion', async () => {
  mockReduced = true;
  for (const provider of ['GPay', 'PhonePe', 'Paytm', 'Amazon Pay', 'BHIM', 'UPI'] as const) {
    const view = await render(<UpiProviderBadge3D provider={provider} size={40} animate />);
    await view.unmount();
  }
  const errView = await render(<UpiErrorOrb3D message="No UPI amount" />);
  expect(errView.getByText('No UPI amount')).toBeTruthy();
  await errView.unmount();

  const sealView = await render(
    <UpiSavedSeal3D
      amountLabel="₹180"
      summary="Chai Point · GPay"
      onPasteAnother={jest.fn()}
      onDone={jest.fn()}
    />,
  );
  expect(sealView.getByText('Saved to ledger')).toBeTruthy();
  await sealView.unmount();
});
