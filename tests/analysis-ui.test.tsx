import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { seeds } from '../src/services/model';

jest.mock('../src/services/env', () => ({ config: { success: true } }));
jest.mock('../src/services/firebase', () => ({ firebase: () => ({ signIn: jest.fn() }) }));

type SeedRow = { kind: string; id: string; data: Record<string, unknown> };
let mockRows: SeedRow[] = [];

jest.mock('../src/services/session', () => ({
  useFirebaseSession: () => ({
    access: 'active',
    erase: jest.fn(async () => {}),
    theme: 'dark',
    unlock: jest.fn(async () => {}),
    ledger: {
      online: true,
      save: jest.fn(),
      setTheme: jest.fn(),
      cache: {
        uid: 'alice',
        period: '2026-12',
        pendingIds: () => new Set<string>(),
        ready: true,
        list: (kind: string) => mockRows.filter((r) => r.kind === kind),
      },
      status: '',
      sync: jest.fn(),
    },
  }),
}));

beforeEach(() => {
  mockRows = [...(seeds(1) as unknown as SeedRow[])];
});

function seedAnalysisMonth() {
  mockRows.push(
    {
      kind: 'budgets',
      id: 'b_food',
      data: { categoryId: 'category_0', limitPaise: 50000, monthKey: '2026-12' },
    },
    {
      kind: 'transactions',
      id: 'inc_sal',
      data: {
        type: 'income',
        amountPaise: 500000,
        accountId: 'account_0',
        toAccountId: null,
        categoryId: 'category_8',
        note: 'Salary',
        occurredAt: '2026-12-01T10:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
    {
      kind: 'transactions',
      id: 'exp_food',
      data: {
        type: 'expense',
        amountPaise: 70000,
        accountId: 'account_2',
        toAccountId: null,
        categoryId: 'category_0',
        note: 'Dinner',
        occurredAt: '2026-12-05T13:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
    {
      kind: 'transactions',
      id: 'exp_snacks',
      data: {
        type: 'expense',
        amountPaise: 30000,
        accountId: 'account_2',
        toAccountId: null,
        categoryId: 'category_1',
        note: 'Coffee',
        occurredAt: '2026-12-07T10:00:00.000Z',
        monthKey: '2026-12',
        recurringId: null,
        deletedAt: null,
      },
    },
  );
}

describe('Upgraded Analysis 3D UI', () => {
  it('shows empty 3D prism state with quick Log entry CTA when month has no data', async () => {
    await renderRouter('app', { initialUrl: '/(tabs)/analysis' });
    expect(await screen.findByText('QUIET MONTH')).toBeTruthy();
    expect(screen.getByText('No data for 2026-12')).toBeTruthy();
    expect(screen.getByText('Log entry')).toBeTruthy();
  });

  it('renders single minimalist 3D stage, interactive donut inspection, flow 3D bars, and leaks', async () => {
    seedAnalysisMonth();
    await renderRouter('app', { initialUrl: '/(tabs)/analysis' });

    expect(await screen.findByText('EXPENSE OVERVIEW')).toBeTruthy();
    expect(screen.getByText('Food & Dining leads at 70% of spending')).toBeTruthy();
    expect(screen.getByText('1. Food & Dining')).toBeTruthy();
    expect(screen.getByText('2. Snacks & Tea')).toBeTruthy();
    expect(screen.getByText('EXPLORE')).toBeTruthy();

    // Tap the 3D donut to focus the top slice, then clear via "Show all"
    await fireEvent.press(
      screen.getByLabelText('Interactive 3D breakdown ring. Tap to inspect categories.'),
    );
    expect(await screen.findByText('Show all')).toBeTruthy();
    await fireEvent.press(screen.getByText('Show all'));
    expect(screen.queryByText('Show all')).toBeNull();

    // Switch to Expense Flow and verify 3D flow bar view
    await fireEvent.press(screen.getByText('Expense Flow'));
    expect(await screen.findByText('2 ACTIVE DAYS')).toBeTruthy();
    expect(screen.getByText('Peak day')).toBeTruthy();

    // Switch to Account Analysis
    await fireEvent.press(screen.getByText('Account Analysis'));
    expect(await screen.findByText('NET POSITIVE')).toBeTruthy();
    expect(screen.getByText('Net inflow')).toBeTruthy();
    expect(screen.getByText('Net outflow')).toBeTruthy();
  });
});
