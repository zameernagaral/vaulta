import {
  memo,
  type PropsWithChildren,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { AppState, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from 'expo-router';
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
import type { MonthClock, PaceItem, PaceStatus } from '../services/burnRate';
import { money } from '../services/summary';
import { palettes, radius, space, type, useColors } from '../theme/tokens';
import { AppButton, AppCard } from './kit';
import { Amount, Label, Row } from './ui';

export function paceTone(status: PaceStatus): keyof typeof palettes.dark {
  if (status === 'over' || status === 'critical') return 'coral';
  if (status === 'fast') return 'amber';
  return 'champagne';
}

function coachTip(item: PaceItem, clock: MonthClock): string {
  if (clock.kind === 'past') {
    return item.spentPaise <= item.limitPaise
      ? `Finished ${money(item.limitPaise - item.spentPaise)} under budget.`
      : `Finished ${money(item.spentPaise - item.limitPaise)} over budget.`;
  }
  if (clock.kind === 'future') {
    return item.spentPaise > 0
      ? `Early spend logged before month starts (${money(item.spentPaise)}).`
      : `Aim for ${money(item.idealDailyPaise)}/day once the month begins.`;
  }
  if (item.status === 'over') {
    return `Limit exceeded by ${money(item.spentPaise - item.limitPaise)} — pause or adjust limit.`;
  }
  const daysWord = clock.daysRemaining === 1 ? 'day' : 'days';
  if (item.status === 'critical' || item.status === 'fast') {
    return `Stay under ${money(item.safeDailyPaise)}/day for the next ${clock.daysRemaining} ${daysWord} to finish on budget.`;
  }
  return `You're under pace — ${money(item.safeDailyPaise)}/day available for the next ${clock.daysRemaining} ${daysWord}.`;
}

type EmblemProps = {
  size?: number;
  status?: PaceStatus;
  usedPct?: number;
  elapsedPct?: number;
  animate?: boolean;
};

/**
 * 3D extruded Brushed Gold Chrono-Speedometer with dual concentric arcs
 * (calendar elapsed vs. spend progress) and a spring-animated needle.
 */
export function PaceGaugeEmblem3D({
  size = 56,
  status = 'on-track',
  usedPct = 0,
  elapsedPct = 50,
  animate = true,
}: EmblemProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const sway = useSharedValue(0);
  const float = useSharedValue(0);
  const pop = useSharedValue(1);
  const prevStatus = useRef(status);

  // Map 0%..100%+ spend onto -110deg..+110deg speedometer sweep
  const targetAngle = -110 + Math.max(0, Math.min(110, usedPct)) * 2;
  const needleAngle = useSharedValue(reduced ? targetAngle : -110);

  useEffect(() => {
    needleAngle.value = reduced
      ? targetAngle
      : withSpring(targetAngle, { damping: 13, stiffness: 150 });
    return () => cancelAnimation(needleAngle);
  }, [needleAngle, reduced, targetAngle]);

  useEffect(() => {
    if (prevStatus.current !== status) {
      prevStatus.current = status;
      if (!reduced) {
        pop.value = 0.86;
        pop.value = withSpring(1, { damping: 12, stiffness: 260 });
      }
    }
  }, [pop, reduced, status]);

  useEffect(() => {
    if (reduced || !animate) {
      sway.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(10, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
        withTiming(-10, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(sway);
      cancelAnimation(float);
      cancelAnimation(pop);
    };
  }, [animate, float, pop, reduced, sway]);

  const emblemStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 560 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: '8deg' },
      { scale: pop.value },
    ],
  }));

  const needleStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: needleAngle.value + 'deg' }],
  }));

  const isHot = status === 'critical' || status === 'over';
  const isFast = status === 'fast';
  const accentColor = isHot ? c.coral : isFast ? c.amber : c.champagne;
  const edgeId = `paceEdge_${uid}`;
  const faceId = `paceFace_${uid}`;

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

  // Sweep math in 80x80 viewBox centered at (40, 40)
  const outerR = 26;
  const outerC = 2 * Math.PI * outerR;
  const arcSpan = outerC * (220 / 360);
  const elapsedLen = arcSpan * Math.max(0, Math.min(1, elapsedPct / 100));

  const innerR = 20;
  const innerC = 2 * Math.PI * innerR;
  const innerSpan = innerC * (220 / 360);
  const spentLen = innerSpan * Math.max(0.04, Math.min(1, usedPct / 100));

  const needleLength = Math.round(size * 0.28);

  return (
    <Animated.View
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, emblemStyle]}
      accessible={false}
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
        </Defs>
        {/* 3D extruded bevel depth */}
        <Circle cx={40} cy={43.5} r={33} fill={`url(#${edgeId})`} />
        {/* Sculpted metallic bezel */}
        <Circle
          cx={40}
          cy={39}
          r={33}
          fill={`url(#${faceId})`}
          stroke={accentColor}
          strokeWidth={1.8}
        />
        {/* Recessed obsidian dial */}
        <Circle cx={40} cy={39} r={29} fill={c.canvas} stroke={c.edge} strokeOpacity={0.35} strokeWidth={1} />
        {/* Specular highlight streak */}
        <Path
          d="M54 17L24 58"
          stroke="#FFF2BE"
          strokeOpacity={0.22}
          strokeWidth={2}
          strokeLinecap="round"
        />
        {/* Outer track + calendar-elapsed arc */}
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
        {/* Inner spend progress arc */}
        <Circle
          cx={40}
          cy={39}
          r={innerR}
          fill="none"
          stroke={accentColor}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeDasharray={`${spentLen} ${innerC}`}
          transform="rotate(160 40 39)"
        />
        {/* Engraved ticks */}
        <Path d="M40 12V16M15 39H19M65 39H61" stroke={c.secondary} strokeWidth={1.5} strokeLinecap="round" />
      </Svg>
      {/* Spring-animated 3D needle overlay rotated around dial center */}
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
            width: 3,
            height: needleLength,
            borderRadius: 1.5,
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
  );
}

/** Compact 3D dual-ring chronometer medallion for category cards. */
export function PaceOrb3D({
  size = 48,
  usedPct,
  elapsedPct,
  status,
  animate = true,
}: {
  size?: number;
  usedPct: number;
  elapsedPct: number;
  status: PaceStatus;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);
  const isHot = status === 'critical' || status === 'over';

  useEffect(() => {
    if (!isHot || reduced || !animate) {
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 1050, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 1050, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [animate, isHot, pulse, reduced]);

  const wrapStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const accent = c[paceTone(status)];
  const r = 19;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(1, usedPct / 100)));
  const elapsedAngle = (Math.max(0, Math.min(100, elapsedPct)) / 100) * 360;
  const ringGradId = `orbGrad_${uid}`;

  return (
    <Animated.View
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, wrapStyle]}
      accessible={false}
    >
      <Svg width={size} height={size} viewBox="0 0 52 52">
        <Defs>
          <LinearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={accent} />
            <Stop offset="100%" stopColor={c.champagne} />
          </LinearGradient>
        </Defs>
        {/* Extruded bevel */}
        <Circle cx={26} cy={28} r={23} fill={c.edge} fillOpacity={0.35} />
        <Circle cx={26} cy={26} r={23} fill={c.raised} stroke={accent} strokeWidth={1.2} />
        <Circle cx={26} cy={26} r={r} fill="none" stroke={c.canvas} strokeWidth={4.5} />
        <Circle
          cx={26}
          cy={26}
          r={r}
          fill="none"
          stroke={`url(#${ringGradId})`}
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 26 26)"
        />
        {/* Calendar pace tick notch */}
        <Path
          d="M26 3.5V9"
          stroke={c.champagne}
          strokeWidth={2}
          strokeLinecap="round"
          transform={`rotate(${elapsedAngle} 26 26)`}
        />
      </Svg>
      <Text
        style={[
          type.tab,
          type.numeric,
          {
            position: 'absolute',
            color: accent,
            fontSize: 11,
            fontWeight: '700',
          },
        ]}
      >
        {`${usedPct}%`}
      </Text>
    </Animated.View>
  );
}

/** 3D floating Brushed Gold chronometer model for empty or all-clear states. */
export function PaceEmptyChrono3D({
  size = 88,
  celebrate = false,
}: {
  size?: number;
  celebrate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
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

  const rimId = `emptyRim_${uid}`;
  const faceId = `emptyFace_${uid}`;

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
        {/* Pocket-watch crown */}
        <Rect x={42} y={8} width={12} height={8} rx={3} fill={`url(#${rimId})`} />
        <Circle cx={48} cy={8} r={5} fill="none" stroke={`url(#${rimId})`} strokeWidth={2.5} />
        {/* Extruded bevel */}
        <Circle cx={48} cy={55} r={34} fill="#7C5114" />
        {/* Main sculpted chrono housing */}
        <Circle cx={48} cy={51} r={34} fill={`url(#${faceId})`} stroke={`url(#${rimId})`} strokeWidth={2.5} />
        {/* Orbiting dashed dial */}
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
        {/* Specular reflection */}
        <Path d="M64 27L31 74" stroke="#FFF2BE" strokeOpacity={0.22} strokeWidth={2.5} strokeLinecap="round" />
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
}

/** Progress track showing budget spent vs a champagne Today diamond marker at elapsedPct%. */
export function PaceBar({
  item,
  clock,
  showLegend = false,
}: {
  item: PaceItem;
  clock: MonthClock;
  showLegend?: boolean;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const fillTarget = Math.max(0, Math.min(1, item.usedRatio));
  const fillProgress = useSharedValue(reduced ? fillTarget : 0);
  const markerPulse = useSharedValue(1);
  const isAhead = clock.kind === 'current' && item.usedPct > clock.elapsedPct;

  useEffect(() => {
    fillProgress.value = reduced ? fillTarget : withTiming(fillTarget, { duration: 420 });
    return () => cancelAnimation(fillProgress);
  }, [fillProgress, fillTarget, reduced]);

  useEffect(() => {
    if (!isAhead || reduced) {
      markerPulse.value = 1;
      return;
    }
    markerPulse.value = withRepeat(
      withSequence(
        withTiming(1.18, { duration: 900, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => cancelAnimation(markerPulse);
  }, [isAhead, markerPulse, reduced]);

  const fillStyle = useAnimatedStyle(() => ({
    width: (fillProgress.value * 100 + '%') as `${number}%`,
  }));

  const pinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: '45deg' }, { scale: markerPulse.value }],
  }));

  const fillColor =
    item.status === 'over' || item.status === 'critical'
      ? c.coral
      : item.status === 'fast'
        ? c.amber
        : c.secondary;

  const markerLeft = `${Math.max(3, Math.min(97, clock.elapsedPct))}%` as `${number}%`;

  return (
    <View
      accessible
      accessibilityLabel={`${item.name}: ${item.usedPct}% used, month ${clock.elapsedPct}% elapsed, ${item.statusLabel}`}
      style={{ gap: 6 }}
    >
      <View style={styles.barWrap}>
        {clock.kind === 'current' && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.todayDiamond,
              {
                left: markerLeft,
                backgroundColor: c.champagne,
                borderColor: c.canvas,
              },
              pinStyle,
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
          <Animated.View style={[styles.trackFill, { backgroundColor: fillColor }, fillStyle]} />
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
            ? `${item.usedPct}% spent · ${clock.elapsedPct}% month`
            : `${item.usedPct}% spent`}
        </Label>
        <Label small tone={paceTone(item.status)}>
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
}

/** Staggered spring-slide + fade entrance for category pace cards. */
export function PaceCardTransition({
  index,
  children,
}: PropsWithChildren<{ index: number }>) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : 14);
  const scale = useSharedValue(reduced ? 1 : 0.97);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      scale.value = 1;
      return;
    }
    const delay = Math.min(index, 6) * 45;
    opacity.value = withDelay(delay, withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) }));
    translateY.value = withDelay(delay, withSpring(0, { damping: 17, stiffness: 220 }));
    scale.value = withDelay(delay, withSpring(1, { damping: 17, stiffness: 220 }));
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
      cancelAnimation(scale);
    };
  }, [index, opacity, reduced, scale, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
}

/** Smooth spring-fade transition wrapper for filtered section switches. */
export function PaceSectionTransition({ children }: PropsWithChildren) {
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

  return <Animated.View style={[{ gap: 12 }, animStyle]}>{children}</Animated.View>;
}

/** 3D gyroscope-tilting metallic Burn-Rate hero card with live speedometer & coach tip. */
export function BurnRateHero3D({
  overall,
  clock,
  fastCount,
  onTrackCount,
}: {
  overall: PaceItem;
  clock: MonthClock;
  fastCount: number;
  onTrackCount: number;
}) {
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const { width, fontScale } = useWindowDimensions();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const enterOpacity = useSharedValue(reduced ? 1 : 0);
  const enterY = useSharedValue(reduced ? 0 : 12);

  useEffect(() => {
    if (reduced) {
      enterOpacity.value = 1;
      enterY.value = 0;
      return;
    }
    enterOpacity.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) });
    enterY.value = withSpring(0, { damping: 18, stiffness: 220 });
    return () => {
      cancelAnimation(enterOpacity);
      cancelAnimation(enterY);
    };
  }, [enterOpacity, enterY, reduced]);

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
      { perspective: 800 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 22 }],
  }));

  const stacked = width / fontScale < 340;
  const tone = paceTone(overall.status);
  const paceMultiplier =
    clock.kind === 'current' && Number.isFinite(overall.paceRatio) && overall.paceRatio > 0
      ? `${overall.paceRatio.toFixed(2)}× pace`
      : null;

  return (
    <Animated.View style={[styles.cardWrap, wrapStyle]}>
      <Animated.View
        pointerEvents="none"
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
        <View style={styles.grainWrap}>
          {Array.from({ length: 14 }, (_, i) => (
            <View key={i} style={[styles.grainLine, { backgroundColor: c.edge }]} />
          ))}
        </View>
      </Animated.View>

      <Row>
        <View style={styles.headerLeft}>
          <Row>
            <Label small>Monthly burn pace</Label>
            {paceMultiplier && (
              <View
                style={[
                  styles.badge,
                  { backgroundColor: c.raised, borderColor: c[tone] },
                ]}
              >
                <Text style={[type.tab, type.numeric, { color: c[tone] }]}>
                  {paceMultiplier}
                </Text>
              </View>
            )}
          </Row>
          <Text style={[type.section, { color: c[tone] }]}>{overall.statusLabel}</Text>
          <Label>{overall.headline}</Label>
        </View>
        <PaceGaugeEmblem3D
          size={62}
          status={overall.status}
          usedPct={overall.usedPct}
          elapsedPct={clock.elapsedPct}
          animate
        />
      </Row>

      <PaceBar item={overall} clock={clock} showLegend />

      <View
        style={[
          styles.coachBanner,
          { backgroundColor: c.raised, borderColor: c.edge },
        ]}
      >
        <Label small tone={tone}>
          {coachTip(overall, clock)}
        </Label>
      </View>

      <View
        style={{
          gap: 12,
          paddingTop: 6,
          borderTopWidth: 1,
          borderTopColor: c.raised,
          flexDirection: stacked ? 'column' : 'row',
        }}
      >
        <View style={{ flexGrow: 1, flexBasis: stacked ? 'auto' : 0, gap: 4 }}>
          <Label small>Daily burn</Label>
          <Amount value={overall.dailyBurnPaise} />
        </View>
        <View style={{ flexGrow: 1, flexBasis: stacked ? 'auto' : 0, gap: 4 }}>
          <Label small>Ideal pace</Label>
          <Amount value={overall.idealDailyPaise} />
        </View>
        <View style={{ flexGrow: 1, flexBasis: stacked ? 'auto' : 0, gap: 4 }}>
          <Label small>Projected</Label>
          <Amount value={overall.projectedMonthEndPaise} />
        </View>
      </View>

      <Row>
        <Label small>
          {fastCount > 0
            ? `${fastCount} ${fastCount === 1 ? 'category' : 'categories'} ahead of pace`
            : 'All budgeted categories on pace'}
        </Label>
        <Label small>{`${onTrackCount} on pace`}</Label>
      </Row>

      {overall.projectedOverrunPaise > 0 && clock.kind === 'current' && (
        <Label small tone={tone}>
          {`At current pace, projected ${money(overall.projectedOverrunPaise)} over monthly budget`}
        </Label>
      )}
    </Animated.View>
  );
}

/** Interactive category pace card with 3D orb, expandable forecast coach, and 1-tap limit adjustment. */
export const PaceCategoryCard = memo(function PaceCategoryCard({
  item,
  clock,
  index,
  onAdjustLimit,
}: {
  item: PaceItem;
  clock: MonthClock;
  index: number;
  onAdjustLimit: (categoryId: string) => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const tone = paceTone(item.status);
  const [expanded, setExpanded] = useState(
    item.status === 'critical' || item.status === 'over',
  );
  const drawerOpacity = useSharedValue(expanded ? 1 : 0);
  const drawerY = useSharedValue(expanded ? 0 : -6);

  useEffect(() => {
    if (!expanded) {
      drawerOpacity.value = 0;
      drawerY.value = -6;
      return;
    }
    if (reduced) {
      drawerOpacity.value = 1;
      drawerY.value = 0;
      return;
    }
    drawerOpacity.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) });
    drawerY.value = withSpring(0, { damping: 18, stiffness: 240 });
    return () => {
      cancelAnimation(drawerOpacity);
      cancelAnimation(drawerY);
    };
  }, [drawerOpacity, drawerY, expanded, reduced]);

  const drawerStyle = useAnimatedStyle(() => ({
    opacity: drawerOpacity.value,
    transform: [{ translateY: drawerY.value }],
  }));

  const toggleDetails = () => {
    setExpanded((prev) => !prev);
  };

  return (
    <PaceCardTransition index={index}>
      <AppCard>
        <Row>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <PaceOrb3D
              size={46}
              usedPct={item.usedPct}
              elapsedPct={clock.elapsedPct}
              status={item.status}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <Label heading>{item.name}</Label>
              <Label small tone={tone}>
                {item.statusLabel}
              </Label>
            </View>
          </View>
          <AppButton
            label={expanded ? 'Hide' : 'Details'}
            hintLabel={
              expanded ? `Hide pace details for ${item.name}` : `Show pace details for ${item.name}`
            }
            onPress={toggleDetails}
          />
        </Row>

        <Label small>{item.headline}</Label>

        <PaceBar item={item} clock={clock} />

        <Row>
          <View style={{ gap: 2 }}>
            <Label small>Spent / Limit</Label>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Amount value={item.spentPaise} />
              <Label small>of</Label>
              <Amount value={item.limitPaise} />
            </View>
          </View>
          <AppButton
            label="Adjust limit"
            hintLabel={`Adjust budget limit for ${item.name}`}
            onPress={() => onAdjustLimit(item.id)}
          />
        </Row>

        {expanded && (
          <Animated.View
            style={[
              styles.coachBanner,
              { backgroundColor: c.raised, borderColor: c.edge, gap: 8 },
              drawerStyle,
            ]}
          >
            <Row>
              <Label small>{`Burn ${money(item.dailyBurnPaise)}/day`}</Label>
              <Label small>{`Ideal ${money(item.idealDailyPaise)}/day`}</Label>
              <Label small>{`Safe ${money(item.safeDailyPaise)}/day`}</Label>
            </Row>
            <Label small tone={tone}>
              {coachTip(item, clock)}
            </Label>
            {item.status !== 'on-track' && clock.kind === 'current' && (
              <Label small tone={tone}>
                {item.status === 'over'
                  ? `Over limit by ${money(item.spentPaise - item.limitPaise)}`
                  : item.projectedDaysUntilEmpty !== null &&
                      item.projectedDaysUntilEmpty < clock.daysRemaining
                    ? `Runs out in ${item.projectedDaysUntilEmpty} ${item.projectedDaysUntilEmpty === 1 ? 'day' : 'days'} at current pace`
                    : item.projectedOverrunPaise > 0
                      ? `Projected ${money(item.projectedOverrunPaise)} over limit`
                      : `Burning ${item.deltaPct}% ahead of month`}
              </Label>
            )}
          </Animated.View>
        )}
      </AppCard>
    </PaceCardTransition>
  );
});

const styles = StyleSheet.create({
  cardWrap: {
    padding: space.gutter,
    gap: 12,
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
  grainWrap: {
    position: 'absolute',
    right: -24,
    top: 0,
    transform: [{ rotate: '-32deg' }],
  },
  grainLine: {
    width: 190,
    height: 1,
    marginTop: 6,
    opacity: 0.14,
  },
  headerLeft: {
    flex: 1,
    gap: 4,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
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
    zIndex: 2,
  },
  track: {
    position: 'relative',
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    overflow: 'hidden',
  },
  trackFill: {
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
  coachBanner: {
    padding: 12,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: 4,
  },
});
