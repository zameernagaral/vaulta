import { getMonthClock } from './burnRate';
import { localDate, type Entry } from './model';

export type DayStatus = 'no-spend' | 'within-limit' | 'over-limit' | 'future';

export type HeatmapDay = {
  date: string;
  day: number;
  weekday: number;
  spentPaise: number;
  txCount: number;
  dailyLimitPaise: number | null;
  overByPaise: number;
  status: DayStatus;
  statusLabel: string;
  isToday: boolean;
};

export type HeatmapWeekRow = (HeatmapDay | null)[];

export type HeatmapSummary = {
  period: string;
  daysInMonth: number;
  elapsedDays: number;
  dailyLimitPaise: number | null;
  days: HeatmapDay[];
  weeks: HeatmapWeekRow[];
  noSpendCount: number;
  withinLimitCount: number;
  overLimitCount: number;
  currentNoSpendStreak: number;
  bestNoSpendStreak: number;
  noSpendRatePct: number;
  totalSpentPaise: number;
  avgSpendDayPaise: number;
};

const STATUS_LABELS: Record<DayStatus, string> = {
  'no-spend': 'No spend',
  'within-limit': 'Within limit',
  'over-limit': 'Over limit',
  future: 'Upcoming',
};

/** Summarize daily expense activity into a GitHub-style monthly no-spend heatmap. */
export function summarizeHeatmap(input: {
  period: string;
  daysInMonth: number;
  today?: string;
  totalLimitPaise: number;
  records: readonly { id: string; data: Entry }[];
  netExpenseById?: ReadonlyMap<string, { netPaise: number }>;
}): HeatmapSummary {
  const today = input.today ?? localDate();
  const safeDays = Math.max(1, input.daysInMonth);
  const clock = getMonthClock(input.period, safeDays, today);
  const elapsedDays = clock.dayOfMonth;
  const dailyLimitPaise =
    input.totalLimitPaise > 0 ? Math.round(input.totalLimitPaise / safeDays) : null;

  const dailyTotals = new Map<string, { spentPaise: number; txCount: number }>();
  const prefix = `${input.period}-`;

  for (const record of input.records) {
    if (record.data.deletedAt || record.data.type !== 'expense') continue;
    const dateKey = localDate(new Date(record.data.occurredAt));
    if (!dateKey.startsWith(prefix)) continue;

    const netPaise = Math.max(
      0,
      input.netExpenseById?.get(record.id)?.netPaise ?? record.data.amountPaise,
    );
    const existing = dailyTotals.get(dateKey);
    if (existing) {
      existing.spentPaise += netPaise;
      existing.txCount += 1;
    } else {
      dailyTotals.set(dateKey, { spentPaise: netPaise, txCount: 1 });
    }
  }

  const [year, month] = input.period.split('-').map(Number);
  const days: HeatmapDay[] = [];
  let noSpendCount = 0;
  let withinLimitCount = 0;
  let overLimitCount = 0;
  let totalSpentPaise = 0;
  let spendDaysCount = 0;

  for (let day = 1; day <= safeDays; day += 1) {
    const date = `${input.period}-${String(day).padStart(2, '0')}`;
    const weekday = new Date(year, month - 1, day).getDay();
    const bucket = dailyTotals.get(date);
    const spentPaise = bucket?.spentPaise ?? 0;
    const txCount = bucket?.txCount ?? 0;

    let status: DayStatus;
    if (day > elapsedDays && spentPaise === 0) {
      status = 'future';
    } else if (spentPaise === 0) {
      status = 'no-spend';
      noSpendCount += 1;
    } else if (dailyLimitPaise !== null && spentPaise > dailyLimitPaise) {
      status = 'over-limit';
      overLimitCount += 1;
    } else {
      status = 'within-limit';
      withinLimitCount += 1;
    }

    if (spentPaise > 0) {
      totalSpentPaise += spentPaise;
      spendDaysCount += 1;
    }

    const overByPaise =
      dailyLimitPaise !== null && spentPaise > dailyLimitPaise
        ? spentPaise - dailyLimitPaise
        : 0;

    days.push({
      date,
      day,
      weekday,
      spentPaise,
      txCount,
      dailyLimitPaise,
      overByPaise,
      status,
      statusLabel: STATUS_LABELS[status],
      isToday: date === today,
    });
  }

  let bestNoSpendStreak = 0;
  let runningStreak = 0;
  for (let i = 0; i < elapsedDays; i += 1) {
    if (days[i]?.status === 'no-spend') {
      runningStreak += 1;
      if (runningStreak > bestNoSpendStreak) bestNoSpendStreak = runningStreak;
    } else {
      runningStreak = 0;
    }
  }

  let currentNoSpendStreak = 0;
  for (let i = elapsedDays - 1; i >= 0; i -= 1) {
    if (days[i]?.status === 'no-spend') {
      currentNoSpendStreak += 1;
    } else {
      break;
    }
  }

  const cells: (HeatmapDay | null)[] = [];
  const leadingPad = days[0]?.weekday ?? 0;
  for (let i = 0; i < leadingPad; i += 1) cells.push(null);
  cells.push(...days);
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: HeatmapWeekRow[] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  const avgSpendDayPaise =
    spendDaysCount > 0 ? Math.round(totalSpentPaise / spendDaysCount) : 0;
  const noSpendRatePct =
    elapsedDays > 0 ? Math.round((noSpendCount / elapsedDays) * 100) : 0;

  return {
    period: input.period,
    daysInMonth: safeDays,
    elapsedDays,
    dailyLimitPaise,
    days,
    weeks,
    noSpendCount,
    withinLimitCount,
    overLimitCount,
    currentNoSpendStreak,
    bestNoSpendStreak,
    noSpendRatePct,
    totalSpentPaise,
    avgSpendDayPaise,
  };
}
