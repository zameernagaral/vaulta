import { localDate } from './model';

export type PaceStatus = 'on-track' | 'fast' | 'critical' | 'over';
export type MonthKind = 'past' | 'current' | 'future';

export type MonthClock = {
  period: string;
  kind: MonthKind;
  dayOfMonth: number;
  daysInMonth: number;
  daysRemaining: number;
  elapsedPct: number;
  elapsedRatio: number;
};

export type PaceItem = {
  id: string;
  name: string;
  limitPaise: number;
  spentPaise: number;
  usedPct: number;
  usedRatio: number;
  elapsedPct: number;
  deltaPct: number;
  paceRatio: number;
  dailyBurnPaise: number;
  idealDailyPaise: number;
  safeDailyPaise: number;
  projectedMonthEndPaise: number;
  projectedOverrunPaise: number;
  projectedDaysUntilEmpty: number | null;
  status: PaceStatus;
  statusLabel: string;
  headline: string;
};

export type BurnRateSummary = {
  clock: MonthClock;
  overall: PaceItem | null;
  categories: PaceItem[];
  hotCategories: PaceItem[];
  worstCategory: PaceItem | null;
  onTrackCount: number;
  fastCount: number;
};

const STATUS_SEVERITY: Record<PaceStatus, number> = {
  over: 3,
  critical: 2,
  fast: 1,
  'on-track': 0,
};

const STATUS_LABELS: Record<PaceStatus, string> = {
  over: 'Limit reached',
  critical: 'Burning fast',
  fast: 'Ahead of pace',
  'on-track': 'On pace',
};

/** Compute calendar progress for a YYYY-MM period relative to today. */
export function getMonthClock(
  period: string,
  daysInMonth: number,
  today = localDate(),
): MonthClock {
  const currentPeriod = today.slice(0, 7);
  const safeDays = Math.max(1, daysInMonth);

  if (period < currentPeriod) {
    return {
      period,
      kind: 'past',
      dayOfMonth: safeDays,
      daysInMonth: safeDays,
      daysRemaining: 0,
      elapsedRatio: 1,
      elapsedPct: 100,
    };
  }

  if (period > currentPeriod) {
    return {
      period,
      kind: 'future',
      dayOfMonth: 0,
      daysInMonth: safeDays,
      daysRemaining: safeDays,
      elapsedRatio: 0,
      elapsedPct: 0,
    };
  }

  const dayOfMonth = Math.min(safeDays, Math.max(1, Number(today.slice(-2))));
  const daysRemaining = Math.max(1, safeDays - dayOfMonth + 1);
  const elapsedRatio = dayOfMonth / safeDays;
  return {
    period,
    kind: 'current',
    dayOfMonth,
    daysInMonth: safeDays,
    daysRemaining,
    elapsedRatio,
    elapsedPct: Math.round(elapsedRatio * 100),
  };
}

/** Compute burn-rate pace metrics and status for a single budget target. */
export function computePaceItem({
  id,
  name,
  limitPaise,
  spentPaise,
  clock,
  isOverall = false,
}: {
  id: string;
  name: string;
  limitPaise: number;
  spentPaise: number;
  clock: MonthClock;
  isOverall?: boolean;
}): PaceItem {
  const safeLimit = Math.max(1, limitPaise);
  const safeSpent = Math.max(0, spentPaise);
  const usedRatio = safeSpent / safeLimit;
  const usedPct = Math.round(usedRatio * 100);
  const deltaPct = usedPct - clock.elapsedPct;

  const paceRatio =
    clock.elapsedRatio > 0 ? usedRatio / clock.elapsedRatio : usedRatio > 0 ? Infinity : 0;

  const dailyBurnPaise = clock.dayOfMonth > 0 ? Math.round(safeSpent / clock.dayOfMonth) : 0;
  const idealDailyPaise = Math.round(safeLimit / clock.daysInMonth);

  const remaining = Math.max(0, safeLimit - safeSpent);
  const safeDailyPaise =
    clock.kind === 'current'
      ? Math.floor(remaining / clock.daysRemaining)
      : clock.kind === 'future'
        ? Math.floor(remaining / clock.daysInMonth)
        : 0;

  const projectedMonthEndPaise =
    clock.kind === 'current' && clock.dayOfMonth > 0
      ? Math.round((safeSpent / clock.dayOfMonth) * clock.daysInMonth)
      : safeSpent;

  const projectedOverrunPaise = Math.max(0, projectedMonthEndPaise - safeLimit);

  let projectedDaysUntilEmpty: number | null = null;
  if (safeSpent >= safeLimit) {
    projectedDaysUntilEmpty = 0;
  } else if (clock.kind === 'current' && dailyBurnPaise > 0) {
    projectedDaysUntilEmpty = Math.floor((safeLimit - safeSpent) / dailyBurnPaise);
  }

  let status: PaceStatus;
  if (safeSpent >= safeLimit) {
    status = 'over';
  } else if (clock.kind === 'past') {
    status = 'on-track';
  } else if (clock.kind === 'future') {
    status = safeSpent > 0 ? 'fast' : 'on-track';
  } else if (deltaPct >= 15) {
    status = 'critical';
  } else if (deltaPct >= 5) {
    status = 'fast';
  } else {
    status = 'on-track';
  }

  const target = isOverall ? 'monthly' : name;
  const headline =
    clock.kind === 'current'
      ? `Day ${clock.dayOfMonth} of ${clock.daysInMonth} (${clock.elapsedPct}%), ${usedPct}% of ${target} budget used`
      : clock.kind === 'past'
        ? `Month ended · ${usedPct}% of ${target} budget used`
        : `Starts soon · ${usedPct}% of ${target} budget used`;

  return {
    id,
    name,
    limitPaise: safeLimit,
    spentPaise: safeSpent,
    usedPct,
    usedRatio,
    elapsedPct: clock.elapsedPct,
    deltaPct,
    paceRatio,
    dailyBurnPaise,
    idealDailyPaise,
    safeDailyPaise,
    projectedMonthEndPaise,
    projectedOverrunPaise,
    projectedDaysUntilEmpty,
    status,
    statusLabel: STATUS_LABELS[status],
    headline,
  };
}

export type PaceSimulation = {
  targetDailyPaise: number;
  projectedMonthEndPaise: number;
  projectedDeltaPaise: number; // positive = under budget (saved), negative = over budget
  projectedUsedPct: number;
  status: PaceStatus;
  onBudget: boolean;
};

/** Simulate month-end outcome if daily spend for remaining days changes by `dailyDeltaPaise`. */
export function simulateDailyPace(
  item: PaceItem,
  clock: MonthClock,
  dailyDeltaPaise: number,
): PaceSimulation {
  const baseDaily =
    clock.kind === 'current'
      ? item.dailyBurnPaise > 0
        ? item.dailyBurnPaise
        : item.idealDailyPaise
      : item.idealDailyPaise;
  const targetDailyPaise = Math.max(0, baseDaily + dailyDeltaPaise);

  const remainingAfterToday = Math.max(0, clock.daysInMonth - clock.dayOfMonth);
  const projectedMonthEndPaise =
    clock.kind === 'current'
      ? item.spentPaise + targetDailyPaise * remainingAfterToday
      : clock.kind === 'future'
        ? targetDailyPaise * clock.daysInMonth
        : item.spentPaise;

  const projectedDeltaPaise = item.limitPaise - projectedMonthEndPaise;
  const projectedUsedPct = Math.round((projectedMonthEndPaise / Math.max(1, item.limitPaise)) * 100);
  const onBudget = projectedMonthEndPaise <= item.limitPaise;

  let status: PaceStatus;
  if (projectedMonthEndPaise > item.limitPaise) {
    status = projectedUsedPct >= 115 ? 'over' : 'critical';
  } else if (projectedUsedPct >= 95) {
    status = 'fast';
  } else {
    status = 'on-track';
  }

  return {
    targetDailyPaise,
    projectedMonthEndPaise,
    projectedDeltaPaise,
    projectedUsedPct,
    status,
    onBudget,
  };
}

/** Human-friendly runway label for how long the remaining budget lasts. */
export function formatRunwayLabel(item: PaceItem, clock: MonthClock): string {
  if (clock.kind === 'past') {
    return item.spentPaise <= item.limitPaise ? 'Finished on budget' : 'Finished over budget';
  }
  if (clock.kind === 'future') {
    return `${clock.daysInMonth}d full runway`;
  }
  if (item.status === 'over' || item.spentPaise >= item.limitPaise) {
    return 'Limit reached';
  }
  const remainingAfterToday = Math.max(0, clock.daysInMonth - clock.dayOfMonth);
  if (item.projectedDaysUntilEmpty === null || item.projectedDaysUntilEmpty >= remainingAfterToday) {
    return 'Lasts all month';
  }
  const d = item.projectedDaysUntilEmpty;
  return d === 0 ? 'Runs out today' : d === 1 ? 'Runs out in 1 day' : `Runs out in ${d} days`;
}

/** Summarize monthly and per-category burn-rate pace ordered by urgency. */
export function summarizeBurnRate(input: {
  period: string;
  daysInMonth: number;
  today?: string;
  totalLimitPaise: number;
  totalSpentPaise: number;
  categories: readonly {
    id: string;
    name: string;
    limitPaise: number;
    spentPaise: number;
  }[];
}): BurnRateSummary {
  const clock = getMonthClock(input.period, input.daysInMonth, input.today);

  const overall =
    input.totalLimitPaise > 0
      ? computePaceItem({
          id: 'overall',
          name: 'Monthly',
          limitPaise: input.totalLimitPaise,
          spentPaise: input.totalSpentPaise,
          clock,
          isOverall: true,
        })
      : null;

  const categories = input.categories
    .filter((cat) => cat.limitPaise > 0)
    .map((cat) =>
      computePaceItem({
        id: cat.id,
        name: cat.name,
        limitPaise: cat.limitPaise,
        spentPaise: cat.spentPaise,
        clock,
      }),
    )
    .sort((a, b) => {
      const severityDiff = STATUS_SEVERITY[b.status] - STATUS_SEVERITY[a.status];
      if (severityDiff !== 0) return severityDiff;
      const deltaDiff = b.deltaPct - a.deltaPct;
      if (deltaDiff !== 0) return deltaDiff;
      return b.usedPct - a.usedPct;
    });

  const hotCategories = categories.filter((item) => item.status !== 'on-track');
  const worstCategory = hotCategories[0] ?? null;
  const onTrackCount = categories.length - hotCategories.length;

  return {
    clock,
    overall,
    categories,
    hotCategories,
    worstCategory,
    onTrackCount,
    fastCount: hotCategories.length,
  };
}
