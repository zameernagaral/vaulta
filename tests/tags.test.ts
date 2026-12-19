import type { Entry } from '../src/services/model';
import { extractTags, summarizeTags } from '../src/services/tags';

const base: Entry = {
  type: 'expense',
  amountPaise: 50000,
  monthKey: '2026-12',
  note: '',
  occurredAt: '2026-12-10T10:00:00.000Z',
  accountId: 'acc_1',
  categoryId: 'cat_food',
  toAccountId: null,
  recurringId: null,
  deletedAt: null,
};

test('extractTags finds normalized hashtags and ignores pure numbers', () => {
  expect(extractTags('Dinner in Baga #Goa #trip #goa #123')).toEqual(['goa', 'trip']);
  expect(extractTags('Plain note without tags')).toEqual([]);
});

test('summarizeTags groups trip spend across categories and ignores deleted rows', () => {
  const summaries = summarizeTags(
    [
      { id: '1', data: { ...base, note: 'Flight #goa', categoryId: 'cat_travel', amountPaise: 400000 } },
      { id: '2', data: { ...base, note: 'Dinner #Goa #reimbursable', categoryId: 'cat_food', amountPaise: 100000 } },
      { id: '3', data: { ...base, type: 'income', note: 'Friend share #goa', amountPaise: 50000 } },
      { id: '4', data: { ...base, note: 'Deleted #goa', deletedAt: 123 } },
    ],
    (id) => (id === 'cat_travel' ? 'Travel' : 'Food'),
  );

  expect(summaries.map((s) => s.tag)).toEqual(['goa', 'reimbursable']);
  expect(summaries[0].expensePaise).toBe(500000);
  expect(summaries[0].incomePaise).toBe(50000);
  expect(summaries[0].netPaise).toBe(450000);
  expect(summaries[0].topCategories).toEqual([
    { name: 'Travel', amountPaise: 400000 },
    { name: 'Food', amountPaise: 100000 },
  ]);
});
