import { summarizeRollover, sweepRolloverToJar } from '../src/services/rollover';
import type { Ledger } from '../src/services/ledger';

test('summarizeRollover calculates unspent budget across expense categories', () => {
  const result = summarizeRollover({
    period: '2026-12',
    categories: [
      { id: 'c_food', revision: 'r1', data: { name: 'Food', kind: 'expense', icon: 'u', color: '#fff', usageCount: 1, isSystem: true } },
      { id: 'c_rent', revision: 'r1', data: { name: 'Rent', kind: 'expense', icon: 'u', color: '#fff', usageCount: 1, isSystem: true } },
      { id: 'c_sal', revision: 'r1', data: { name: 'Salary', kind: 'income', icon: 'u', color: '#fff', usageCount: 1, isSystem: true } },
    ],
    limits: new Map([
      ['c_food', 100000],
      ['c_rent', 200000],
    ]),
    spent: new Map([
      ['c_food', 65000],
      ['c_rent', 210000],
    ]),
  });

  expect(result.totalUnspentPaise).toBe(35000);
  expect(result.items).toHaveLength(1);
  expect(result.items[0].name).toBe('Food');
});

test('sweepRolloverToJar credits the chosen goal atomically', () => {
  const save = jest.fn();
  const ledger = {
    cache: {
      list: () => [
        {
          id: 'g_ef',
          revision: 'r1',
          data: { title: 'Emergency Fund', targetPaise: 500000, savedPaise: 100000, targetDate: null, color: '#D4AF37', icon: 'shield' },
        },
      ],
    },
    save,
  } as unknown as Pick<Ledger, 'cache' | 'save'>;

  expect(sweepRolloverToJar(ledger, 'g_ef', 35000)).toBe(135000);
  expect(save).toHaveBeenCalledWith(
    'goals',
    expect.objectContaining({ title: 'Emergency Fund', savedPaise: 135000 }),
    'g_ef',
  );
});
