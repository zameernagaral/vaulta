import {
  type PropsWithChildren,
  useEffect,
  useId,
  useRef,
} from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useIsFocused, router } from 'expo-router';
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
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { DayStatus, HeatmapDay, HeatmapSummary, HeatmapWeekRow } from '../services/heatmap';
import { localDate } from '../services/model';
import { money, type Summary } from '../services/summary';
import { palettes, radius, space, type, useColors } from '../theme/tokens';
import { AppButton, AppCard } from './kit';
import { Amount, Label, Row } from './ui';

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

const STATUS_GLYPH: Record<DayStatus, string> = {
  'no-spend': '✓',
  'within-limit': '·',
  'over-limit': '!',
  future: '–',
};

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
        border: isDark ? '#4FD1A5' : '#16795A',
        bevel: isDark ? '#278A68' : '#0F533D',
      };
    case 'within-limit':
      return {
        bg: isDark ? palettes.dark.champagne : palettes.light.champagne,
        fg: isDark ? '#0B0E14' : '#FAF8F2',
        border: isDark ? palettes.dark.champagne : palettes.light.champagne,
        bevel: isDark ? '#9A782F' : '#4E3709',
      };
    case 'over-limit':
      return {
        bg: isDark ? palettes.dark.coral : palettes.light.coral,
        fg: isDark ? '#0B0E14' : '#FAF8F2',
        border: isDark ? palettes.dark.coral : palettes.light.coral,
        bevel: isDark ? '#B15149' : '#731E1A',
      };
    case 'future':
    default:
      return {
        bg: isDark ? palettes.dark.raised : palettes.light.raised,
        fg: isDark ? palettes.dark.secondary : palettes.light.secondary,
        border: isDark ? palettes.dark.edge : palettes.light.edge,
        bevel: isDark ? '#151A22' : '#D4D0C7',
      };
  }
}

/**
 * 3D extruded Brushed Gold isometric calendar/matrix plaque with a 3x3 gem grid.
 */
export function HeatmapCubeEmblem3D({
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
  const float = useSharedValue(0);
  const sway = useSharedValue(0);
  const pop = useSharedValue(1);
  const prevRate = useRef(noSpendRatePct);

  useEffect(() => {
    if (prevRate.current !== noSpendRatePct) {
      prevRate.current = noSpendRatePct;
      if (!reduced) {
        pop.value = 0.88;
        pop.value = withSpring(1, { damping: 12, stiffness: 250 });
      }
    }
  }, [noSpendRatePct, pop, reduced]);

  useEffect(() => {
    if (reduced || !animate) {
      float.value = 0;
      sway.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(9, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
        withTiming(-9, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 1650, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1650, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(float);
      cancelAnimation(sway);
      cancelAnimation(pop);
    };
  }, [animate, float, pop, reduced, sway]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 560 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: '8deg' },
      { scale: pop.value },
    ],
  }));

  const rimId = `hmRim_${uid}`;
  const faceId = `hmFace_${uid}`;
  const greenDot = heatmapColors('no-spend', isDark).bg;
  const goldDot = heatmapColors('within-limit', isDark).bg;
  const coralDot = heatmapColors('over-limit', isDark).bg;
  const dotColors = [
    greenDot,
    greenDot,
    goldDot,
    greenDot,
    coralDot,
    greenDot,
    goldDot,
    greenDot,
    greenDot,
  ];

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
        {/* Extruded 3D bottom plaque bevel */}
        <Rect x={12} y={18} width={56} height={52} rx={13} fill={`url(#${rimId})`} />
        {/* Main sculpted face */}
        <Rect
          x={12}
          y={13}
          width={56}
          height={52}
          rx={13}
          fill={`url(#${faceId})`}
          stroke={`url(#${rimId})`}
          strokeWidth={1.8}
        />
        {/* Calendar binder lugs */}
        <Rect x={24} y={8} width={6} height={11} rx={3} fill={`url(#${rimId})`} />
        <Rect x={50} y={8} width={6} height={11} rx={3} fill={`url(#${rimId})`} />
        {/* Recessed matrix bay */}
        <Rect x={18} y={22} width={44} height={36} rx={8} fill={c.canvas} stroke={c.edge} strokeOpacity={0.3} strokeWidth={1} />
        {/* Specular reflection streak */}
        <Path d="M55 17L24 59" stroke="#FFF2BE" strokeOpacity={0.2} strokeWidth={2} strokeLinecap="round" />
        {/* 3x3 gem dot matrix */}
        {dotColors.map((fillColor, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          return (
            <Rect
              key={idx}
              x={23 + col * 12}
              y={26 + row * 10}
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
}

/** 3D floating Brushed Gold calendar medallion for empty or celebratory states. */
export function HeatmapEmptyCalendar3D({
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
  const float = useSharedValue(0);
  const sway = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      float.value = 0;
      sway.value = 0;
      return;
    }
    float.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
        withTiming(3, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    sway.value = withRepeat(
      withSequence(
        withTiming(10, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
        withTiming(-10, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(float);
      cancelAnimation(sway);
    };
  }, [float, reduced, sway]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 600 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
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
        {/* Extruded circular medal bevel */}
        <Circle cx={48} cy={53} r={34} fill="#7C5114" />
        {/* Sculpted medallion face */}
        <Circle cx={48} cy={48} r={34} fill={`url(#${faceId})`} stroke={`url(#${rimId})`} strokeWidth={2.5} />
        {/* Calendar top rings */}
        <Rect x={34} y={10} width={6} height={11} rx={3} fill={`url(#${rimId})`} />
        <Rect x={56} y={10} width={6} height={11} rx={3} fill={`url(#${rimId})`} />
        {/* Inner orbital track */}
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
        <Path d="M64 25L31 71" stroke="#FFF2BE" strokeOpacity={0.2} strokeWidth={2.4} strokeLinecap="round" />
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
}

/** Faceted 3D emerald/gold crystal gem badge for active streaks. */
export function StreakFlame3D({
  size = 24,
  active = false,
}: {
  size?: number;
  active?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reduced || !active) {
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
        withTiming(0.96, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [active, pulse, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const jade = heatmapColors('no-spend', isDark).bg;
  const gradId = `gemGrad_${uid}`;

  return (
    <Animated.View style={[{ width: size, height: size }, animStyle]} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 28 28">
        <Defs>
          <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={active ? '#A7F3D0' : c.secondary} />
            <Stop offset="55%" stopColor={active ? jade : c.edge} />
            <Stop offset="100%" stopColor={active ? '#0F533D' : c.raised} />
          </LinearGradient>
        </Defs>
        <Path d="M14 2L24 11L14 26L4 11Z" fill={`url(#${gradId})`} stroke={active ? c.champagne : c.edge} strokeWidth={1.2} />
        <Path d="M14 2L19 11L14 26L9 11Z" fill="#FFFFFF" fillOpacity={0.18} />
        <Path d="M4 11H24" stroke="#FFFFFF" strokeOpacity={0.3} strokeWidth={1} />
      </Svg>
    </Animated.View>
  );
}

/** Smooth spring-fade transition wrapper for day detail switches and filter views. */
export function HeatmapSectionTransition({ children }: PropsWithChildren) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : 10);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
    translateY.value = withSpring(0, { damping: 18, stiffness: 240 });
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
    };
  }, [opacity, reduced, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
}

export function HeatmapMiniGrid({ heatmap }: { heatmap: HeatmapSummary }) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0.75);

  useEffect(() => {
    opacity.value = reduced ? 1 : withTiming(1, { duration: 240 });
  }, [opacity, reduced, heatmap.period]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const noSpendColor = heatmapColors('no-spend', isDark).bg;
  const withinColor = heatmapColors('within-limit', isDark).bg;
  const overColor = heatmapColors('over-limit', isDark).bg;

  return (
    <Animated.View style={[{ gap: 8 }, animStyle]}>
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
                return <View key={`pad-${rowIdx}-${colIdx}`} style={{ flex: 1, height: 15 }} />;
              }
              const palette = heatmapColors(day.status, isDark);
              return (
                <View
                  key={day.date}
                  style={{
                    flex: 1,
                    height: 15,
                    borderRadius: 4,
                    backgroundColor: palette.bg,
                    borderWidth: day.isToday ? 1.5 : 1,
                    borderBottomWidth: 2,
                    borderColor: day.isToday ? c.ink : palette.border,
                    borderBottomColor: day.isToday ? c.ink : palette.bevel,
                    opacity: day.status === 'future' ? 0.45 : 1,
                  }}
                />
              );
            })}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <LegendDot color={noSpendColor} label="₹0" textColor={c.secondary} />
        <LegendDot color={withinColor} label="Within" textColor={c.secondary} />
        <LegendDot color={overColor} label="Over" textColor={c.secondary} />
      </View>
    </Animated.View>
  );
}

function LegendDot({
  color,
  label,
  textColor,
}: {
  color: string;
  label: string;
  textColor: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <Text style={[type.tab, { color: textColor }]}>{label}</Text>
    </View>
  );
}

/** 3D gyroscope-tilting Brushed Gold hero card for the No-Spend Day Heatmap. */
export function HeatmapHeroCard({ heatmap }: { heatmap: HeatmapSummary }) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const enterOpacity = useSharedValue(reduced ? 1 : 0);
  const enterY = useSharedValue(reduced ? 0 : 12);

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
    enterOpacity.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) });
    enterY.value = withSpring(0, { damping: 18, stiffness: 220 });
    barNoSpend.value = withTiming(noSpendPct, { duration: 420, easing: Easing.out(Easing.cubic) });
    barWithin.value = withTiming(withinPct, { duration: 420, easing: Easing.out(Easing.cubic) });
    barOver.value = withTiming(overPct, { duration: 420, easing: Easing.out(Easing.cubic) });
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
      tiltX.value = 0;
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
        Gyroscope.setUpdateInterval(32);
        const clampTilt = (v: number) =>
          withSpring(Math.min(4, Math.max(-4, v * 5)), { overshootClamping: true });
        sub = Gyroscope.addListener((event) => {
          tiltX.value = clampTilt(event.x);
          tiltY.value = clampTilt(event.y);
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
  }, [focused, reduced, tiltX, tiltY]);

  const wrapStyle = useAnimatedStyle(() => ({
    opacity: enterOpacity.value,
    transform: [{ translateY: enterY.value }],
  }));

  const frameStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 22 }],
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
    <Animated.View style={[styles.cardWrap, wrapStyle]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.metallicFrame,
          {
            backgroundColor: c.metal,
            borderColor: c.champagne,
          },
          frameStyle,
        ]}
      >
        <Animated.View style={[styles.topGlint, { backgroundColor: c.champagne }, glintStyle]} />
        <View style={styles.grainWrap}>
          {Array.from({ length: 12 }, (_, i) => (
            <View key={i} style={[styles.grainLine, { backgroundColor: c.edge }]} />
          ))}
        </View>
      </Animated.View>

      <Row>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
          <HeatmapCubeEmblem3D
            size={52}
            noSpendRatePct={heatmap.noSpendRatePct}
            animate={heatmap.elapsedDays > 0}
          />
          <View style={{ gap: 2, flex: 1 }}>
            <Label small>{formatMonthTitle(heatmap.period)}</Label>
            <Text
              style={[
                type.amount,
                { color: noSpendBg, fontVariant: ['tabular-nums'] },
              ]}
            >
              {`${heatmap.noSpendCount} / ${heatmap.elapsedDays} days`}
            </Text>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Label small>Rate</Label>
          <Text style={[type.section, type.numeric, { color: c.champagne }]}>
            {`${heatmap.noSpendRatePct}%`}
          </Text>
        </View>
      </Row>

      {/* Proportional 3-segment day distribution bar */}
      <View
        style={{
          height: 8,
          borderRadius: 4,
          backgroundColor: c.canvas,
          borderWidth: 1,
          borderColor: c.edge,
          flexDirection: 'row',
          overflow: 'hidden',
        }}
      >
        {heatmap.noSpendCount > 0 && (
          <Animated.View
            style={[
              {
                height: '100%',
                backgroundColor: noSpendBg,
                borderRightWidth:
                  heatmap.withinLimitCount > 0 || heatmap.overLimitCount > 0 ? 2 : 0,
                borderRightColor: c.canvas,
              },
              segNoSpendStyle,
            ]}
          />
        )}
        {heatmap.withinLimitCount > 0 && (
          <Animated.View
            style={[
              {
                height: '100%',
                backgroundColor: withinBg,
                borderRightWidth: heatmap.overLimitCount > 0 ? 2 : 0,
                borderRightColor: c.canvas,
              },
              segWithinStyle,
            ]}
          />
        )}
        {heatmap.overLimitCount > 0 && (
          <Animated.View
            style={[
              {
                height: '100%',
                backgroundColor: overBg,
              },
              segOverStyle,
            ]}
          />
        )}
      </View>

      <Label small>{heatmapCoachTip(heatmap)}</Label>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 10,
          paddingTop: 4,
          borderTopWidth: 1,
          borderTopColor: c.raised,
        }}
      >
        <StatPill
          label="Current streak"
          value={`${heatmap.currentNoSpendStreak}d`}
          leading={<StreakFlame3D size={20} active={heatmap.currentNoSpendStreak > 0} />}
        />
        <StatPill label="Best streak" value={`${heatmap.bestNoSpendStreak}d`} />
        <StatPill
          label="Daily limit"
          value={
            heatmap.dailyLimitPaise !== null
              ? `${money(heatmap.dailyLimitPaise)}/day`
              : 'No daily limit'
          }
        />
      </View>
    </Animated.View>
  );
}

export const HeatmapHero3D = HeatmapHeroCard;

function StatPill({
  label,
  value,
  leading,
}: {
  label: string;
  value: string;
  leading?: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View
      style={{
        flexGrow: 1,
        minWidth: 92,
        backgroundColor: c.raised,
        borderRadius: radius.control,
        paddingHorizontal: 10,
        paddingVertical: 8,
        gap: 2,
      }}
    >
      <Label small>{label}</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {leading}
        <Text
          style={[type.body, { color: c.ink, fontWeight: '600', fontVariant: ['tabular-nums'] }]}
        >
          {value}
        </Text>
      </View>
    </View>
  );
}

function AnimatedWeekRow({
  week,
  rowIdx,
  selectedDate,
  filter,
  onSelectDay,
}: {
  week: HeatmapWeekRow;
  rowIdx: number;
  selectedDate: string;
  filter: HeatmapFilter;
  onSelectDay: (day: HeatmapDay) => void;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : 8);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    const delay = Math.min(rowIdx * 45, 225);
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }),
    );
    translateY.value = withDelay(delay, withSpring(0, { damping: 18, stiffness: 230 }));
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
    <Animated.View style={[{ flexDirection: 'row', gap: 5 }, rowStyle]}>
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
            onSelect={() => onSelectDay(day)}
          />
        );
      })}
    </Animated.View>
  );
}

function HeatmapTile({
  day,
  isDark,
  isSelected,
  matchesFilter,
  onSelect,
}: {
  day: HeatmapDay;
  isDark: boolean;
  isSelected: boolean;
  matchesFilter: boolean;
  onSelect: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const palette = heatmapColors(day.status, isDark);

  useEffect(() => {
    if (reduced) {
      scale.value = 1;
      return;
    }
    scale.value = withSpring(isSelected ? 1.05 : 1, { damping: 15, stiffness: 260 });
    return () => cancelAnimation(scale);
  }, [isSelected, reduced, scale]);

  const tileStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const cellAccessibility = `${day.date}, ${day.statusLabel}, ${
    day.spentPaise === 0 ? '₹0 spent' : `${money(day.spentPaise)} spent`
  }`;

  return (
    <Animated.View style={[{ flex: 1 }, tileStyle]}>
      <Pressable
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={cellAccessibility}
        accessibilityState={{ selected: isSelected }}
        onPress={onSelect}
        style={({ pressed }) => ({
          minHeight: 48,
          borderRadius: radius.control,
          backgroundColor: palette.bg,
          borderWidth: isSelected ? 2 : day.isToday ? 1.5 : 1,
          borderBottomWidth: isSelected ? 2 : 3,
          borderColor: isSelected ? c.ink : day.isToday ? c.champagne : palette.border,
          borderBottomColor: isSelected ? c.ink : palette.bevel,
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: 4,
          opacity: matchesFilter ? (pressed ? 0.82 : 1) : 0.22,
          transform: [{ translateY: pressed ? 1 : 0 }],
        })}
      >
        <Text
          style={[
            type.hint,
            {
              color: palette.fg,
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
              lineHeight: 16,
            },
          ]}
        >
          {day.day}
        </Text>
        <Text
          style={[
            type.tab,
            {
              color: palette.fg,
              fontWeight: '700',
              lineHeight: 14,
            },
          ]}
        >
          {STATUS_GLYPH[day.status]}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function HeatmapGrid({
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
    <AppCard>
      <Row>
        <Label heading>{formatMonthTitle(heatmap.period)}</Label>
        <Label small>Tap a day to inspect</Label>
      </Row>

      <View style={{ flexDirection: 'row', gap: 5 }}>
        {WEEKDAYS.map((dayLabel, idx) => (
          <View key={idx} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
            <Text style={[type.tab, { color: c.secondary }]}>{dayLabel}</Text>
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
            onSelectDay={onSelectDay}
          />
        ))}
      </View>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 12,
          paddingTop: 6,
          borderTopWidth: 1,
          borderTopColor: c.raised,
        }}
      >
        <LegendDot
          color={heatmapColors('no-spend', isDark).bg}
          label="₹0 spent"
          textColor={c.secondary}
        />
        <LegendDot
          color={heatmapColors('within-limit', isDark).bg}
          label="Within limit"
          textColor={c.secondary}
        />
        <LegendDot
          color={heatmapColors('over-limit', isDark).bg}
          label="Over limit"
          textColor={c.secondary}
        />
      </View>
    </AppCard>
  );
}

export function HeatmapDayDetail({
  day,
  records,
  summary,
  onPrevDay,
  onNextDay,
  onJumpToday,
  canPrev = false,
  canNext = false,
  showJumpToday = false,
}: {
  day: HeatmapDay | undefined;
  records: Summary['records'];
  summary: Summary;
  onPrevDay?: () => void;
  onNextDay?: () => void;
  onJumpToday?: () => void;
  canPrev?: boolean;
  canNext?: boolean;
  showJumpToday?: boolean;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();

  const spentRatio =
    day && day.dailyLimitPaise && day.dailyLimitPaise > 0
      ? Math.min(1, day.spentPaise / day.dailyLimitPaise)
      : 0;
  const barWidth = useSharedValue(reduced ? spentRatio * 100 : 0);

  useEffect(() => {
    if (!day) return;
    if (reduced) {
      barWidth.value = spentRatio * 100;
      return;
    }
    barWidth.value = 0;
    barWidth.value = withTiming(spentRatio * 100, {
      duration: 360,
      easing: Easing.out(Easing.cubic),
    });
    return () => cancelAnimation(barWidth);
  }, [barWidth, day?.date, reduced, spentRatio]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, barWidth.value))}%`,
  }));

  if (!day) return null;

  const palette = heatmapColors(day.status, isDark);
  const dayExpenses = records.filter(
    (r) =>
      !r.data.deletedAt &&
      r.data.type === 'expense' &&
      localDate(new Date(r.data.occurredAt)) === day.date,
  );

  return (
    <HeatmapSectionTransition key={day.date}>
      <AppCard>
        <Row>
          <View style={{ gap: 2, flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Label heading>{formatFriendlyDay(day.date)}</Label>
              {day.isToday && (
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: radius.control,
                    backgroundColor: c.raised,
                    borderWidth: 1,
                    borderColor: c.champagne,
                  }}
                >
                  <Text style={[type.tab, { color: c.champagne }]}>Today</Text>
                </View>
              )}
            </View>
            <Label small>
              {day.dailyLimitPaise !== null
                ? `Daily limit ${money(day.dailyLimitPaise)}`
                : 'No daily budget set'}
            </Label>
          </View>
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: radius.control,
              backgroundColor: palette.bg,
              borderWidth: 1,
              borderColor: palette.border,
            }}
          >
            <Text style={[type.tab, { color: palette.fg, fontWeight: '700' }]}>
              {`${STATUS_GLYPH[day.status]} ${day.statusLabel}`}
            </Text>
          </View>
        </Row>

        {(onPrevDay || onNextDay) && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {onPrevDay && (
              <AppButton
                label="‹ Prev"
                hintLabel="Previous day"
                disabled={!canPrev}
                silent
                onPress={onPrevDay}
              />
            )}
            {showJumpToday && onJumpToday && (
              <AppButton
                label="Today"
                hintLabel="Jump to today"
                silent
                onPress={onJumpToday}
              />
            )}
            {onNextDay && (
              <AppButton
                label="Next ›"
                hintLabel="Next day"
                disabled={!canNext}
                silent
                onPress={onNextDay}
              />
            )}
          </View>
        )}

        {day.status === 'future' ? (
          <Label small>Upcoming day — no expenses logged yet.</Label>
        ) : day.spentPaise === 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <HeatmapEmptyCalendar3D size={52} celebrate />
            <View style={{ gap: 2, flex: 1 }}>
              <Label tone="champagne">₹0 spent — No-spend day</Label>
              <Label small>Zero expenses recorded on this day.</Label>
            </View>
          </View>
        ) : (
          <View style={{ gap: space.gap }}>
            <Row>
              <Label small>{`${day.txCount} ${day.txCount === 1 ? 'expense' : 'expenses'}`}</Label>
              <Amount value={day.spentPaise} />
            </Row>
            {day.dailyLimitPaise !== null && (
              <View
                style={{
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: c.canvas,
                  borderWidth: 1,
                  borderColor: c.edge,
                  overflow: 'hidden',
                }}
              >
                <Animated.View
                  style={[
                    {
                      height: '100%',
                      borderRadius: 3,
                      backgroundColor: palette.bg,
                    },
                    barStyle,
                  ]}
                />
              </View>
            )}
            {day.overByPaise > 0 && (
              <Label tone="coral" small>
                {`Over daily limit by ${money(day.overByPaise)}`}
              </Label>
            )}
            <View style={{ gap: 6 }}>
              {dayExpenses.map((row) => {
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
                      backgroundColor: pressed ? c.metal : c.raised,
                      borderRadius: radius.control,
                      borderWidth: 1,
                      borderColor: pressed ? c.champagne : 'transparent',
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      gap: 2,
                    })}
                  >
                    <Row>
                      <Label>{categoryName}</Label>
                      <Amount value={netPaise} />
                    </Row>
                    {!!detailText && <Label small>{detailText}</Label>}
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {day.status !== 'future' && (
          <AppButton
            label="Log expense"
            hintLabel="Add a transaction"
            onPress={() => router.push('/quick-add')}
          />
        )}
      </AppCard>
    </HeatmapSectionTransition>
  );
}

const styles = StyleSheet.create({
  cardWrap: {
    borderRadius: radius.card,
    padding: space.gutter,
    gap: 10,
    position: 'relative',
  },
  metallicFrame: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  topGlint: {
    height: 2,
    width: '60%',
    alignSelf: 'center',
    opacity: 0.75,
  },
  grainWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'space-evenly',
    opacity: 0.06,
  },
  grainLine: {
    height: 1,
    width: '100%',
  },
});
