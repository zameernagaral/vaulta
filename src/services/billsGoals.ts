import { localDate, models, type Data } from './model';
import { reminderKey } from './reminders';
import { isBillPaidForPeriod } from './subscriptions';

export type BillUrgency = 'overdue' | 'due_today' | 'due_soon' | 'upcoming' | 'paid';

export type BillItem = {
  id: string;
  title: string;
  type: 'income' | 'expense';
  amountPaise: number;
  accountId: string;
  accountName: string;
  categoryId: string;
  dayOfMonth: number;
  ordinalDay: string;
  isPaid: boolean;
  hasReminder: boolean;
  daysUntilDue: number;
  urgency: BillUrgency;
  dueLabel: string;
};

export type BillsSummary = {
  items: BillItem[];
  totalMonthlyPaise: number;
  paidPaise: number;
  unpaidPaise: number;
  paidCount: number;
  unpaidCount: number;
  overdueCount: number;
  dueSoonCount: number;
  completionRatio: number;
  completionPercent: number;
  headlineStatus: string;
};

export type StarterBillTemplate = 'rent' | 'wifi' | 'recharge';

export type BillEmblemId =
  | 'home'
  | 'wifi'
  | 'bolt'
  | 'phone'
  | 'play'
  | 'dumbbell'
  | 'card'
  | 'receipt';

export type BillQuickTemplate = {
  id: string;
  label: string;
  title: string;
  amountPaise: number;
  dayOfMonth: number;
  emblem: BillEmblemId;
  categoryHints: readonly string[];
};

export const BILL_QUICK_TEMPLATES: readonly BillQuickTemplate[] = [
  {
    id: 'rent',
    label: 'Rent',
    title: 'House Rent',
    amountPaise: 1_500_000,
    dayOfMonth: 5,
    emblem: 'home',
    categoryHints: ['rent', 'house', 'home', 'bill', 'housing'],
  },
  {
    id: 'wifi',
    label: 'Wi-Fi',
    title: 'Wi-Fi Broadband',
    amountPaise: 99_900,
    dayOfMonth: 10,
    emblem: 'wifi',
    categoryHints: ['bill', 'internet', 'wifi', 'utility', 'utilities'],
  },
  {
    id: 'electricity',
    label: 'Power',
    title: 'Electricity Bill',
    amountPaise: 250_000,
    dayOfMonth: 12,
    emblem: 'bolt',
    categoryHints: ['bill', 'electric', 'power', 'utility', 'utilities'],
  },
  {
    id: 'mobile',
    label: 'Mobile',
    title: 'Mobile Plan',
    amountPaise: 39_900,
    dayOfMonth: 15,
    emblem: 'phone',
    categoryHints: ['bill', 'phone', 'mobile', 'recharge', 'telecom'],
  },
  {
    id: 'streaming',
    label: 'OTT',
    title: 'Streaming Plan',
    amountPaise: 64_900,
    dayOfMonth: 1,
    emblem: 'play',
    categoryHints: ['entertainment', 'stream', 'subscription', 'fun', 'bill'],
  },
  {
    id: 'gym',
    label: 'Gym',
    title: 'Gym Membership',
    amountPaise: 150_000,
    dayOfMonth: 1,
    emblem: 'dumbbell',
    categoryHints: ['health', 'fitness', 'gym', 'wellness', 'sport'],
  },
  {
    id: 'emi',
    label: 'EMI',
    title: 'Monthly EMI',
    amountPaise: 800_000,
    dayOfMonth: 7,
    emblem: 'card',
    categoryHints: ['emi', 'loan', 'bill', 'finance', 'debt'],
  },
];

export const BILL_AMOUNT_PRESETS: readonly number[] = [
  39_900,
  64_900,
  99_900,
  150_000,
  250_000,
  500_000,
  1_000_000,
  1_500_000,
];

export const BILL_POPULAR_DAYS: readonly number[] = [1, 5, 7, 10, 15, 20, 25, 28];

export function inferBillEmblem(title: string): BillEmblemId {
  const lower = title.trim().toLowerCase();
  if (!lower) return 'receipt';
  if (/rent|home|house|flat|pg|hostel|maintenance/.test(lower)) return 'home';
  if (/wi-?fi|broadband|fiber|internet|net\b/.test(lower)) return 'wifi';
  if (/electr|power|bescom|water|gas|utility/.test(lower)) return 'bolt';
  if (/mobile|phone|recharge|jio|airtel|vi\b|sim|postpaid/.test(lower)) return 'phone';
  if (/netflix|prime|spotify|hotstar|ott|stream|youtube|music|icloud/.test(lower)) return 'play';
  if (/gym|fitness|yoga|cult|club|swim/.test(lower)) return 'dumbbell';
  if (/emi|loan|credit|card|sip|insurance|installment/.test(lower)) return 'card';
  return 'receipt';
}

export function matchCategoryForBill(
  hints: readonly string[],
  categories: readonly { id: string; data: { name: string; kind: string } }[],
): string {
  const expenses = categories.filter((c) => c.data.kind === 'expense');
  if (expenses.length === 0) return '';
  for (const hint of hints) {
    const h = hint.toLowerCase();
    const hit = expenses.find((c) => c.data.name.toLowerCase().includes(h));
    if (hit) return hit.id;
  }
  return expenses[0].id;
}

export function describeNextDueDate(
  dayOfMonth: number,
  today?: string,
): {
  day: number;
  ordinal: string;
  daysAway: number;
  label: string;
  shortLabel: string;
  shortMonthNote: boolean;
} {
  const clamped = Math.max(1, Math.min(31, Math.trunc(Number.isFinite(dayOfMonth) ? dayOfMonth : 1)));
  const ordinal = formatOrdinalDay(clamped);
  const todayStr = today ?? localDate();
  const [yStr, mStr, dStr] = todayStr.split('-');
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 1;
  const todayDay = Number(dStr) || 1;

  const daysThisMonth = new Date(year, month, 0).getDate();
  const effectiveThisMonth = Math.min(clamped, daysThisMonth);

  let daysAway: number;
  if (effectiveThisMonth >= todayDay) {
    daysAway = effectiveThisMonth - todayDay;
  } else {
    const nextMonthYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    const daysNextMonth = new Date(nextMonthYear, nextMonth, 0).getDate();
    const effectiveNextMonth = Math.min(clamped, daysNextMonth);
    daysAway = daysThisMonth - todayDay + effectiveNextMonth;
  }

  let shortLabel: string;
  if (daysAway === 0) shortLabel = 'Due today';
  else if (daysAway === 1) shortLabel = 'Due tomorrow';
  else shortLabel = `In ${daysAway} days`;

  return {
    day: clamped,
    ordinal,
    daysAway,
    label: `Every ${ordinal} · ${shortLabel}`,
    shortLabel,
    shortMonthNote: clamped >= 29,
  };
}

export function formatOrdinalDay(day: number): string {
  const clamped = Math.max(1, Math.min(31, Math.trunc(day)));
  const mod100 = clamped % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${clamped}th`;
  switch (clamped % 10) {
    case 1:
      return `${clamped}st`;
    case 2:
      return `${clamped}nd`;
    case 3:
      return `${clamped}rd`;
    default:
      return `${clamped}th`;
  }
}

function daysInMonth(period: string): number {
  const [yStr, mStr] = period.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return 30;
  }
  return new Date(year, month, 0).getDate();
}

function urgencyRank(u: BillUrgency): number {
  switch (u) {
    case 'overdue':
      return 0;
    case 'due_today':
      return 1;
    case 'due_soon':
      return 2;
    case 'upcoming':
      return 3;
    case 'paid':
      return 4;
  }
}

export function summarizeBills(params: {
  recurring: readonly { id: string; data: Data<'recurring'> }[];
  records: readonly { id: string; data: Data<'transactions'> }[];
  period: string;
  uid: string;
  scheduledKeys: readonly string[];
  accountName: (accountId: string) => string;
  today?: string;
}): BillsSummary {
  const { recurring, records, period, uid, scheduledKeys, accountName } = params;
  const todayStr = params.today ?? localDate();
  const todayMonth = todayStr.slice(0, 7);
  const todayDay = Number(todayStr.slice(8, 10)) || 1;
  const maxDay = daysInMonth(period);
  const scheduledSet = new Set(scheduledKeys);

  const items: BillItem[] = recurring
    .filter(({ data }) => data.isActive)
    .map(({ id, data }) => {
      const isPaid =
        isBillPaidForPeriod(data.lastPaidMonth, period, data.frequency ?? 'monthly') ||
        records.some((r) => r.data.recurringId === id);
      const hasReminder = scheduledSet.has(reminderKey(uid, id));
      const effectiveDueDay = Math.min(data.dayOfMonth, maxDay);
      const ordinalDay = formatOrdinalDay(data.dayOfMonth);

      let daysUntilDue = 0;
      if (period === todayMonth) {
        daysUntilDue = effectiveDueDay - todayDay;
      } else if (period < todayMonth) {
        daysUntilDue = -1;
      } else {
        daysUntilDue = effectiveDueDay;
      }

      let urgency: BillUrgency;
      let dueLabel: string;
      if (isPaid) {
        urgency = 'paid';
        dueLabel = 'Paid this month';
      } else if (period < todayMonth) {
        urgency = 'overdue';
        dueLabel = `Missed · ${ordinalDay}`;
      } else if (period > todayMonth) {
        urgency = 'upcoming';
        dueLabel = `Due on ${ordinalDay}`;
      } else if (daysUntilDue < 0) {
        urgency = 'overdue';
        const late = Math.abs(daysUntilDue);
        dueLabel = late === 1 ? 'Overdue by 1d' : `Overdue by ${late}d`;
      } else if (daysUntilDue === 0) {
        urgency = 'due_today';
        dueLabel = 'Due today';
      } else if (daysUntilDue <= 3) {
        urgency = 'due_soon';
        dueLabel = daysUntilDue === 1 ? 'Due tomorrow' : `Due in ${daysUntilDue}d`;
      } else {
        urgency = 'upcoming';
        dueLabel = `Due on ${ordinalDay}`;
      }

      return {
        id,
        title: data.title,
        type: data.type,
        amountPaise: data.amountPaise,
        accountId: data.accountId,
        accountName: accountName(data.accountId),
        categoryId: data.categoryId,
        dayOfMonth: data.dayOfMonth,
        ordinalDay,
        isPaid,
        hasReminder,
        daysUntilDue,
        urgency,
        dueLabel,
      };
    })
    .sort((a, b) => {
      const rankDiff = urgencyRank(a.urgency) - urgencyRank(b.urgency);
      if (rankDiff !== 0) return rankDiff;
      if (a.dayOfMonth !== b.dayOfMonth) return a.dayOfMonth - b.dayOfMonth;
      return a.title.localeCompare(b.title);
    });

  let totalMonthlyPaise = 0;
  let paidPaise = 0;
  let unpaidPaise = 0;
  let paidCount = 0;
  let unpaidCount = 0;
  let overdueCount = 0;
  let dueSoonCount = 0;

  for (const item of items) {
    if (item.type === 'expense') {
      totalMonthlyPaise += item.amountPaise;
      if (item.isPaid) {
        paidPaise += item.amountPaise;
      } else {
        unpaidPaise += item.amountPaise;
      }
    }
    if (item.isPaid) {
      paidCount += 1;
    } else {
      unpaidCount += 1;
      if (item.urgency === 'overdue') overdueCount += 1;
      if (item.urgency === 'due_today' || item.urgency === 'due_soon') dueSoonCount += 1;
    }
  }

  const completionRatio =
    items.length === 0 ? 0 : Math.max(0, Math.min(1, paidCount / items.length));
  const completionPercent = Math.round(completionRatio * 100);

  let headlineStatus = 'No bills yet';
  if (items.length > 0) {
    if (unpaidCount === 0) {
      headlineStatus = 'All bills paid';
    } else if (overdueCount > 0) {
      headlineStatus = overdueCount === 1 ? '1 bill overdue' : `${overdueCount} bills overdue`;
    } else if (dueSoonCount > 0) {
      headlineStatus = dueSoonCount === 1 ? '1 due soon' : `${dueSoonCount} due soon`;
    } else {
      headlineStatus = `${unpaidCount} upcoming`;
    }
  }

  return {
    items,
    totalMonthlyPaise,
    paidPaise,
    unpaidPaise,
    paidCount,
    unpaidCount,
    overdueCount,
    dueSoonCount,
    completionRatio,
    completionPercent,
    headlineStatus,
  };
}

export function createStarterBill(
  template: StarterBillTemplate,
  accountId: string,
  categoryId: string,
): Data<'recurring'> {
  if (template === 'rent') {
    return models.recurring.parse({
      title: 'House Rent',
      type: 'expense',
      amountPaise: 1_500_000,
      accountId,
      categoryId,
      dayOfMonth: 5,
      lastPaidMonth: null,
      isActive: true,
    });
  }
  if (template === 'wifi') {
    return models.recurring.parse({
      title: 'Wi-Fi Broadband',
      type: 'expense',
      amountPaise: 99_900,
      accountId,
      categoryId,
      dayOfMonth: 10,
      lastPaidMonth: null,
      isActive: true,
    });
  }
  return models.recurring.parse({
    title: 'Mobile Recharge',
    type: 'expense',
    amountPaise: 39_900,
    accountId,
    categoryId,
    dayOfMonth: 15,
    lastPaidMonth: null,
    isActive: true,
  });
}
