import type { Data } from './model';
import { localDate } from './model';

export type BillFrequency = 'monthly' | 'quarterly' | 'annual';

export type DueSoonBill = {
  id: string;
  title: string;
  amountPaise: number;
  dayOfMonth: number;
  daysUntilDue: number; // <= 0 means due today or overdue
  frequency: BillFrequency;
};

/** Normalizes monthly, quarterly, and annual active expense bills into monthly fixed obligations. */
export function monthlyFixedObligationsPaise(
  recurring: readonly { id: string; data: Data<'recurring'> }[],
): number {
  let total = 0;
  for (const { data } of recurring) {
    if (!data.isActive || data.type !== 'expense') continue;
    const freq = data.frequency ?? 'monthly';
    const divisor = freq === 'annual' ? 12 : freq === 'quarterly' ? 3 : 1;
    total += Math.round(data.amountPaise / divisor);
  }
  return total;
}

function monthsBetween(fromPeriod: string, toPeriod: string): number {
  const [fy, fm] = fromPeriod.split('-').map(Number);
  const [ty, tm] = toPeriod.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

/** Returns true if a recurring item is still covered by its lastPaidMonth under its frequency. */
export function isBillPaidForPeriod(
  lastPaidMonth: string | null | undefined,
  period: string,
  frequency: BillFrequency = 'monthly',
): boolean {
  if (!lastPaidMonth) return false;
  if (lastPaidMonth === period) return true;
  const step = frequency === 'annual' ? 12 : frequency === 'quarterly' ? 3 : 1;
  if (step === 1) return false;
  const diff = monthsBetween(lastPaidMonth, period);
  return diff >= 0 && diff < step;
}

/** Returns unpaid active bills due within 48 hours (or overdue in the current month). */
export function getDueSoonBills(
  recurring: readonly { id: string; data: Data<'recurring'> }[],
  records: readonly { id: string; data: Data<'transactions'> }[],
  period: string,
  today = localDate(),
): DueSoonBill[] {
  const todayMonth = today.slice(0, 7);
  if (period !== todayMonth) return [];
  const todayDay = Number(today.slice(-2));
  const [y, m] = period.split('-').map(Number);
  const maxDay = new Date(y, m, 0).getDate();

  const paidIds = new Set(
    records
      .filter((r) => !r.data.deletedAt && r.data.recurringId)
      .map((r) => r.data.recurringId!),
  );

  const due: DueSoonBill[] = [];
  for (const { id, data } of recurring) {
    if (!data.isActive) continue;
    const frequency = data.frequency ?? 'monthly';
    if (isBillPaidForPeriod(data.lastPaidMonth, period, frequency) || paidIds.has(id)) continue;
    const dueDay = Math.min(data.dayOfMonth, maxDay);
    const daysUntilDue = dueDay - todayDay;
    if (daysUntilDue <= 2) {
      due.push({
        id,
        title: data.title,
        amountPaise: data.amountPaise,
        dayOfMonth: dueDay,
        daysUntilDue,
        frequency,
      });
    }
  }
  return due.sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}
