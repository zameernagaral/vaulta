import { localDate, models, type Data } from './model';

export const MAX_LIQUID_TILT_DEG = 14;
export const MAX_CAPSULE_TILT_DEG = 4;
export const GYRO_DEADZONE = 0.04;

export type JarThemeId = 'champagne' | 'emerald' | 'cobalt' | 'amber' | 'rose';
export type JarStatus = 'empty' | 'filling' | 'almost' | 'funded';

export type JarThemePalette = {
  id: JarThemeId;
  label: string;
  dark: {
    highlight: string;
    body: string;
    deep: string;
    meniscus: string;
  };
  light: {
    highlight: string;
    body: string;
    deep: string;
    meniscus: string;
  };
};

export const JAR_THEMES: readonly JarThemePalette[] = [
  {
    id: 'champagne',
    label: 'Champagne',
    dark: {
      highlight: '#F6DF9F',
      body: '#E8C574',
      deep: '#9F7E34',
      meniscus: '#FFF0C2',
    },
    light: {
      highlight: '#DFBA62',
      body: '#B38728',
      deep: '#765510',
      meniscus: '#F5DF9E',
    },
  },
  {
    id: 'emerald',
    label: 'Emerald',
    dark: {
      highlight: '#7CE4BD',
      body: '#32B888',
      deep: '#196C4F',
      meniscus: '#B6F5DC',
    },
    light: {
      highlight: '#59C79D',
      body: '#1F8E65',
      deep: '#11593F',
      meniscus: '#9CE9CB',
    },
  },
  {
    id: 'cobalt',
    label: 'Cobalt',
    dark: {
      highlight: '#8EC5FF',
      body: '#4A93EA',
      deep: '#235291',
      meniscus: '#C7E2FF',
    },
    light: {
      highlight: '#6CAEFF',
      body: '#2C6EC4',
      deep: '#17437E',
      meniscus: '#B0D4FF',
    },
  },
  {
    id: 'amber',
    label: 'Amber',
    dark: {
      highlight: '#FFD78E',
      body: '#F0A43B',
      deep: '#995D14',
      meniscus: '#FFE8BA',
    },
    light: {
      highlight: '#F2B85C',
      body: '#C67412',
      deep: '#844800',
      meniscus: '#FFD791',
    },
  },
  {
    id: 'rose',
    label: 'Rose',
    dark: {
      highlight: '#FFB6AF',
      body: '#E57A70',
      deep: '#913831',
      meniscus: '#FFDAD6',
    },
    light: {
      highlight: '#EE938B',
      body: '#C44A42',
      deep: '#8F2923',
      meniscus: '#FFC2BC',
    },
  },
] as const;

const THEME_MAP = new Map<string, JarThemePalette>(JAR_THEMES.map((t) => [t.id, t]));

export type MeniscusGeometry = {
  fillY: number;
  leftY: number;
  rightY: number;
  tiltDeg: number;
  isEmpty: boolean;
  isCapped: boolean;
};

export type LiquidJarItem = {
  id: string;
  title: string;
  savedPaise: number;
  targetPaise: number;
  remainingPaise: number;
  overflowPaise: number;
  fillRatio: number;
  percent: number;
  status: JarStatus;
  statusLabel: string;
  theme: JarThemeId;
  icon: string;
  targetDate: string | null;
  daysRemaining: number | null;
  dailyPacePaise: number | null;
  quickTopUpPaise: number[];
  linkedAccountId: string | null;
  linkedAccountName: string | null;
};

export type LiquidJarsSummary = {
  jars: LiquidJarItem[];
  totalSavedPaise: number;
  totalTargetPaise: number;
  totalRemainingPaise: number;
  overallFillRatio: number;
  overallPercent: number;
  fundedCount: number;
  activeCount: number;
  totalCount: number;
};

export function normalizeJarTheme(color?: string | null): JarThemeId {
  if (color && THEME_MAP.has(color)) return color as JarThemeId;
  return 'champagne';
}

export function getJarThemePalette(theme: JarThemeId): JarThemePalette {
  return THEME_MAP.get(theme) ?? JAR_THEMES[0];
}

export function clampLiquidTilt(
  rawVelocity: number,
  gain = 14,
  maxDeg = MAX_LIQUID_TILT_DEG,
): number {
  if (!Number.isFinite(rawVelocity) || Math.abs(rawVelocity) < GYRO_DEADZONE) return 0;
  return Math.max(-maxDeg, Math.min(maxDeg, rawVelocity * gain));
}

export function clampCapsuleTilt(rawVelocity: number): number {
  return clampLiquidTilt(rawVelocity, 5, MAX_CAPSULE_TILT_DEG);
}

export function computeMeniscusGeometry(
  fillRatio: number,
  tiltDeg: number,
  width: number,
  height: number,
): MeniscusGeometry {
  const safeRatio = Number.isFinite(fillRatio) ? Math.max(0, Math.min(1, fillRatio)) : 0;
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 0;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 0;
  const clampedTilt = Number.isFinite(tiltDeg)
    ? Math.max(-MAX_LIQUID_TILT_DEG, Math.min(MAX_LIQUID_TILT_DEG, tiltDeg))
    : 0;
  const fillY = safeHeight * (1 - safeRatio);
  const dy = Math.tan((clampedTilt * Math.PI) / 180) * (safeWidth / 2);
  const clampY = (y: number) => Math.max(0, Math.min(safeHeight, y));

  return {
    fillY,
    leftY: clampY(fillY - dy),
    rightY: clampY(fillY + dy),
    tiltDeg: clampedTilt,
    isEmpty: safeRatio <= 0,
    isCapped: safeRatio >= 1,
  };
}

const PRESET_TOPUPS = [50_000, 100_000, 250_000] as const;

export function computeQuickTopUps(remainingPaise: number): number[] {
  if (!Number.isFinite(remainingPaise) || remainingPaise <= 0) {
    return [50_000, 100_000];
  }
  const choices: number[] = [];
  for (const preset of PRESET_TOPUPS) {
    if (preset <= remainingPaise) choices.push(preset);
  }
  if (!choices.length) {
    choices.push(50_000);
  }
  if (
    remainingPaise > 0 &&
    remainingPaise <= 250_000 &&
    !choices.includes(remainingPaise)
  ) {
    if (choices.length >= 3) {
      choices[choices.length - 1] = remainingPaise;
    } else {
      choices.push(remainingPaise);
    }
  }
  return choices.sort((a, b) => a - b).slice(0, 3);
}

const MS_PER_DAY = 86_400_000;

export function buildLiquidJarItem(
  id: string,
  goal: Data<'goals'>,
  today = localDate(),
  accounts: readonly { id: string; data: Data<'accounts'> }[] = [],
): LiquidJarItem {
  const linkedAccount = goal.linkedAccountId
    ? accounts.find((a) => a.id === goal.linkedAccountId)
    : undefined;
  const savedPaise = Math.max(0, linkedAccount ? linkedAccount.data.balance : goal.savedPaise);
  const targetPaise = Math.max(1, goal.targetPaise);
  const rawRatio = savedPaise / targetPaise;
  const fillRatio = Math.max(0, Math.min(1, rawRatio));
  const percent = Math.max(0, Math.floor(rawRatio * 100));
  const remainingPaise = Math.max(0, targetPaise - savedPaise);
  const overflowPaise = Math.max(0, savedPaise - targetPaise);

  let status: JarStatus;
  let statusLabel: string;
  if (savedPaise >= targetPaise) {
    status = 'funded';
    statusLabel = 'Goal met';
  } else if (fillRatio >= 0.8) {
    status = 'almost';
    statusLabel = 'Almost there';
  } else if (savedPaise > 0) {
    status = 'filling';
    statusLabel = 'Filling';
  } else {
    status = 'empty';
    statusLabel = 'Ready to fill';
  }

  let daysRemaining: number | null = null;
  let dailyPacePaise: number | null = null;
  if (goal.targetDate) {
    const diffMs = Date.parse(goal.targetDate) - Date.parse(today);
    if (Number.isFinite(diffMs)) {
      const days = Math.ceil(diffMs / MS_PER_DAY);
      if (days >= 0) {
        daysRemaining = days;
        if (remainingPaise > 0) {
          dailyPacePaise = days > 0 ? Math.ceil(remainingPaise / days) : remainingPaise;
        }
      }
    }
  }

  return {
    id,
    title: goal.title,
    savedPaise,
    targetPaise,
    remainingPaise,
    overflowPaise,
    fillRatio,
    percent,
    status,
    statusLabel,
    theme: normalizeJarTheme(goal.color),
    icon: goal.icon,
    targetDate: goal.targetDate,
    daysRemaining,
    dailyPacePaise,
    quickTopUpPaise: computeQuickTopUps(remainingPaise),
    linkedAccountId: linkedAccount ? linkedAccount.id : null,
    linkedAccountName: linkedAccount ? linkedAccount.data.name : null,
  };
}

export function summarizeLiquidJars(
  goals: readonly { id: string; data: Data<'goals'> }[],
  today = localDate(),
  accounts: readonly { id: string; data: Data<'accounts'> }[] = [],
): LiquidJarsSummary {
  const jars = goals
    .map(({ id, data }) => buildLiquidJarItem(id, data, today, accounts))
    .sort((a, b) => {
      const aFunded = a.status === 'funded';
      const bFunded = b.status === 'funded';
      if (aFunded !== bFunded) return aFunded ? 1 : -1;
      if (!aFunded && b.fillRatio !== a.fillRatio) return b.fillRatio - a.fillRatio;
      return a.title.localeCompare(b.title);
    });

  let totalSavedPaise = 0;
  let totalTargetPaise = 0;
  let totalRemainingPaise = 0;
  let fundedCount = 0;

  for (const jar of jars) {
    totalSavedPaise += jar.savedPaise;
    totalTargetPaise += jar.targetPaise;
    totalRemainingPaise += jar.remainingPaise;
    if (jar.status === 'funded') fundedCount += 1;
  }

  const totalCount = jars.length;
  const activeCount = totalCount - fundedCount;
  const rawOverall = totalTargetPaise > 0 ? totalSavedPaise / totalTargetPaise : 0;
  const overallFillRatio = Math.max(0, Math.min(1, rawOverall));
  const overallPercent = Math.max(0, Math.floor(rawOverall * 100));

  return {
    jars,
    totalSavedPaise,
    totalTargetPaise,
    totalRemainingPaise,
    overallFillRatio,
    overallPercent,
    fundedCount,
    activeCount,
    totalCount,
  };
}

export function applyJarContribution(goal: Data<'goals'>, deltaPaise: number): Data<'goals'> {
  if (!Number.isSafeInteger(deltaPaise) || deltaPaise <= 0) {
    throw new Error('Contribution must be a positive whole paise amount.');
  }
  return models.goals.parse({
    ...goal,
    savedPaise: goal.savedPaise + deltaPaise,
  });
}

export function createStarterGoal(template: 'emergency' | 'gadget'): Data<'goals'> {
  if (template === 'emergency') {
    return models.goals.parse({
      title: 'Emergency Fund',
      targetPaise: 5_000_000,
      savedPaise: 0,
      targetDate: null,
      color: 'emerald',
      icon: 'shield',
    });
  }
  return models.goals.parse({
    title: 'Gadget Fund',
    targetPaise: 2_500_000,
    savedPaise: 0,
    targetDate: null,
    color: 'champagne',
    icon: 'devices',
  });
}
