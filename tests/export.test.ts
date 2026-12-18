import { csvText } from '../src/services/export';
import type { Entry } from '../src/services/model';

jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));
test('CSV excludes deleted entries, escapes quotes and neutralizes formulas', () => {
  const data: Entry = {
    type: 'expense',
    amountPaise: 1200,
    monthKey: '2026-12',
    note: '=1,"tea"',
    occurredAt: '2026-12-18T12:00:00.000Z',
    accountId: 'a',
    categoryId: 'c',
    toAccountId: null,
    recurringId: null,
    deletedAt: null,
  };
  const result = csvText([
    { id: 'live', data },
    { id: 'deleted', data: { ...data, deletedAt: 1 } },
  ]);
  expect(result).toContain(`"'=1,""tea"""`);
  expect(result).not.toContain('deleted');
  expect(result.split('\r\n')).toHaveLength(2);
});
