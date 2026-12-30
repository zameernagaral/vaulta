import {
  applyImportForActiveMonth,
  previewCsvImport,
  previewJsonBackup,
} from '../src/services/importer';
import type { Ledger } from '../src/services/ledger';

test('previewCsvImport parses Vaulta and MyMoney CSV exports accurately', () => {
  const csv = [
    '"Date","Time","Type","Amount (INR)","Account","To account","Category","Note"',
    '"2026-12-18","14:30","Expense","-250.50","UPI Lite","","Food","Lunch #office"',
    '"2026-12-19","09:00","Income","5000.00","Bank","","Salary","Bonus"',
  ].join('\r\n');

  const preview = previewCsvImport(
    csv,
    [
      { id: 'acc_upi', name: 'UPI Lite' },
      { id: 'acc_bank', name: 'Bank' },
    ],
    [
      { id: 'cat_food', name: 'Food', kind: 'expense' },
      { id: 'cat_sal', name: 'Salary', kind: 'income' },
    ],
  );

  expect(preview.entries).toHaveLength(2);
  expect(preview.entries[0].data.amountPaise).toBe(25050);
  expect(preview.entries[0].data.accountId).toBe('acc_upi');
  expect(preview.entries[0].data.categoryId).toBe('cat_food');
  expect(preview.entries[1].data.type).toBe('income');
});

test('previewJsonBackup validates schemaVersion and applyImportForActiveMonth deduplicates', () => {
  const json = JSON.stringify({
    schemaVersion: 1,
    transactions: [
      {
        id: 'tx_1',
        data: {
          type: 'expense',
          amountPaise: 12000,
          monthKey: '2026-12',
          occurredAt: '2026-12-10T10:00:00.000Z',
          note: 'Coffee',
          accountId: 'acc_1',
          toAccountId: null,
          categoryId: 'cat_1',
          recurringId: null,
          deletedAt: null,
        },
      },
    ],
  });

  const preview = previewJsonBackup(json);
  expect(preview.entries).toHaveLength(1);

  const save = jest.fn();
  const ledger = {
    cache: {
      period: '2026-12',
      list: (kind: string) =>
        kind === 'accounts'
          ? [{ id: 'acc_1', revision: 'r1', data: { name: 'Bank', type: 'bank', openingBalance: 0, balance: 0, accentTheme: 'a', sortOrder: 0, isArchived: false } }]
          : kind === 'categories'
            ? [{ id: 'cat_1', revision: 'r1', data: { name: 'Food', kind: 'expense', icon: 'u', color: '#fff', usageCount: 0, isSystem: true } }]
            : [],
      findTransaction: () => undefined,
    },
    save,
  } as unknown as Pick<Ledger, 'cache' | 'save'>;

  const first = applyImportForActiveMonth(ledger, preview);
  expect(first).toEqual({ imported: 1, skipped: 0 });
  expect(save).toHaveBeenCalledTimes(1);

  const missingRefLedger = {
    cache: { period: '2026-12', list: () => [], findTransaction: () => undefined },
    save: jest.fn(),
  } as unknown as Pick<Ledger, 'cache' | 'save'>;
  expect(applyImportForActiveMonth(missingRefLedger, preview)).toEqual({
    imported: 0,
    skipped: 1,
  });
  expect(missingRefLedger.save).not.toHaveBeenCalled();
});
