import {
  memo,
  type PropsWithChildren,
  useEffect,
  useId,
  useRef,
} from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from 'expo-router';
import { Gyroscope } from 'expo-sensors';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
} from 'react-native-svg';
import {
  formatRunwayLabel,
  type MonthClock,
  type PaceItem,
  type PaceSimulation,
  type PaceStatus,
} from '../services/burnRate';
import { money } from '../services/summary';
import { palettes, radius, space, type, useColors } from '../theme/tokens';
import { Amount, Label, Row } from './ui';

export type StageModel = 'gauge' | 'hourglass';

const SNAPPY_SPRING = { damping: 19, stiffness: 290, mass: 0.65 } as const;
const NEEDLE_SPRING = { damping: 17, stiffness: 250, mass: 0.7 } as const;
const PRESS_SPRING = { damping: 20, stiffness: 420, mass: 0.55 } as const;

export function paceTone(status: PaceStatus): keyof typeof palettes.dark {
  if (status === 'over' || status === 'critical') return 'coral';
  if (status === 'fast') return 'amber';
  return 'champagne';
}

export function paceCoachLine(
  item: PaceItem,
  clock: MonthClock,
  sim: PaceSimulation | null = null,
): string {
  if (sim) {
    return sim.onBudget
      ? `At ${money(sim.targetDailyPaise)}/day, finish ${money(sim.projectedDeltaPaise)} under budget.`
      : `At ${money(sim.targetDailyPaise)}/day, finish ${money(Math.abs(sim.projectedDeltaPaise))} over budget.`;
  }
  if (clock.kind === 'past') {
    return item.spentPaise <= item.limitPaise
      ? `Finished ${money(item.limitPaise - item.spentPaise)} under budget.`
      : `Finished ${money(item.spentPaise - item.limitPaise)} over budget.`;
  }
  if (clock.kind === 'future') {
    return item.spentPaise > 0
      ? `Early spend of ${money(item.spentPaise)} logged.`
      : `Aim for ${money(item.idealDailyPaise)}/day once the month starts.`;
  }
  if (item.status === 'over') {
    return `Over limit by ${money(item.spentPaise - item.limitPaise)} — pause or adjust.`;
  }
  const daysWord = clock.daysRemaining === 1 ? 'day' : 'days';
  if (item.status === 'critical' || item.status === 'fast') {
    return `Stay under ${money(item.safeDailyPaise)}/day for ${clock.daysRemaining} ${daysWord} to finish on budget.`;
  }
  return `On track with ${clock.daysRemaining} ${daysWord} left in the month.`;
}

type EmblemProps = {
  size?: number;
  status?: PaceStatus;
  usedPct?: number;
  elapsedPct?: number;
  animate?: boolean;
  stage?: boolean;
};

/**
 * 3D extruded Brushed Gold Chrono-Speedometer with single-clock GPU idle motion,
 * dual concentric arcs, orbital Today pip, and critically-damped spring needle.
 */
export const PaceGaugeEmblem3D = memo(function PaceGaugeEmblem3D({
  size = 56,
  status = 'on-track',
  usedPct = 0,
  elapsedPct = 50,
  animate = true,
  stage = false,
}: EmblemProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  const pop = useSharedValue(1);
  const prevStatus = useRef(status);

  const targetAngle = -110 + Math.max(0, Math.min(110, usedPct)) * 2;
  const needleAngle = useSharedValue(reduced ? targetAngle : -110);

  useEffect(() => {
    needleAngle.value = reduced ? targetAngle : withSpring(targetAngle, NEEDLE_SPRING);
    return () => cancelAnimation(needleAngle);
  }, [needleAngle, reduced, targetAngle]);

  useEffect(() => {
    if (prevStatus.current !== status) {
      prevStatus.current = status;
      if (!reduced) {
        pop.value = 0.92;
        pop.value = withSpring(1, SNAPPY_SPRING);
      }
    }
  }, [pop, reduced, status]);

  useEffect(() => {
    if (reduced || !animate || !focused) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
        withTiming(-1, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(phase);
      cancelAnimation(pop);
    };
  }, [animate, focused, phase, pop, reduced]);

  const emblemStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 640 },
      { translateY: phase.value * (stage ? -3.5 : -2) },
      { rotateY: phase.value * (stage ? 7 : 8) + 'deg' },
      { rotateX: stage ? '9deg' : '7deg' },
      { scale: pop.value },
    ],
  }));

  const needleStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: needleAngle.value + 'deg' }],
  }));

  const shadowStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: interpolate(phase.value, [-1, 1], [1.05, 0.88]) }],
    opacity: interpolate(phase.value, [-1, 1], [0.38, 0.2]),
  }));

  const isHot = status === 'critical' || status === 'over';
  const isFast = status === 'fast';
  const accentColor = isHot ? c.coral : isFast ? c.amber : c.champagne;
  const edgeId = `paceEdge_${uid}`;
  const faceId = `paceFace_${uid}`;
  const glassId = `paceGlass_${uid}`;

  const edgeStops: readonly [string, string][] = isHot
    ? [
        ['0%', '#6B1F1B'],
        ['35%', c.coral],
        ['70%', '#7E2823'],
        ['100%', c.coral],
      ]
    : isFast
      ? [
          ['0%', '#75460B'],
          ['35%', c.amber],
          ['70%', '#8B5410'],
          ['100%', c.amber],
        ]
      : [
          ['0%', '#6C4B16'],
          ['35%', c.champagne],
          ['70%', '#845D1E'],
          ['100%', c.champagne],
        ];

  const faceStops: readonly [string, string][] = [
    ['0%', c.raised],
    ['55%', c.metal],
    ['100%', c.canvas],
  ];

  const outerR = 26;
  const outerC = 2 * Math.PI * outerR;
  const arcSpan = outerC * (220 / 360);
  const elapsedClamped = Math.max(0, Math.min(1, elapsedPct / 100));
  const elapsedLen = arcSpan * elapsedClamped;

  const innerR = 20;
  const innerC = 2 * Math.PI * innerR;
  const innerSpan = innerC * (220 / 360);
  const spentLen = innerSpan * Math.max(0.04, Math.min(1, usedPct / 100));

  const pipDeg = 160 + 220 * elapsedClamped;
  const pipRad = (pipDeg * Math.PI) / 180;
  const pipX = 40 + outerR * Math.cos(pipRad);
  const pipY = 39 + outerR * Math.sin(pipRad);

  const needleLength = Math.round(size * 0.29);

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }} accessible={false}>
      <Animated.View
        renderToHardwareTextureAndroid
        style={[
          { width: size, height: size, alignItems: 'center', justifyContent: 'center' },
          emblemStyle,
        ]}
      >
        <Svg width={size} height={size} viewBox="0 0 80 80">
          <Defs>
            <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
              {edgeStops.map(([offset, color]) => (
                <Stop key={offset} offset={offset} stopColor={color} />
              ))}
            </LinearGradient>
            <LinearGradient id={faceId} x1="15%" y1="0%" x2="85%" y2="100%">
              {faceStops.map(([offset, color]) => (
                <Stop key={offset} offset={offset} stopColor={color} />
              ))}
            </LinearGradient>
            <LinearGradient id={glassId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FFF7D6" stopOpacity="0.34" />
              <Stop offset="55%" stopColor="#FFF7D6" stopOpacity="0.06" />
              <Stop offset="100%" stopColor="#FFF7D6" stopOpacity="0" />
            </LinearGradient>
          </Defs>
          {stage && (
            <>
              <Rect x={35} y={1.5} width={10} height={5} rx={2} fill={`url(#${edgeId})`} />
              <Circle
                cx={40}
                cy={39}
                r={37}
                fill="none"
                stroke={accentColor}
                strokeOpacity={0.18}
                strokeWidth={1}
                strokeDasharray="3 5"
              />
            </>
          )}
          <Circle cx={40} cy={43.8} r={33} fill={`url(#${edgeId})`} />
          <Circle
            cx={40}
            cy={39}
            r={33}
            fill={`url(#${faceId})`}
            stroke={accentColor}
            strokeWidth={stage ? 2.1 : 1.8}
          />
          <Circle
            cx={40}
            cy={39}
            r={29}
            fill={c.canvas}
            stroke={c.edge}
            strokeOpacity={0.35}
            strokeWidth={1}
          />
          <Path
            d="M16 32 A26 26 0 0 1 64 26 L58 34 A20 20 0 0 0 22 36 Z"
            fill={`url(#${glassId})`}
          />
          <Path
            d="M54 17L24 58"
            stroke="#FFF2BE"
            strokeOpacity={0.22}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Circle
            cx={40}
            cy={39}
            r={outerR}
            fill="none"
            stroke={c.edge}
            strokeOpacity={0.3}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeDasharray={`${arcSpan} ${outerC}`}
            transform="rotate(160 40 39)"
          />
          <Circle
            cx={40}
            cy={39}
            r={outerR}
            fill="none"
            stroke={c.champagne}
            strokeOpacity={0.85}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeDasharray={`${elapsedLen} ${outerC}`}
            transform="rotate(160 40 39)"
          />
          <Circle
            cx={pipX}
            cy={pipY}
            r={stage ? 3.2 : 2.5}
            fill={c.champagne}
            stroke={c.canvas}
            strokeWidth={1}
          />
          <Circle
            cx={40}
            cy={39}
            r={innerR}
            fill="none"
            stroke={accentColor}
            strokeWidth={3.8}
            strokeLinecap="round"
            strokeDasharray={`${spentLen} ${innerC}`}
            transform="rotate(160 40 39)"
          />
          <Path
            d="M40 12V16M15 39H19M65 39H61M21 21L24 24M59 21L56 24"
            stroke={c.secondary}
            strokeOpacity={0.8}
            strokeWidth={1.4}
            strokeLinecap="round"
          />
        </Svg>
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              width: size,
              height: size,
              alignItems: 'center',
              justifyContent: 'center',
            },
            needleStyle,
          ]}
        >
          <View
            style={{
              width: stage ? 4 : 3,
              height: needleLength,
              borderRadius: 2,
              backgroundColor: accentColor,
              marginBottom: needleLength * 0.72,
            }}
          />
        </Animated.View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: Math.max(8, size * 0.16),
            height: Math.max(8, size * 0.16),
            borderRadius: 99,
            backgroundColor: accentColor,
            borderWidth: 1.5,
            borderColor: c.canvas,
          }}
        />
      </Animated.View>
      {stage && (
        <View style={{ alignItems: 'center', marginTop: -4 }}>
          <Animated.View
            style={[
              {
                width: size * 0.58,
                height: 10,
                borderRadius: 99,
                backgroundColor: accentColor,
              },
              shadowStyle,
            ]}
          />
          <View
            style={{
              width: size * 0.74,
              height: 4,
              borderRadius: 99,
              marginTop: -4,
              backgroundColor: c.raised,
              borderWidth: 1,
              borderColor: c.edge,
              opacity: 0.65,
            }}
          />
        </View>
      )}
    </View>
  );
});

/**
 * 3D Brushed Gold Runway Hourglass model with single-clock GPU idle sway
 * and lightweight falling gold sand particle.
 */
export const PaceRunwayHourglass3D = memo(function PaceRunwayHourglass3D({
  size = 148,
  status = 'on-track',
  usedPct = 0,
  animate = true,
}: {
  size?: number;
  status?: PaceStatus;
  usedPct?: number;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  const grainFall = useSharedValue(0);

  useEffect(() => {
    if (reduced || !animate || !focused) {
      cancelAnimation(phase);
      cancelAnimation(grainFall);
      phase.value = 0;
      grainFall.value = 0;
      return;
    }
    phase.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.sin) }),
        withTiming(-1, { duration: 2000, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    grainFall.value = withRepeat(
      withTiming(1, { duration: 850, easing: Easing.linear }),
      -1,
      false,
    );
    return () => {
      cancelAnimation(phase);
      cancelAnimation(grainFall);
    };
  }, [animate, focused, grainFall, phase, reduced]);

  const modelStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 640 },
      { translateY: phase.value * -3.5 },
      { rotateY: phase.value * 6.5 + 'deg' },
      { rotateX: '8deg' },
    ],
  }));

  const grainStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(grainFall.value, [0, 1], [-8, 15]) }],
    opacity: interpolate(grainFall.value, [0, 0.2, 0.85, 1], [0, 1, 1, 0]),
  }));

  const shadowStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: interpolate(phase.value, [-1, 1], [1.05, 0.88]) }],
    opacity: interpolate(phase.value, [-1, 1], [0.38, 0.2]),
  }));

  const accent = c[paceTone(status)];
  const clampedUsed = Math.max(0, Math.min(100, usedPct));
  const remainFrac = Math.max(0.06, (100 - clampedUsed) / 100);
  const spentFrac = Math.max(0.08, clampedUsed / 100);

  const topSandTopY = 48 - remainFrac * 20;
  const topSandHalfW = Math.max(3, remainFrac * 18);
  const botSandTopY = 74 - spentFrac * 18;

  const brassId = `hgBrass_${uid}`;
  const sandId = `hgSand_${uid}`;
  const glassId = `hgGlass_${uid}`;

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }} accessible={false}>
      <Animated.View
        renderToHardwareTextureAndroid
        style={[
          { width: size, height: size, alignItems: 'center', justifyContent: 'center' },
          modelStyle,
        ]}
      >
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id={brassId} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#7A5418" />
              <Stop offset="35%" stopColor="#F4DA92" />
              <Stop offset="70%" stopColor="#9C6F24" />
              <Stop offset="100%" stopColor="#E8C574" />
            </LinearGradient>
            <LinearGradient id={sandId} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#FFF0B8" />
              <Stop offset="55%" stopColor={accent} />
              <Stop offset="100%" stopColor="#8A5E18" />
            </LinearGradient>
            <LinearGradient id={glassId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.03" />
            </LinearGradient>
          </Defs>

          <Rect x={23} y={16} width={4} height={68} rx={2} fill={`url(#${brassId})`} />
          <Rect x={73} y={16} width={4} height={68} rx={2} fill={`url(#${brassId})`} />

          <Path
            d="M30 20 H70 C70 36 55 44 52 50 C55 56 70 64 70 80 H30 C30 64 45 56 48 50 C45 44 30 36 30 20 Z"
            fill={c.canvas}
            stroke={c.edge}
            strokeOpacity={0.55}
            strokeWidth={1.6}
          />
          <Path
            d="M32 22 H68 C67 35 54 43 51 49 C54 55 67 63 68 78 H32 C33 63 46 55 49 49 C46 43 33 35 32 22 Z"
            fill={`url(#${glassId})`}
          />

          {clampedUsed < 100 && (
            <Polygon
              points={`${50 - topSandHalfW},${topSandTopY} ${50 + topSandHalfW},${topSandTopY} 50,49`}
              fill={`url(#${sandId})`}
            />
          )}

          {clampedUsed < 100 && (
            <Path
              d="M50 49 V72"
              stroke={accent}
              strokeOpacity={0.65}
              strokeWidth={1.5}
              strokeDasharray="2 3"
            />
          )}

          <Path d={`M33 78 Q50 ${botSandTopY - 4} 67 78 Z`} fill={`url(#${sandId})`} />

          <Path
            d="M35 25 C35 33 41 39 45 44"
            stroke="#FFF4CC"
            strokeOpacity={0.4}
            strokeWidth={1.8}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M35 75 C35 67 41 61 45 56"
            stroke="#FFF4CC"
            strokeOpacity={0.3}
            strokeWidth={1.5}
            strokeLinecap="round"
            fill="none"
          />

          <Rect x={19} y={13} width={62} height={7} rx={3.5} fill={`url(#${brassId})`} />
          <Ellipse cx={50} cy={13.5} rx={30} ry={2.2} fill="#FFF2BE" fillOpacity={0.4} />
          <Rect x={19} y={80} width={62} height={8} rx={3.5} fill={`url(#${brassId})`} />
          <Rect x={22} y={86} width={56} height={3} rx={1.5} fill="#5C3D10" fillOpacity={0.7} />
        </Svg>

        {clampedUsed < 100 && !reduced && animate && focused && (
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                width: 4,
                height: 4,
                borderRadius: 2,
                backgroundColor: accent,
              },
              grainStyle,
            ]}
          />
        )}
      </Animated.View>
      <View style={{ alignItems: 'center', marginTop: -4 }}>
        <Animated.View
          style={[
            {
              width: size * 0.56,
              height: 10,
              borderRadius: 99,
              backgroundColor: accent,
            },
            shadowStyle,
          ]}
        />
        <View
          style={{
            width: size * 0.72,
            height: 4,
            borderRadius: 99,
            marginTop: -4,
            backgroundColor: c.raised,
            borderWidth: 1,
            borderColor: c.edge,
            opacity: 0.65,
          }}
        />
      </View>
    </View>
  );
});

/** 3D floating Brushed Gold chronometer model for empty states. */
export const PaceEmptyChrono3D = memo(function PaceEmptyChrono3D({
  size = 96,
  celebrate = false,
}: {
  size?: number;
  celebrate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);

  useEffect(() => {
    if (reduced || !focused) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
        withTiming(-1, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    return () => cancelAnimation(phase);
  }, [focused, phase, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 600 },
      { translateY: phase.value * -4 },
      { rotateY: phase.value * 8 + 'deg' },
      { rotateX: '6deg' },
    ],
  }));

  const rimId = `emptyRim_${uid}`;
  const faceId = `emptyFace_${uid}`;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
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
        <Rect x={42} y={8} width={12} height={8} rx={3} fill={`url(#${rimId})`} />
        <Circle cx={48} cy={8} r={5} fill="none" stroke={`url(#${rimId})`} strokeWidth={2.5} />
        <Circle cx={48} cy={55} r={34} fill="#7C5114" />
        <Circle
          cx={48}
          cy={51}
          r={34}
          fill={`url(#${faceId})`}
          stroke={`url(#${rimId})`}
          strokeWidth={2.5}
        />
        <Circle
          cx={48}
          cy={51}
          r={26}
          fill="none"
          stroke={c.champagne}
          strokeOpacity={0.45}
          strokeDasharray="4 4"
          strokeWidth={1.6}
        />
        <Path
          d="M64 27L31 74"
          stroke="#FFF2BE"
          strokeOpacity={0.22}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        {celebrate ? (
          <Path
            d="M36 52L44 60L61 42"
            fill="none"
            stroke={c.champagne}
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <>
            <Path d="M48 51V35" stroke={c.champagne} strokeWidth={3} strokeLinecap="round" />
            <Path d="M48 51L59 57" stroke={c.secondary} strokeWidth={2.5} strokeLinecap="round" />
            <Circle cx={48} cy={51} r={3.5} fill={c.champagne} />
          </>
        )}
      </Svg>
    </Animated.View>
  );
});

/**
 * 100% GPU-compositor progress bar (scaleX transform, zero per-frame layout passes)
 * showing budget spent vs a champagne Today diamond marker.
 */
export const PaceBar = memo(function PaceBar({
  item,
  clock,
  showLegend = false,
  overrideUsedPct,
  overrideStatus,
  animate = true,
}: {
  item: PaceItem;
  clock: MonthClock;
  showLegend?: boolean;
  overrideUsedPct?: number;
  overrideStatus?: PaceStatus;
  animate?: boolean;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const effectivePct = overrideUsedPct ?? item.usedPct;
  const effectiveStatus = overrideStatus ?? item.status;
  const fillTarget = Math.max(0, Math.min(1, effectivePct / 100));
  const fillProgress = useSharedValue(reduced || !animate ? fillTarget : 0);

  useEffect(() => {
    fillProgress.value =
      reduced || !animate ? fillTarget : withSpring(fillTarget, SNAPPY_SPRING);
    return () => cancelAnimation(fillProgress);
  }, [animate, fillProgress, fillTarget, reduced]);

  // GPU-only transform (no per-frame Yoga layout recalculation)
  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: fillProgress.value }],
  }));

  const fillColor =
    effectiveStatus === 'over' || effectiveStatus === 'critical'
      ? c.coral
      : effectiveStatus === 'fast'
        ? c.amber
        : c.champagne;

  const markerLeft = `${Math.max(3, Math.min(97, clock.elapsedPct))}%` as `${number}%`;

  return (
    <View
      accessible
      accessibilityLabel={`${item.name}: ${effectivePct}% used, month ${clock.elapsedPct}% elapsed, ${item.statusLabel}`}
      style={{ gap: 6, width: '100%' }}
    >
      <View style={styles.barWrap}>
        {clock.kind === 'current' && (
          <View
            pointerEvents="none"
            style={[
              styles.todayDiamond,
              {
                left: markerLeft,
                backgroundColor: c.champagne,
                borderColor: c.canvas,
              },
            ]}
          />
        )}
        <View
          style={[
            styles.track,
            {
              backgroundColor: c.canvas,
              borderColor: c.edge,
            },
          ]}
        >
          <Animated.View
            style={[
              styles.trackFill,
              { backgroundColor: fillColor, transformOrigin: 'left' },
              fillStyle,
            ]}
          />
          {clock.kind === 'current' && (
            <View
              style={[
                styles.paceMarker,
                {
                  left: markerLeft,
                  backgroundColor: c.champagne,
                  borderColor: c.canvas,
                },
              ]}
            />
          )}
        </View>
      </View>
      <Row>
        <Label small>
          {clock.kind === 'current'
            ? `${effectivePct}% spent · ${clock.elapsedPct}% month`
            : `${effectivePct}% spent`}
        </Label>
        <Label small tone={paceTone(effectiveStatus)}>
          {item.statusLabel}
        </Label>
      </Row>
      {showLegend && (
        <Row>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: fillColor }]} />
            <Label small>Spent so far</Label>
          </View>
          {clock.kind === 'current' && (
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendDot,
                  { backgroundColor: c.champagne, transform: [{ rotate: '45deg' }] },
                ]}
              />
              <Label small>{`Today · Day ${clock.dayOfMonth}`}</Label>
            </View>
          )}
        </Row>
      )}
    </View>
  );
});

/** Borderless horizontal target switcher (Monthly + Categories with status dots). */
export const PaceTargetSwitcher = memo(function PaceTargetSwitcher({
  items,
  selectedId,
  onSelect,
}: {
  items: readonly PaceItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const c = useColors();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.switcherContent}
    >
      {items.map((item) => {
        const active = item.id === selectedId;
        const dotColor = c[paceTone(item.status)];
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`Inspect ${item.name} pace`}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onSelect(item.id);
            }}
            style={[
              styles.switcherPill,
              {
                backgroundColor: active ? c.raised : 'transparent',
                borderColor: active ? dotColor : c.edge,
                opacity: active ? 1 : 0.78,
              },
            ]}
          >
            <View style={[styles.switcherDot, { backgroundColor: dotColor }]} />
            <Text
              numberOfLines={1}
              style={[
                type.tab,
                {
                  color: active ? c.ink : c.secondary,
                  fontWeight: active ? '700' : '600',
                },
              ]}
            >
              {item.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

/** 3D tactile beveled metallic keycap button with snappy spring compression & haptic feedback. */
export const PaceKeycap3D = memo(function PaceKeycap3D({
  label,
  active = false,
  accessibilityLabel,
  onPress,
  tone = 'champagne',
}: {
  label: string;
  active?: boolean;
  accessibilityLabel?: string;
  onPress: () => void;
  tone?: keyof typeof palettes.dark;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const pressDepth = useSharedValue(0);

  const capStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: pressDepth.value }],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPressIn={() => {
        if (!reduced) pressDepth.value = withSpring(2.5, PRESS_SPRING);
      }}
      onPressOut={() => {
        if (!reduced) pressDepth.value = withSpring(0, PRESS_SPRING);
      }}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={styles.keycapSlot}
    >
      <View
        pointerEvents="none"
        style={[
          styles.keycapBase,
          {
            backgroundColor: active ? c[tone] : c.edge,
            opacity: active ? 0.55 : 0.3,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.keycapTop,
          {
            backgroundColor: active ? c.raised : c.metal,
            borderColor: active ? c[tone] : c.edge,
          },
          capStyle,
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            type.tab,
            {
              color: active ? c[tone] : c.secondary,
              fontWeight: active ? '700' : '600',
            },
          ]}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

/** Hick's Law 3-keycap What-If pace strip (-₹100/d, Now, +₹100/d). */
export const PaceWhatIfKeycaps = memo(function PaceWhatIfKeycaps({
  simDeltaPaise,
  onAdjust,
  onReset,
}: {
  simDeltaPaise: number;
  onAdjust: (deltaPaise: number) => void;
  onReset: () => void;
}) {
  return (
    <View style={styles.keycapRow}>
      <PaceKeycap3D
        label="-₹100/d"
        accessibilityLabel="Simulate spending 100 rupees less per day"
        onPress={() => onAdjust(-10_000)}
      />
      <PaceKeycap3D
        label={simDeltaPaise === 0 ? 'Now' : 'Reset'}
        active={simDeltaPaise === 0}
        accessibilityLabel="Reset pace simulation"
        onPress={onReset}
      />
      <PaceKeycap3D
        label="+₹100/d"
        accessibilityLabel="Simulate spending 100 rupees more per day"
        onPress={() => onAdjust(10_000)}
      />
    </View>
  );
});

/** Lightweight entrance wrapper (used only on initial mount, never remounted on switch). */
export function PaceSectionTransition({ children }: PropsWithChildren) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : 8);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) });
    translateY.value = withSpring(0, SNAPPY_SPRING);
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

/**
 * Pure Hick's Law minimalist 3D Burn-Rate stage — stays mounted across target switches
 * so the Gyroscope, 3D needle, and GPU PaceBar glide smoothly with zero remount jank.
 */
export const BurnRateStage3D = memo(function BurnRateStage3D({
  item,
  clock,
  model,
  sim,
  onFlipModel,
}: {
  item: PaceItem;
  clock: MonthClock;
  model: StageModel;
  sim: PaceSimulation | null;
  onFlipModel: () => void;
}) {
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();

  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const flipDeg = useSharedValue(0);
  const switchScale = useSharedValue(1);
  const prevId = useRef(item.id);

  const activeStatus = sim ? sim.status : item.status;
  const activeUsedPct = sim ? sim.projectedUsedPct : item.usedPct;
  const tone = paceTone(activeStatus);

  // Subtle GPU-only micro-pulse when switching targets (no unmount/remount)
  useEffect(() => {
    if (prevId.current !== item.id) {
      prevId.current = item.id;
      if (!reduced) {
        switchScale.value = 0.97;
        switchScale.value = withSpring(1, SNAPPY_SPRING);
      }
    }
  }, [item.id, reduced, switchScale]);

  // Throttled 20Hz Gyroscope with deadband filter to keep JS bridge quiet
  useEffect(() => {
    if (!focused || reduced) return;
    let live = true;
    let sub: ReturnType<typeof Gyroscope.addListener> | undefined;
    let lastX = 0;
    let lastY = 0;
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
        Gyroscope.setUpdateInterval(50);
        sub = Gyroscope.addListener((event) => {
          const nx = Math.min(4, Math.max(-4, event.x * 4.2));
          const ny = Math.min(4, Math.max(-4, event.y * 4.2));
          if (Math.abs(nx - lastX) < 0.08 && Math.abs(ny - lastY) < 0.08) return;
          lastX = nx;
          lastY = ny;
          tiltX.value = withSpring(nx, { damping: 20, stiffness: 180, overshootClamping: true });
          tiltY.value = withSpring(ny, { damping: 20, stiffness: 180, overshootClamping: true });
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

  const handleFlip = () => {
    void Haptics.selectionAsync().catch(() => {});
    onFlipModel();
    if (!reduced) {
      // Enter cleanly from -72deg -> 0deg so the newly flipped 3D model swings smoothly into view
      flipDeg.value = -72;
      flipDeg.value = withSpring(0, SNAPPY_SPRING);
    }
  };

  const frameStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 850 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 24 }],
  }));

  const modelFlipStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateY: flipDeg.value + 'deg' },
      { scale: switchScale.value },
    ],
  }));

  const eyebrow =
    clock.kind === 'current'
      ? `${item.name.toUpperCase()} · DAY ${clock.dayOfMonth} OF ${clock.daysInMonth}`
      : `${item.name.toUpperCase()} PACE`;

  const heroValue = sim
    ? sim.targetDailyPaise
    : clock.kind === 'current'
      ? item.status === 'over'
        ? item.spentPaise - item.limitPaise
        : item.safeDailyPaise
      : Math.max(0, item.limitPaise - item.spentPaise);

  const heroCaption = sim
    ? 'Simulated daily spend'
    : clock.kind === 'current'
      ? item.status === 'over'
        ? 'Over limit'
        : 'Safe to spend / day'
      : clock.kind === 'past'
        ? item.spentPaise <= item.limitPaise
          ? 'Saved under budget'
          : 'Finished over budget'
        : 'Monthly budget ready';

  const runwayText = formatRunwayLabel(item, clock);

  return (
    <View style={styles.stageCard}>
      <Animated.View
        pointerEvents="none"
        renderToHardwareTextureAndroid
        style={[
          styles.metallicFrame,
          {
            backgroundColor: c.metal,
            borderColor: c[tone],
          },
          frameStyle,
        ]}
      >
        <Animated.View style={[styles.topGlint, { backgroundColor: c[tone] }, glintStyle]} />
        <View style={[styles.sheenBand, { backgroundColor: c.edge }]} />
      </Animated.View>

      {/* 1. Minimal uppercase eyebrow */}
      <Text style={[type.tab, styles.eyebrow, { color: c.secondary }]}>{eyebrow}</Text>

      {/* 2. Centered 3D model on pedestal (tap to flip Speedometer <-> Hourglass) */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          model === 'gauge' ? 'Flip to 3D runway hourglass' : 'Flip to 3D pace speedometer'
        }
        onPress={handleFlip}
        style={styles.modelStage}
      >
        <Animated.View style={modelFlipStyle}>
          {model === 'gauge' ? (
            <PaceGaugeEmblem3D
              size={148}
              status={activeStatus}
              usedPct={activeUsedPct}
              elapsedPct={clock.elapsedPct}
              animate
              stage
            />
          ) : (
            <PaceRunwayHourglass3D
              size={148}
              status={activeStatus}
              usedPct={activeUsedPct}
              animate
            />
          )}
        </Animated.View>
        <Text style={[type.tab, { color: c.secondary, opacity: 0.72 }]}>
          {model === 'gauge' ? 'Tap model · Hourglass' : 'Tap model · Gauge'}
        </Text>
      </Pressable>

      {/* 3. Single Hero Metric + Quiet Runway Pill */}
      <View style={styles.heroCenter}>
        <Text style={[type.hint, { color: c.secondary, textAlign: 'center' }]}>{heroCaption}</Text>
        <Amount value={heroValue} hero align="center" />
        <View style={[styles.runwayPill, { backgroundColor: c.raised, borderColor: c[tone] }]}>
          <Text style={[type.tab, { color: c[tone] }]}>
            {`${item.statusLabel} · ${runwayText}`}
          </Text>
        </View>
      </View>

      {/* 4. One Plain-English Takeaway Line */}
      <Text style={[type.hint, { color: c.secondary, textAlign: 'center', paddingHorizontal: 8 }]}>
        {paceCoachLine(item, clock, sim)}
      </Text>

      {/* Hairline GPU PaceBar */}
      <PaceBar
        item={item}
        clock={clock}
        overrideUsedPct={sim ? sim.projectedUsedPct : undefined}
        overrideStatus={sim ? sim.status : undefined}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  stageCard: {
    paddingVertical: 22,
    paddingHorizontal: space.gutter,
    alignItems: 'center',
    gap: 16,
  },
  metallicFrame: {
    position: 'absolute',
    inset: 0,
    overflow: 'hidden',
    borderRadius: radius.card,
    borderWidth: 1,
  },
  topGlint: {
    height: 1.5,
    width: '48%',
    alignSelf: 'center',
    opacity: 0.75,
  },
  sheenBand: {
    position: 'absolute',
    right: -36,
    top: -12,
    width: 140,
    height: 220,
    opacity: 0.05,
    transform: [{ rotate: '-28deg' }],
  },
  eyebrow: {
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  modelStage: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 168,
    minWidth: 168,
  },
  heroCenter: {
    alignItems: 'center',
    gap: 6,
  },
  runwayPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    marginTop: 2,
  },
  switcherContent: {
    gap: 8,
    paddingVertical: 2,
  },
  switcherPill: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 99,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  switcherDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  barWrap: {
    position: 'relative',
    paddingTop: 6,
  },
  todayDiamond: {
    position: 'absolute',
    top: 0,
    width: 8,
    height: 8,
    marginLeft: -4,
    borderWidth: 1,
    transform: [{ rotate: '45deg' }],
    zIndex: 2,
  },
  track: {
    position: 'relative',
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    overflow: 'hidden',
  },
  trackFill: {
    width: '100%',
    height: '100%',
  },
  paceMarker: {
    position: 'absolute',
    top: -1,
    bottom: -1,
    width: 3,
    marginLeft: -1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  keycapRow: {
    flexDirection: 'row',
    gap: 8,
  },
  keycapSlot: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
  },
  keycapBase: {
    position: 'absolute',
    left: 1,
    right: 1,
    bottom: 2,
    height: 12,
    borderRadius: radius.control,
  },
  keycapTop: {
    minHeight: 42,
    paddingHorizontal: 8,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
});
