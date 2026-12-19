import {
  memo,
  type PropsWithChildren,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
} from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useIsFocused, router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Gyroscope } from 'expo-sensors';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import type { DayStatus, HeatmapDay, HeatmapSummary, HeatmapWeekRow } from '../services/heatmap';
import { localDate } from '../services/model';
import { money, type Summary } from '../services/summary';
import { palettes, radius, type, useColors } from '../theme/tokens';
import { Amount, Label } from './ui';

export type HeatmapFilter = 'all' | 'no-spend' | 'within-limit' | 'over-limit';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const SNAPPY_SPRING = { damping: 20, stiffness: 360, mass: 0.45 };

function triggerTapHaptic() {
  if (typeof Haptics.impactAsync === 'function') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  } else {
    void Haptics.selectionAsync().catch(() => {});
  }
}

/** Format YYYY-MM into human-friendly month title (e.g. "December 2026"). */
export function formatMonthTitle(period: string): string {
  const [y, m] = period.split('-').map(Number);
  const name = MONTH_NAMES[(m ?? 1) - 1] ?? period;
  return y ? `${name} ${y}` : period;
}

/** Format YYYY-MM-DD into a friendly day label (e.g. "Thu, 17 Dec"). */
export function formatFriendlyDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return date;
  const weekday = new Date(y, m - 1, d).getDay();
  return `${WEEKDAY_SHORT[weekday]} ${d} ${MONTH_SHORT[m - 1]}`.replace(
    `${WEEKDAY_SHORT[weekday]} `,
    `${WEEKDAY_SHORT[weekday]}, `,
  );
}

/** Concise human coaching summary for the heatmap hero. */
export function heatmapCoachTip(heatmap: HeatmapSummary): string {
  if (heatmap.elapsedDays === 0) {
    return 'Month starts soon — aim for green ₹0 days.';
  }
  if (heatmap.currentNoSpendStreak >= 3) {
    return `${heatmap.currentNoSpendStreak}-day no-spend streak active — keep the chain going.`;
  }
  if (heatmap.overLimitCount === 0 && heatmap.dailyLimitPaise !== null) {
    return 'Zero over-limit days so far — steady control.';
  }
  if (heatmap.overLimitCount > 0) {
    const noun = heatmap.overLimitCount === 1 ? 'day' : 'days';
    return `${heatmap.overLimitCount} over-limit ${noun} — tap any coral tile to inspect.`;
  }
  if (heatmap.dailyLimitPaise === null) {
    return 'Set a monthly budget to see daily limits on every tile.';
  }
  const noun = heatmap.noSpendCount === 1 ? 'day' : 'days';
  return `${heatmap.noSpendCount} no-spend ${noun} logged this month.`;
}

export function heatmapColors(status: DayStatus, isDark: boolean) {
  switch (status) {
    case 'no-spend':
      return {
        bg: isDark ? '#4FD1A5' : '#16795A',
        fg: isDark ? '#0B0E14' : '#FAF8F2',
        surface: isDark ? 'rgba(79, 209, 165, 0.14)' : 'rgba(22, 121, 90, 0.11)',
        surfaceText: isDark ? '#7CE5C0' : '#0F5C43',
        border: isDark ? 'rgba(79, 209, 165, 0.34)' : 'rgba(22, 121, 90, 0.28)',
        bevel: isDark ? '#278A68' : '#0F533D',
        highlight: isDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.45)',
      };
    case 'within-limit':
      return {
        bg: isDark ? palettes.dark.champagne : palettes.light.champagne,
        fg: isDark ? '#0B0E14' : '#FAF8F2',
        surface: isDark ? 'rgba(232, 197, 116, 0.14)' : 'rgba(118, 85, 16, 0.11)',
        surfaceText: isDark ? '#F3D792' : '#6A4B0C',
        border: isDark ? 'rgba(232, 197, 116, 0.34)' : 'rgba(118, 85, 16, 0.28)',
        bevel: isDark ? '#9A782F' : '#4E3709',
        highlight: isDark ? 'rgba(255, 250, 224, 0.24)' : 'rgba(255, 245, 214, 0.45)',
      };
    case 'over-limit':
      return {
        bg: isDark ? palettes.dark.coral : palettes.light.coral,
        fg: isDark ? '#0B0E14' : '#FAF8F2',
        surface: isDark ? 'rgba(255, 149, 140, 0.16)' : 'rgba(171, 48, 42, 0.12)',
        surfaceText: isDark ? '#FFB2AB' : '#9A2520',
        border: isDark ? 'rgba(255, 149, 140, 0.38)' : 'rgba(171, 48, 42, 0.3)',
        bevel: isDark ? '#B15149' : '#731E1A',
        highlight: isDark ? 'rgba(255, 232, 228, 0.24)' : 'rgba(255, 230, 226, 0.45)',
      };
    case 'future':
    default:
      return {
        bg: isDark ? palettes.dark.raised : palettes.light.raised,
        fg: isDark ? palettes.dark.secondary : palettes.light.secondary,
        surface: isDark ? 'rgba(35, 42, 53, 0.42)' : 'rgba(238, 236, 229, 0.55)',
        surfaceText: isDark ? palettes.dark.secondary : palettes.light.secondary,
        border: isDark ? 'rgba(132, 145, 162, 0.16)' : 'rgba(104, 112, 123, 0.16)',
        bevel: isDark ? '#151A22' : '#D4D0C7',
        highlight: 'transparent',
      };
  }
}

/** Build a 9-gem (3x3) color matrix mirroring the user's real month distribution. */
function buildGemMatrix(
  isDark: boolean,
  options: {
    noSpendRatePct?: number;
    noSpendCount?: number;
    withinLimitCount?: number;
    overLimitCount?: number;
    elapsedDays?: number;
  },
): string[] {
  const greenDot = heatmapColors('no-spend', isDark).bg;
  const goldDot = heatmapColors('within-limit', isDark).bg;
  const coralDot = heatmapColors('over-limit', isDark).bg;
  const futureDot = heatmapColors('future', isDark).bg;

  const elapsed = options.elapsedDays ?? 0;
  if (elapsed > 0) {
    const greenSlots = Math.round(((options.noSpendCount ?? 0) / elapsed) * 9);
    const overSlots = Math.round(((options.overLimitCount ?? 0) / elapsed) * 9);
    const withinSlots = Math.max(0, 9 - greenSlots - overSlots);
    const raw: string[] = [];
    for (let i = 0; i < greenSlots && raw.length < 9; i += 1) raw.push(greenDot);
    for (let i = 0; i < withinSlots && raw.length < 9; i += 1) raw.push(goldDot);
    for (let i = 0; i < overSlots && raw.length < 9; i += 1) raw.push(coralDot);
    while (raw.length < 9) raw.push(futureDot);
    const order = [0, 4, 8, 2, 6, 1, 7, 3, 5];
    const grid = new Array<string>(9).fill(greenDot);
    order.forEach((slot, idx) => {
      grid[slot] = raw[idx] ?? greenDot;
    });
    return grid;
  }

  const rate = Math.max(0, Math.min(100, options.noSpendRatePct ?? 66));
  const greenSlots = Math.max(1, Math.min(9, Math.round((rate / 100) * 9)));
  return Array.from({ length: 9 }, (_, i) => {
    if (i < greenSlots) return greenDot;
    if (i === 8 && rate < 50) return coralDot;
    return goldDot;
  });
}

/**
 * Compact 3D extruded Brushed Gold isometric calendar plaque (used on Records & Analysis).
 */
export const HeatmapCubeEmblem3D = memo(function HeatmapCubeEmblem3D({
  size = 52,
  noSpendRatePct = 0,
  animate = true,
}: {
  size?: number;
  noSpendRatePct?: number;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const drift = useSharedValue(0);
  const pop = useSharedValue(1);
  const prevRate = useRef(noSpendRatePct);

  useEffect(() => {
    if (prevRate.current !== noSpendRatePct) {
      prevRate.current = noSpendRatePct;
      if (!reduced) {
        pop.value = 0.9;
        pop.value = withSpring(1, SNAPPY_SPRING);
      }
    }
  }, [noSpendRatePct, pop, reduced]);

  useEffect(() => {
    if (reduced || !animate) {
      drift.value = 0;
      return;
    }
    drift.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
        withTiming(-1, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(drift);
      cancelAnimation(pop);
    };
  }, [animate, drift, pop, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 560 },
      { translateY: drift.value * -2 },
      { rotateY: `${drift.value * 7}deg` },
      { rotateX: '8deg' },
      { scale: pop.value },
    ],
  }));

  const rimId = `hmRim_${uid}`;
  const faceId = `hmFace_${uid}`;
  const dotColors = useMemo(
    () => buildGemMatrix(isDark, { noSpendRatePct }),
    [isDark, noSpendRatePct],
  );

  return (
    <Animated.View
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, animStyle]}
      accessible={false}
    >
      <Svg width={size} height={size} viewBox="0 0 80 80">
        <Defs>
          <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF2BE" />
            <Stop offset="50%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#7C5416" />
          </LinearGradient>
          <LinearGradient id={faceId} x1="12%" y1="0%" x2="88%" y2="100%">
            <Stop offset="0%" stopColor={c.raised} />
            <Stop offset="55%" stopColor={c.metal} />
            <Stop offset="100%" stopColor={c.canvas} />
          </LinearGradient>
        </Defs>
        <Ellipse cx={40} cy={74} rx={22} ry={3.5} fill="#000000" fillOpacity={isDark ? 0.36 : 0.14} />
        <Rect x={12} y={18} width={56} height={51} rx={13} fill={`url(#${rimId})`} />
        <Rect
          x={12}
          y={12}
          width={56}
          height={51}
          rx={13}
          fill={`url(#${faceId})`}
          stroke={`url(#${rimId})`}
          strokeWidth={1.8}
        />
        <Rect x={24} y={7} width={6} height={11} rx={3} fill={`url(#${rimId})`} />
        <Rect x={50} y={7} width={6} height={11} rx={3} fill={`url(#${rimId})`} />
        <Rect x={18} y={21} width={44} height={36} rx={8} fill={c.canvas} stroke={c.edge} strokeOpacity={0.3} strokeWidth={1} />
        <Path d="M55 16L24 58" stroke="#FFF2BE" strokeOpacity={0.2} strokeWidth={2} strokeLinecap="round" />
        {dotColors.map((fillColor, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          return (
            <Rect
              key={idx}
              x={23 + col * 12}
              y={25 + row * 10}
              width={9}
              height={7.5}
              rx={2.5}
              fill={fillColor}
            />
          );
        })}
      </Svg>
    </Animated.View>
  );
});

/**
 * Frameless, gallery-grade 3D floating Heatmap Vault Cube on a brushed-gold pedestal.
 * Uses a single consolidated drift driver for 60fps efficiency; tap to spin 360°.
 */
export const HeatmapStageModel3D = memo(function HeatmapStageModel3D({
  heatmap,
  size = 118,
  tiltY,
}: {
  heatmap: HeatmapSummary;
  size?: number;
  tiltY?: SharedValue<number>;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const isDark = c === palettes.dark;
  const focused = useIsFocused();
  const reduced = useReducedMotion();

  const drift = useSharedValue(0);
  const spin = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(() => {
    if (reduced || !focused) {
      drift.value = 0;
      return;
    }
    drift.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.ease) }),
        withTiming(-1, { duration: 2200, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(drift);
      cancelAnimation(spin);
      cancelAnimation(pop);
    };
  }, [drift, focused, pop, reduced, spin]);

  const handleTapSpin = useCallback(() => {
    triggerTapHaptic();
    if (reduced) return;
    spin.value = withSpring(spin.value + 360, { damping: 16, stiffness: 155, mass: 0.6 });
    pop.value = withSequence(
      withTiming(0.93, { duration: 65 }),
      withSpring(1.05, SNAPPY_SPRING),
      withSpring(1, SNAPPY_SPRING),
    );
  }, [pop, reduced, spin]);

  const prismStyle = useAnimatedStyle(() => {
    const gyroOffset = tiltY ? tiltY.value * 2.4 : 0;
    return {
      transform: [
        { perspective: 700 },
        { translateY: drift.value * -4 },
        { rotateY: `${drift.value * 6 + spin.value + gyroOffset}deg` },
        { rotateX: '10deg' },
        { scale: pop.value },
      ],
    };
  });

  const rimId = `stageRim_${uid}`;
  const sideId = `stageSide_${uid}`;
  const faceId = `stageFace_${uid}`;
  const glowId = `stageGlow_${uid}`;
  const pedId = `stagePed_${uid}`;
  const jade = heatmapColors('no-spend', isDark).bg;

  const dotColors = useMemo(
    () =>
      buildGemMatrix(isDark, {
        noSpendRatePct: heatmap.noSpendRatePct,
        noSpendCount: heatmap.noSpendCount,
        withinLimitCount: heatmap.withinLimitCount,
        overLimitCount: heatmap.overLimitCount,
        elapsedDays: heatmap.elapsedDays,
      }),
    [
      heatmap.elapsedDays,
      heatmap.noSpendCount,
      heatmap.noSpendRatePct,
      heatmap.overLimitCount,
      heatmap.withinLimitCount,
      isDark,
    ],
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Spin 3D heatmap model"
      onPress={handleTapSpin}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      {/* Static ambient radial spotlight + pedestal in one single lightweight SVG */}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}
      >
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id={glowId} cx="50%" cy="46%" r="50%">
              <Stop offset="0%" stopColor={jade} stopOpacity={isDark ? 0.28 : 0.18} />
              <Stop offset="62%" stopColor={c.champagne} stopOpacity={isDark ? 0.1 : 0.05} />
              <Stop offset="100%" stopColor={c.canvas} stopOpacity={0} />
            </RadialGradient>
            <LinearGradient id={pedId} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#7C5416" />
              <Stop offset="50%" stopColor="#F5DC93" />
              <Stop offset="100%" stopColor="#7C5416" />
            </LinearGradient>
          </Defs>
          <Circle cx={60} cy={56} r={54} fill={`url(#${glowId})`} />
          {/* Tilted static orbital halo ring */}
          <Ellipse
            cx={60}
            cy={74}
            rx={42}
            ry={14}
            fill="none"
            stroke={c.champagne}
            strokeOpacity={0.34}
            strokeWidth={1.3}
            strokeDasharray="5 5"
          />
          <Circle cx={102} cy={74} r={2.8} fill={jade} />
          <Circle cx={18} cy={74} r={2.2} fill="#FFF2BE" />
          {/* Pedestal */}
          <Ellipse cx={60} cy={108} rx={34} ry={5} fill="#000000" fillOpacity={isDark ? 0.4 : 0.14} />
          <Ellipse cx={60} cy={104} rx={29} ry={5.5} fill={`url(#${pedId})`} fillOpacity={0.8} />
          <Ellipse cx={60} cy={102} rx={25} ry={4} fill={c.metal} stroke={c.champagne} strokeWidth={1} />
        </Svg>
      </View>

      {/* Floating 3D Vault Cube */}
      <Animated.View style={[{ width: size * 0.78, height: size * 0.78 }, prismStyle]}>
        <Svg width={size * 0.78} height={size * 0.78} viewBox="0 0 96 96">
          <Defs>
            <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FFF5CC" />
              <Stop offset="48%" stopColor="#E8C574" />
              <Stop offset="100%" stopColor="#7C5416" />
            </LinearGradient>
            <LinearGradient id={sideId} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#C89E46" />
              <Stop offset="100%" stopColor="#5D3D0E" />
            </LinearGradient>
            <LinearGradient id={faceId} x1="10%" y1="0%" x2="90%" y2="100%">
              <Stop offset="0%" stopColor={c.raised} />
              <Stop offset="55%" stopColor={c.metal} />
              <Stop offset="100%" stopColor={c.canvas} />
            </LinearGradient>
          </Defs>
          <Rect x={17} y={22} width={64} height={58} rx={15} fill={`url(#${sideId})`} />
          <Rect x={14} y={19} width={64} height={58} rx={15} fill={`url(#${rimId})`} />
          <Rect
            x={13}
            y={14}
            width={64}
            height={58}
            rx={15}
            fill={`url(#${faceId})`}
            stroke={`url(#${rimId})`}
            strokeWidth={2}
          />
          <Rect x={26} y={7} width={7.5} height={13} rx={3.6} fill={`url(#${rimId})`} />
          <Rect x={56.5} y={7} width={7.5} height={13} rx={3.6} fill={`url(#${rimId})`} />
          <Rect
            x={20}
            y={24}
            width={50}
            height={41}
            rx={9}
            fill={c.canvas}
            stroke={c.edge}
            strokeOpacity={0.3}
            strokeWidth={1}
          />
          <Path
            d="M64 17L26 66"
            stroke="#FFF5CC"
            strokeOpacity={0.22}
            strokeWidth={3}
            strokeLinecap="round"
          />
          {dotColors.map((fillColor, idx) => {
            const col = idx % 3;
            const row = Math.floor(idx / 3);
            return (
              <Rect
                key={idx}
                x={25 + col * 14}
                y={29 + row * 11}
                width={10.5}
                height={8.2}
                rx={2.8}
                fill={fillColor}
                stroke="#FFFFFF"
                strokeOpacity={0.2}
                strokeWidth={0.8}
              />
            );
          })}
        </Svg>
      </Animated.View>
    </Pressable>
  );
});

/**
 * Status-specific 3D miniature badge model for the Day Inspector header.
 * Zero idle loop; crisp spring pop on status change or tap!
 */
export const HeatmapDayBadge3D = memo(function HeatmapDayBadge3D({
  status,
  size = 40,
}: {
  status: DayStatus;
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const bounce = useSharedValue(1);
  const prevStatus = useRef(status);

  useEffect(() => {
    if (prevStatus.current !== status) {
      prevStatus.current = status;
      if (!reduced) {
        bounce.value = 0.86;
        bounce.value = withSpring(1, SNAPPY_SPRING);
      }
    }
    return () => cancelAnimation(bounce);
  }, [bounce, reduced, status]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: bounce.value }],
  }));

  const handleBounce = useCallback(() => {
    triggerTapHaptic();
    if (reduced) return;
    bounce.value = withSequence(
      withTiming(0.86, { duration: 60 }),
      withSpring(1.12, SNAPPY_SPRING),
      withSpring(1, SNAPPY_SPRING),
    );
  }, [bounce, reduced]);

  const palette = heatmapColors(status, isDark);
  const gradId = `dayBadgeGrad_${uid}`;
  const rimId = `dayBadgeRim_${uid}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`3D ${status} emblem`}
      onPress={handleBounce}
      hitSlop={6}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View style={animStyle}>
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FFF2BE" />
              <Stop offset="55%" stopColor={c.champagne} />
              <Stop offset="100%" stopColor="#7C5416" />
            </LinearGradient>
            <LinearGradient id={gradId} x1="15%" y1="0%" x2="85%" y2="100%">
              <Stop offset="0%" stopColor={palette.bg} />
              <Stop offset="100%" stopColor={palette.bevel} />
            </LinearGradient>
          </Defs>
          <Ellipse cx={32} cy={58} rx={15} ry={2.8} fill="#000000" fillOpacity={isDark ? 0.34 : 0.14} />

          {status === 'no-spend' && (
            <>
              <Path d="M32 9L52 17V33C52 44 43 52 32 56C21 52 12 44 12 33V17L32 9Z" fill={palette.bevel} />
              <Path
                d="M32 6L52 14V30C52 41 43 49 32 53C21 49 12 41 12 30V14L32 6Z"
                fill={`url(#${gradId})`}
                stroke={`url(#${rimId})`}
                strokeWidth={2}
              />
              <Path d="M32 6L42 10V30C42 38 37 45 32 50" fill="#FFFFFF" fillOpacity={0.14} />
              <Path
                d="M23 30L29.5 36.5L42 23.5"
                fill="none"
                stroke={palette.fg}
                strokeWidth={3.6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {status === 'within-limit' && (
            <>
              <Circle cx={32} cy={35} r={21} fill={palette.bevel} />
              <Circle cx={32} cy={31} r={21} fill={`url(#${gradId})`} stroke="#FFF2BE" strokeWidth={1.8} />
              <Circle
                cx={32}
                cy={31}
                r={14}
                fill="none"
                stroke={palette.fg}
                strokeOpacity={0.35}
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
              <Circle cx={32} cy={31} r={3.5} fill={palette.fg} />
            </>
          )}

          {status === 'over-limit' && (
            <>
              <Polygon points="32,10 54,34 32,56 10,34" fill={palette.bevel} />
              <Polygon points="32,6 54,30 32,52 10,30" fill={`url(#${gradId})`} stroke="#FFD2CD" strokeWidth={1.8} />
              <Polygon points="32,6 42,30 32,52 22,30" fill="#FFFFFF" fillOpacity={0.14} />
              <Rect x={30} y={19} width={4} height={13} rx={2} fill={palette.fg} />
              <Circle cx={32} cy={38} r={2.4} fill={palette.fg} />
            </>
          )}

          {status === 'future' && (
            <>
              <Polygon points="23,11 41,11 53,23 53,41 41,53 23,53 11,41 11,23" fill={palette.bevel} />
              <Polygon points="23,8 41,8 53,20 53,38 41,50 23,50 11,38 11,20" fill={`url(#${gradId})`} stroke={c.edge} strokeWidth={1.5} />
              <Path d="M24 23H40L32 30L40 37H24L32 30Z" fill="none" stroke={palette.fg} strokeWidth={2} strokeLinejoin="round" />
            </>
          )}
        </Svg>
      </Animated.View>
    </Pressable>
  );
});

/** 3D floating Brushed Gold calendar medallion for empty or celebratory states. */
export const HeatmapEmptyCalendar3D = memo(function HeatmapEmptyCalendar3D({
  size = 84,
  celebrate = false,
}: {
  size?: number;
  celebrate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const drift = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      drift.value = 0;
      return;
    }
    drift.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
        withTiming(-1, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => cancelAnimation(drift);
  }, [drift, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 600 },
      { translateY: drift.value * -4 },
      { rotateY: `${drift.value * 8}deg` },
      { rotateX: '6deg' },
    ],
  }));

  const rimId = `calRim_${uid}`;
  const faceId = `calFace_${uid}`;
  const jade = heatmapColors('no-spend', isDark).bg;

  return (
    <Animated.View
      style={[{ width: size, height: size, alignSelf: 'center' }, animStyle]}
      accessible={false}
    >
      <Svg width={size} height={size} viewBox="0 0 96 96">
        <Defs>
          <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF2BE" />
            <Stop offset="50%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#8E5F1A" />
          </LinearGradient>
          <LinearGradient id={faceId} x1="10%" y1="0%" x2="90%" y2="100%">
            <Stop offset="0%" stopColor={c.raised} />
            <Stop offset="60%" stopColor={c.metal} />
            <Stop offset="100%" stopColor={c.canvas} />
          </LinearGradient>
        </Defs>
        <Ellipse cx={48} cy={90} rx={24} ry={4} fill="#000000" fillOpacity={isDark ? 0.36 : 0.14} />
        <Circle cx={48} cy={53} r={34} fill="#7C5114" />
        <Circle cx={48} cy={48} r={34} fill={`url(#${faceId})`} stroke={`url(#${rimId})`} strokeWidth={2.5} />
        <Rect x={34} y={10} width={6} height={11} rx={3} fill={`url(#${rimId})`} />
        <Rect x={56} y={10} width={6} height={11} rx={3} fill={`url(#${rimId})`} />
        <Circle
          cx={48}
          cy={48}
          r={25}
          fill="none"
          stroke={celebrate ? jade : c.champagne}
          strokeOpacity={0.45}
          strokeDasharray="4 4"
          strokeWidth={1.6}
        />
        <Path d="M64 25L31 71" stroke="#FFF2BE" strokeOpacity={0.22} strokeWidth={2.4} strokeLinecap="round" />
        {celebrate ? (
          <Path
            d="M36 49L44 57L61 39"
            fill="none"
            stroke={jade}
            strokeWidth={4.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <>
            <Rect x={32} y={36} width={8} height={8} rx={2.5} fill={jade} />
            <Rect x={44} y={36} width={8} height={8} rx={2.5} fill={c.champagne} />
            <Rect x={56} y={36} width={8} height={8} rx={2.5} fill={jade} />
            <Rect x={32} y={48} width={8} height={8} rx={2.5} fill={c.champagne} />
            <Rect x={44} y={48} width={8} height={8} rx={2.5} fill={jade} />
            <Rect x={56} y={48} width={8} height={8} rx={2.5} fill={jade} />
          </>
        )}
      </Svg>
    </Animated.View>
  );
});

/** Faceted 3D emerald/gold crystal gem badge for active streaks (zero idle loop). */
export const StreakFlame3D = memo(function StreakFlame3D({
  size = 18,
  active = false,
}: {
  size?: number;
  active?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const isDark = c === palettes.dark;
  const jade = heatmapColors('no-spend', isDark).bg;
  const gradId = `gemGrad_${uid}`;

  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 28 28">
        <Defs>
          <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={active ? '#A7F3D0' : c.secondary} />
            <Stop offset="55%" stopColor={active ? jade : c.edge} />
            <Stop offset="100%" stopColor={active ? '#0F533D' : c.raised} />
          </LinearGradient>
        </Defs>
        <Path d="M14 2L24 11L14 26L4 11Z" fill={`url(#${gradId})`} stroke={active ? c.champagne : c.edge} strokeWidth={1.2} />
        <Path d="M14 2L19 11L14 26L9 11Z" fill="#FFFFFF" fillOpacity={0.2} />
        <Path d="M4 11H24" stroke="#FFFFFF" strokeOpacity={0.32} strokeWidth={1} />
      </Svg>
    </View>
  );
});

/** Snappy spring-fade entrance transition wrapper. */
export function HeatmapSectionTransition({
  children,
  delay = 0,
}: PropsWithChildren<{ delay?: number }>) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : 8);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) }),
    );
    translateY.value = withDelay(delay, withSpring(0, SNAPPY_SPRING));
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
    };
  }, [delay, opacity, reduced, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
}

/** Single primary 3D Brushed Gold beveled CTA button for thumb-zone footer. */
export const HeatmapBevelButton = memo(function HeatmapBevelButton({
  label,
  hintLabel,
  onPress,
  disabled = false,
  tone = 'primary',
  silent = false,
  style,
}: {
  label: string;
  hintLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'neutral';
  silent?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const press = useSharedValue(0);

  const animStyle = useAnimatedStyle(() => {
    if (reduced) return {};
    return {
      transform: [{ translateY: press.value * 2 }, { scale: 1 - press.value * 0.015 }],
    };
  });

  const isPrimary = tone === 'primary';
  const bg = isPrimary ? c.champagne : c.raised;
  const fg = isPrimary ? c.canvas : c.ink;
  const border = isPrimary ? '#F7E09E' : c.edge;
  const lip = isPrimary ? '#9A782F' : c.canvas;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hintLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={() => {
        if (!disabled && !reduced) press.value = withSpring(1, SNAPPY_SPRING);
      }}
      onPressOut={() => {
        if (!reduced) press.value = withSpring(0, SNAPPY_SPRING);
      }}
      onPress={() => {
        if (disabled) return;
        if (!silent) void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={[disabled && { opacity: 0.42 }, style]}
    >
      <Animated.View
        style={[
          styles.bevelBtn,
          {
            backgroundColor: bg,
            borderColor: border,
            borderBottomColor: lip,
          },
          animStyle,
        ]}
      >
        <Text style={[type.body, { color: fg, fontWeight: '700', textAlign: 'center' }]}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

/** Whisper-quiet borderless minimalist filter strip (Hick's Law). */
export const HeatmapFilterBar = memo(function HeatmapFilterBar({
  heatmap,
  value,
  onChange,
}: {
  heatmap: HeatmapSummary;
  value: HeatmapFilter;
  onChange: (next: HeatmapFilter) => void;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;

  const items = useMemo(
    () =>
      [
        { key: 'all' as HeatmapFilter, label: 'All' },
        {
          key: 'no-spend' as HeatmapFilter,
          label: `₹0 (${heatmap.noSpendCount})`,
          dotColor: heatmapColors('no-spend', isDark).bg,
        },
        {
          key: 'within-limit' as HeatmapFilter,
          label: `Within (${heatmap.withinLimitCount})`,
          dotColor: heatmapColors('within-limit', isDark).bg,
        },
        {
          key: 'over-limit' as HeatmapFilter,
          label: `Over (${heatmap.overLimitCount})`,
          dotColor: heatmapColors('over-limit', isDark).bg,
        },
      ] as const,
    [heatmap.noSpendCount, heatmap.overLimitCount, heatmap.withinLimitCount, isDark],
  );

  return (
    <View style={styles.filterStrip}>
      {items.map((item) => {
        const active = value === item.key;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(item.key)}
            style={({ pressed }) => [
              styles.filterGhost,
              {
                backgroundColor: active ? c.raised : 'transparent',
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            {'dotColor' in item && item.dotColor && (
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: item.dotColor,
                  opacity: active ? 1 : 0.75,
                }}
              />
            )}
            <Text
              style={[
                type.tab,
                {
                  color: active ? c.champagne : c.secondary,
                  fontWeight: active ? '700' : '500',
                  fontVariant: ['tabular-nums'],
                },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

/** Clean, open miniature grid for the Records card. */
export const HeatmapMiniGrid = memo(function HeatmapMiniGrid({
  heatmap,
}: {
  heatmap: HeatmapSummary;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;

  const noSpendColor = heatmapColors('no-spend', isDark).bg;
  const withinColor = heatmapColors('within-limit', isDark).bg;
  const overColor = heatmapColors('over-limit', isDark).bg;

  return (
    <View style={{ gap: 8 }}>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {WEEKDAYS.map((dayLabel, idx) => (
            <View key={idx} style={{ flex: 1, alignItems: 'center' }}>
              <Text style={[type.tab, { color: c.secondary, fontSize: 10, lineHeight: 12 }]}>
                {dayLabel}
              </Text>
            </View>
          ))}
        </View>
        {heatmap.weeks.map((week, rowIdx) => (
          <View key={rowIdx} style={{ flexDirection: 'row', gap: 4 }}>
            {week.map((day, colIdx) => {
              if (!day) {
                return <View key={`pad-${rowIdx}-${colIdx}`} style={{ flex: 1, height: 14 }} />;
              }
              const palette = heatmapColors(day.status, isDark);
              return (
                <View
                  key={day.date}
                  style={{
                    flex: 1,
                    height: 14,
                    borderRadius: 4,
                    backgroundColor: palette.bg,
                    borderWidth: day.isToday ? 1.5 : 0,
                    borderColor: day.isToday ? c.ink : 'transparent',
                    opacity: day.status === 'future' ? 0.25 : 0.92,
                  }}
                />
              );
            })}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <MiniDot color={noSpendColor} label="₹0" textColor={c.secondary} />
        <MiniDot color={withinColor} label="Within" textColor={c.secondary} />
        <MiniDot color={overColor} label="Over" textColor={c.secondary} />
      </View>
    </View>
  );
});

function MiniDot({ color, label, textColor }: { color: string; label: string; textColor: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={[type.tab, { color: textColor }]}>{label}</Text>
    </View>
  );
}

/**
 * Frameless minimalist 3D Hero Stage (Hick's Law).
 * Memoized so tapping calendar days NEVER re-renders the hero or 3D SVGs!
 */
export const HeatmapHeroCard = memo(function HeatmapHeroCard({
  heatmap,
}: {
  heatmap: HeatmapSummary;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const tiltY = useSharedValue(0);
  const enterOpacity = useSharedValue(reduced ? 1 : 0);
  const enterY = useSharedValue(reduced ? 0 : 8);

  const noSpendBg = heatmapColors('no-spend', isDark).bg;
  const withinBg = heatmapColors('within-limit', isDark).bg;
  const overBg = heatmapColors('over-limit', isDark).bg;

  const totalElapsed = Math.max(1, heatmap.elapsedDays);
  const noSpendPct = (heatmap.noSpendCount / totalElapsed) * 100;
  const withinPct = (heatmap.withinLimitCount / totalElapsed) * 100;
  const overPct = (heatmap.overLimitCount / totalElapsed) * 100;

  const barNoSpend = useSharedValue(reduced ? noSpendPct : 0);
  const barWithin = useSharedValue(reduced ? withinPct : 0);
  const barOver = useSharedValue(reduced ? overPct : 0);

  useEffect(() => {
    if (reduced) {
      enterOpacity.value = 1;
      enterY.value = 0;
      barNoSpend.value = noSpendPct;
      barWithin.value = withinPct;
      barOver.value = overPct;
      return;
    }
    enterOpacity.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
    enterY.value = withSpring(0, SNAPPY_SPRING);
    barNoSpend.value = withTiming(noSpendPct, { duration: 300, easing: Easing.out(Easing.cubic) });
    barWithin.value = withTiming(withinPct, { duration: 300, easing: Easing.out(Easing.cubic) });
    barOver.value = withTiming(overPct, { duration: 300, easing: Easing.out(Easing.cubic) });
    return () => {
      cancelAnimation(enterOpacity);
      cancelAnimation(enterY);
      cancelAnimation(barNoSpend);
      cancelAnimation(barWithin);
      cancelAnimation(barOver);
    };
  }, [barNoSpend, barOver, barWithin, enterOpacity, enterY, noSpendPct, overPct, reduced, withinPct]);

  useEffect(() => {
    if (!focused || reduced) return;
    let live = true;
    let sub: ReturnType<typeof Gyroscope.addListener> | undefined;
    const stop = () => {
      sub?.remove();
      sub = undefined;
      tiltY.value = 0;
    };
    async function start() {
      try {
        if (
          !(await Gyroscope.isAvailableAsync()) ||
          !live ||
          sub ||
          AppState.currentState !== 'active'
        ) {
          return;
        }
        Gyroscope.setUpdateInterval(60);
        sub = Gyroscope.addListener((event) => {
          tiltY.value = withTiming(Math.min(4.5, Math.max(-4.5, event.y * 3.5)), {
            duration: 100,
            easing: Easing.out(Easing.quad),
          });
        });
      } catch {
        stop();
      }
    }
    void start();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void start();
      else stop();
    });
    return () => {
      live = false;
      listener.remove();
      stop();
    };
  }, [focused, reduced, tiltY]);

  const wrapStyle = useAnimatedStyle(() => ({
    opacity: enterOpacity.value,
    transform: [{ translateY: enterY.value }],
  }));

  const segNoSpendStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, barNoSpend.value))}%`,
  }));
  const segWithinStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, barWithin.value))}%`,
  }));
  const segOverStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, barOver.value))}%`,
  }));

  return (
    <Animated.View style={[styles.heroStage, wrapStyle]}>
      <Text style={[type.tab, { color: c.secondary, letterSpacing: 1.4 }]}>
        {formatMonthTitle(heatmap.period)}
      </Text>

      <HeatmapStageModel3D heatmap={heatmap} size={116} tiltY={tiltY} />

      <View style={{ alignItems: 'center', gap: 4 }}>
        <Text
          style={[
            type.amount,
            { color: noSpendBg, fontVariant: ['tabular-nums'], textAlign: 'center' },
          ]}
        >
          {`${heatmap.noSpendCount} / ${heatmap.elapsedDays} days`}
        </Text>

        <View style={styles.inlineMeta}>
          <Text style={[type.hint, { color: c.champagne, fontWeight: '700', fontVariant: ['tabular-nums'] }]}>
            {`${heatmap.noSpendRatePct}%`}
          </Text>
          <Text style={[type.hint, { color: c.edge }]}>·</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <StreakFlame3D size={15} active={heatmap.currentNoSpendStreak > 0} />
            <Text style={[type.hint, { color: c.ink, fontVariant: ['tabular-nums'] }]}>
              {`${heatmap.currentNoSpendStreak}d`}
            </Text>
          </View>
          <Text style={[type.hint, { color: c.edge }]}>·</Text>
          <Text style={[type.hint, { color: c.secondary, fontVariant: ['tabular-nums'] }]}>
            {`Best ${heatmap.bestNoSpendStreak}d`}
          </Text>
          <Text style={[type.hint, { color: c.edge }]}>·</Text>
          <Text style={[type.hint, { color: c.secondary, fontVariant: ['tabular-nums'] }]}>
            {heatmap.dailyLimitPaise !== null
              ? `${money(heatmap.dailyLimitPaise)}/day`
              : 'No daily limit'}
          </Text>
        </View>
      </View>

      <View style={{ width: '100%', gap: 8, marginTop: 4 }}>
        <View
          style={{
            height: 4,
            borderRadius: 2,
            backgroundColor: c.raised,
            flexDirection: 'row',
            overflow: 'hidden',
          }}
        >
          {heatmap.noSpendCount > 0 && (
            <Animated.View
              style={[{ height: '100%', backgroundColor: noSpendBg }, segNoSpendStyle]}
            />
          )}
          {heatmap.withinLimitCount > 0 && (
            <Animated.View
              style={[{ height: '100%', backgroundColor: withinBg }, segWithinStyle]}
            />
          )}
          {heatmap.overLimitCount > 0 && (
            <Animated.View
              style={[{ height: '100%', backgroundColor: overBg }, segOverStyle]}
            />
          )}
        </View>
        <Text style={[type.hint, { color: c.secondary, textAlign: 'center' }]}>
          {heatmapCoachTip(heatmap)}
        </Text>
      </View>
    </Animated.View>
  );
});

export const HeatmapHero3D = HeatmapHeroCard;

const AnimatedWeekRow = memo(function AnimatedWeekRow({
  week,
  rowIdx,
  selectedDate,
  filter,
  isDark,
  onSelectDay,
}: {
  week: HeatmapWeekRow;
  rowIdx: number;
  selectedDate: string;
  filter: HeatmapFilter;
  isDark: boolean;
  onSelectDay: (day: HeatmapDay) => void;
}) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : 6);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    const delay = Math.min(rowIdx * 24, 120);
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration: 150, easing: Easing.out(Easing.cubic) }),
    );
    translateY.value = withDelay(delay, withSpring(0, SNAPPY_SPRING));
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
    };
  }, [opacity, reduced, rowIdx, translateY]);

  const rowStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={[{ flexDirection: 'row', gap: 6 }, rowStyle]}>
      {week.map((day, colIdx) => {
        if (!day) {
          return <View key={`empty-${rowIdx}-${colIdx}`} style={{ flex: 1, minHeight: 48 }} />;
        }
        return (
          <HeatmapTile
            key={day.date}
            day={day}
            isDark={isDark}
            isSelected={day.date === selectedDate}
            matchesFilter={filter === 'all' || day.status === filter}
            onSelectDay={onSelectDay}
          />
        );
      })}
    </Animated.View>
  );
});

/**
 * Memoized lightweight GPU tile: when you tap a day, ONLY the previous and newly selected
 * tiles re-render—zero wasted work across the other 29 tiles!
 */
const HeatmapTile = memo(function HeatmapTile({
  day,
  isDark,
  isSelected,
  matchesFilter,
  onSelectDay,
}: {
  day: HeatmapDay;
  isDark: boolean;
  isSelected: boolean;
  matchesFilter: boolean;
  onSelectDay: (day: HeatmapDay) => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const scale = useSharedValue(isSelected ? 1.07 : 1);
  const press = useSharedValue(0);
  const filterAlpha = useSharedValue(matchesFilter ? 1 : 0.16);
  const palette = heatmapColors(day.status, isDark);

  useEffect(() => {
    if (reduced) {
      scale.value = 1;
      return;
    }
    scale.value = withSpring(isSelected ? 1.07 : 1, SNAPPY_SPRING);
    return () => cancelAnimation(scale);
  }, [isSelected, reduced, scale]);

  useEffect(() => {
    if (reduced) {
      filterAlpha.value = matchesFilter ? 1 : 0.16;
      return;
    }
    filterAlpha.value = withTiming(matchesFilter ? 1 : 0.16, {
      duration: 150,
      easing: Easing.out(Easing.quad),
    });
    return () => cancelAnimation(filterAlpha);
  }, [filterAlpha, matchesFilter, reduced]);

  const tileStyle = useAnimatedStyle(() => ({
    opacity: filterAlpha.value,
    transform: [
      { translateY: press.value * 1.5 + (isSelected && !reduced ? -1.5 : 0) },
      { scale: scale.value * (1 - press.value * 0.05) },
    ],
  }));

  const handlePress = useCallback(() => {
    onSelectDay(day);
  }, [day, onSelectDay]);

  const cellAccessibility = `${day.date}, ${day.statusLabel}, ${
    day.spentPaise === 0 ? '₹0 spent' : `${money(day.spentPaise)} spent`
  }`;

  const tileBg = isSelected ? palette.bg : palette.surface;
  const tileFg = isSelected ? palette.fg : palette.surfaceText;

  return (
    <Animated.View style={[{ flex: 1 }, tileStyle]}>
      <Pressable
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={cellAccessibility}
        accessibilityState={{ selected: isSelected }}
        onPressIn={() => {
          if (!reduced) press.value = withSpring(1, SNAPPY_SPRING);
        }}
        onPressOut={() => {
          if (!reduced) press.value = withSpring(0, SNAPPY_SPRING);
        }}
        onPress={handlePress}
        style={{
          minHeight: 48,
          borderRadius: 12,
          backgroundColor: tileBg,
          borderWidth: isSelected ? 1.5 : 1,
          borderBottomWidth: isSelected ? 3 : 2,
          borderColor: isSelected ? c.champagne : palette.border,
          borderBottomColor: isSelected ? palette.bevel : palette.border,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 3,
          overflow: 'hidden',
        }}
      >
        {isSelected && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 4,
              right: 4,
              height: 1.5,
              borderRadius: 1,
              backgroundColor: palette.highlight,
            }}
          />
        )}
        {day.isToday && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 5,
              right: 5,
              width: 5,
              height: 5,
              borderRadius: 2.5,
              backgroundColor: isSelected ? palette.fg : c.champagne,
            }}
          />
        )}
        <Text
          style={[
            type.hint,
            {
              color: tileFg,
              fontWeight: isSelected ? '700' : '600',
              fontVariant: ['tabular-nums'],
              lineHeight: 16,
            },
          ]}
        >
          {day.day}
        </Text>
        {day.status !== 'future' && (
          <View
            style={{
              width: 5,
              height: 5,
              borderRadius: 2.5,
              backgroundColor: isSelected ? palette.fg : palette.bg,
              opacity: isSelected ? 0.85 : 0.9,
            }}
          />
        )}
      </Pressable>
    </Animated.View>
  );
});

/** Open, frameless minimalist calendar grid (zero outer card clutter). */
export const HeatmapGrid = memo(function HeatmapGrid({
  heatmap,
  selectedDate,
  filter,
  onSelectDay,
}: {
  heatmap: HeatmapSummary;
  selectedDate: string;
  filter: HeatmapFilter;
  onSelectDay: (day: HeatmapDay) => void;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {WEEKDAYS.map((dayLabel, idx) => (
          <View key={idx} style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}>
            <Text style={[type.tab, { color: c.secondary, opacity: 0.72 }]}>{dayLabel}</Text>
          </View>
        ))}
      </View>

      <View style={{ gap: 6 }}>
        {heatmap.weeks.map((week, rowIdx) => (
          <AnimatedWeekRow
            key={`${heatmap.period}-${rowIdx}`}
            week={week}
            rowIdx={rowIdx}
            selectedDate={selectedDate}
            filter={filter}
            isDark={isDark}
            onSelectDay={onSelectDay}
          />
        ))}
      </View>
    </View>
  );
});

/**
 * Calm hairline Day Inspector with in-place UI-thread slide transition
 * (zero unmount/remount jank when stepping between days).
 */
export const HeatmapDayDetail = memo(function HeatmapDayDetail({
  day,
  records,
  dayExpenses: precomputedExpenses,
  summary,
  onPrevDay,
  onNextDay,
  onJumpToday,
  canPrev = false,
  canNext = false,
  showJumpToday = false,
  slideDirection = 0,
}: {
  day: HeatmapDay | undefined;
  records: Summary['records'];
  dayExpenses?: Summary['records'];
  summary: Summary;
  onPrevDay?: () => void;
  onNextDay?: () => void;
  onJumpToday?: () => void;
  canPrev?: boolean;
  canNext?: boolean;
  showJumpToday?: boolean;
  slideDirection?: -1 | 0 | 1;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();

  const spentRatio =
    day && day.dailyLimitPaise && day.dailyLimitPaise > 0
      ? Math.min(1, day.spentPaise / day.dailyLimitPaise)
      : 0;
  const barWidth = useSharedValue(reduced ? spentRatio * 100 : 0);
  const slideX = useSharedValue(0);
  const fade = useSharedValue(1);
  const prevDate = useRef(day?.date);

  useEffect(() => {
    if (!day) return;
    if (reduced) {
      barWidth.value = spentRatio * 100;
      slideX.value = 0;
      fade.value = 1;
      prevDate.current = day.date;
      return;
    }
    if (prevDate.current !== day.date) {
      prevDate.current = day.date;
      slideX.value = slideDirection * 14;
      fade.value = 0.65;
      slideX.value = withSpring(0, SNAPPY_SPRING);
      fade.value = withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) });
    }
    barWidth.value = withTiming(spentRatio * 100, {
      duration: 240,
      easing: Easing.out(Easing.cubic),
    });
    return () => {
      cancelAnimation(barWidth);
      cancelAnimation(slideX);
      cancelAnimation(fade);
    };
  }, [barWidth, day?.date, fade, reduced, slideDirection, slideX, spentRatio]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateX: slideX.value }],
  }));

  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, barWidth.value))}%`,
  }));

  const dayExpenses = useMemo(() => {
    if (precomputedExpenses) return precomputedExpenses;
    if (!day) return [];
    return records.filter(
      (r) =>
        !r.data.deletedAt &&
        r.data.type === 'expense' &&
        localDate(new Date(r.data.occurredAt)) === day.date,
    );
  }, [day, precomputedExpenses, records]);

  if (!day) return null;

  const palette = heatmapColors(day.status, isDark);
  const underByPaise =
    day.dailyLimitPaise !== null && day.spentPaise > 0 && day.spentPaise <= day.dailyLimitPaise
      ? day.dailyLimitPaise - day.spentPaise
      : 0;

  return (
    <Animated.View
      style={[
        {
          borderTopWidth: 1,
          borderTopColor: c.raised,
          paddingTop: 14,
          gap: 12,
        },
        containerStyle,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <HeatmapDayBadge3D status={day.status} size={40} />
          <View style={{ gap: 1, flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Label heading>{formatFriendlyDay(day.date)}</Label>
              {day.isToday && (
                <Text style={[type.tab, { color: c.champagne }]}>Today</Text>
              )}
            </View>
            <Label small>
              {day.status === 'future'
                ? 'Upcoming day'
                : day.dailyLimitPaise !== null
                  ? `${day.statusLabel} · Limit ${money(day.dailyLimitPaise)}`
                  : day.statusLabel}
            </Label>
          </View>
        </View>

        {(onPrevDay || onNextDay) && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            {showJumpToday && onJumpToday && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Jump to today"
                onPress={onJumpToday}
                style={({ pressed }) => ({
                  minHeight: 48,
                  paddingHorizontal: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Text style={[type.tab, { color: c.champagne }]}>Today</Text>
              </Pressable>
            )}
            {onPrevDay && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous day"
                accessibilityState={{ disabled: !canPrev }}
                disabled={!canPrev}
                onPress={onPrevDay}
                style={({ pressed }) => ({
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? c.raised : 'transparent',
                  opacity: !canPrev ? 0.25 : 1,
                })}
              >
                <Text style={[type.section, { color: c.ink }]}>‹</Text>
              </Pressable>
            )}
            {onNextDay && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next day"
                accessibilityState={{ disabled: !canNext }}
                disabled={!canNext}
                onPress={onNextDay}
                style={({ pressed }) => ({
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? c.raised : 'transparent',
                  opacity: !canNext ? 0.25 : 1,
                })}
              >
                <Text style={[type.section, { color: c.ink }]}>›</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {day.status === 'future' ? (
        <Label small>No expenses logged yet.</Label>
      ) : day.spentPaise === 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Label tone="champagne">₹0 spent — No-spend day</Label>
          <Label small>Zero expenses</Label>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Label small>{`${day.txCount} ${day.txCount === 1 ? 'expense' : 'expenses'}`}</Label>
            <Amount value={day.spentPaise} />
          </View>

          {day.dailyLimitPaise !== null && (
            <View
              style={{
                height: 4,
                borderRadius: 2,
                backgroundColor: c.raised,
                overflow: 'hidden',
              }}
            >
              <Animated.View
                style={[{ height: '100%', borderRadius: 2, backgroundColor: palette.bg }, barStyle]}
              />
            </View>
          )}

          {day.overByPaise > 0 && (
            <Label tone="coral" small>
              {`Over daily limit by ${money(day.overByPaise)}`}
            </Label>
          )}
          {underByPaise > 0 && (
            <Label tone="champagne" small>
              {`${money(underByPaise)} left under daily limit`}
            </Label>
          )}

          <View>
            {dayExpenses.map((row, idx) => {
              const netPaise =
                summary.cashback.byExpense.get(row.id)?.netPaise ?? row.data.amountPaise;
              const detailText = [summary.account(row.data.accountId), row.data.note]
                .filter(Boolean)
                .join(' · ');
              const categoryName = summary.category(row.data.categoryId);
              return (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${categoryName} ${money(netPaise)}`}
                  onPress={() => router.push({ pathname: '/quick-add', params: { id: row.id } })}
                  style={({ pressed }) => ({
                    minHeight: 48,
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: c.raised,
                    paddingVertical: 10,
                    paddingHorizontal: 4,
                    opacity: pressed ? 0.65 : 1,
                    gap: 2,
                  })}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Label>{categoryName}</Label>
                    <Amount value={netPaise} />
                  </View>
                  {!!detailText && <Label small>{detailText}</Label>}
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  heroStage: {
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
    paddingBottom: 4,
  },
  inlineMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  filterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  filterGhost: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 6,
  },
  bevelBtn: {
    minHeight: 50,
    borderRadius: radius.control + 4,
    borderWidth: 1,
    borderBottomWidth: 3,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
