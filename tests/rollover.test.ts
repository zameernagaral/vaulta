import { summarizeRollover, sweepRolloverToJar } from '../src/services/rollover';
import type { Ledger } from '../src/services/ledger';

test('summarizeRollover nets over-budget categories against under-budget ones', () => {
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

  // Food under by 35,000 offset by Rent over by 10,000 = 25,000 net unspent.
  expect(result.totalUnspentPaise).toBe(25000);
  expect(result.items).toHaveLength(1);
  expect(result.items[0].name).toBe('Food');
});

test('sweepRolloverToJar blocks double-sweeping above available amount and blocks linked jars', () => {
  const save = jest.fn();
  const ledger = {
    cache: {
      list: () => [
        {
          id: 'g_ef',
          revision: 'r1',
          data: { title: 'Emergency Fund', targetPaise: 500000, savedPaise: 100000, targetDate: null, color: '#D4AF37', icon: 'shield' },
        },
        {
          id: 'g_linked',
          revision: 'r1',
          data: { title: 'Indian Bank EF', targetPaise: 500000, savedPaise: 100000, targetDate: null, color: 'emerald', icon: 'shield', linkedAccountId: 'acc_ib' },
        },
      ],
    },
    save,
  } as unknown as Pick<Ledger, 'cache' | 'save'>;

  expect(() => sweepRolloverToJar(ledger, 'g_ef', 30000, 25000)).toThrow(/Already swept/i);
  expect(() => sweepRolloverToJar(ledger, 'g_linked', 10000, 25000)).toThrow(/Linked jars sync/i);
  expect(sweepRolloverToJar(ledger, 'g_ef', 25000, 25000)).toBe(125000);
  expect(save).toHaveBeenCalledWith(
    'goals',
    expect.objectContaining({ title: 'Emergency Fund', savedPaise: 125000 }),
    'g_ef',
  );
});
