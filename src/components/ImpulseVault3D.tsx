import { memo, type PropsWithChildren, useEffect, useId, useRef } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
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
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { cooldownProgress } from '../services/impulses';
import type { Impulse } from '../services/model';
import { money } from '../services/summary';
import { radius, space, type, useColors } from '../theme/tokens';
import { AppButton } from './kit';
import { Amount, Choices, Label, Row } from './ui';

type EmblemProps = {
  size?: number;
  active?: boolean;
  animate?: boolean;
};

/** 3D extruded Brushed Gold / Obsidian vault hourglass medallion with specular glint and sway. */
export function ImpulseVaultEmblem3D({ size = 48, active = true, animate = true }: EmblemProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const sway = useSharedValue(0);
  const float = useSharedValue(0);
  const pop = useSharedValue(1);
  const prevActive = useRef(active);

  useEffect(() => {
    if (prevActive.current !== active) {
      prevActive.current = active;
      if (!reduced) {
        pop.value = 0.86;
        pop.value = withSpring(1, { damping: 12, stiffness: 260 });
      }
    }
  }, [active, pop, reduced]);

  useEffect(() => {
    if (reduced || !animate) {
      sway.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(12, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
        withTiming(-12, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-3, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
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
      { perspective: 540 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: '8deg' },
      { scale: pop.value },
    ],
  }));

  const height = Math.round((size * 84) / 80);
  const rimId = `impRim_${uid}`;
  const faceId = `impFace_${uid}`;
  const sandId = `impSand_${uid}`;

  return (
    <Animated.View style={[{ width: size, height }, emblemStyle]} accessible={false}>
      <Svg width={size} height={height} viewBox="0 0 80 84">
        <Defs>
          <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={active ? '#7C5114' : '#2F3744'} />
            <Stop offset="35%" stopColor={active ? '#F7D986' : '#8491A2'} />
            <Stop offset="70%" stopColor={active ? '#8E5F1A' : '#434D5D'} />
            <Stop offset="100%" stopColor={active ? '#EAC46E' : '#7A8597'} />
          </LinearGradient>
          <LinearGradient id={faceId} x1="10%" y1="0%" x2="90%" y2="100%">
            <Stop offset="0%" stopColor="#232A35" />
            <Stop offset="55%" stopColor="#171C25" />
            <Stop offset="100%" stopColor="#0B0E14" />
          </LinearGradient>
          <LinearGradient id={sandId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF2BE" />
            <Stop offset="50%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#BF882E" />
          </LinearGradient>
        </Defs>
        <Circle cx={40} cy={44} r={36} fill={`url(#${rimId})`} />
        <Circle
          cx={40}
          cy={40}
          r={36}
          fill={`url(#${faceId})`}
          stroke={active ? '#E8C574' : '#8491A2'}
          strokeWidth={1.6}
        />
        <Circle
          cx={40}
          cy={40}
          r={30}
          fill="none"
          stroke={active ? '#FFF1BB' : '#BBC3CF'}
          strokeOpacity={active ? 0.42 : 0.25}
          strokeDasharray="3 4"
          strokeWidth={1.4}
        />
        <Path
          d="M54 16L24 62"
          stroke="#FFF2BE"
          strokeOpacity={active ? 0.35 : 0.14}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Rect x={24} y={20} width={32} height={4} rx={2} fill={`url(#${sandId})`} />
        <Rect x={24} y={56} width={32} height={4} rx={2} fill={`url(#${sandId})`} />
        <Path
          d="M28 24 L52 24 L42 40 L52 56 L28 56 L38 40 Z"
          fill="none"
          stroke={`url(#${sandId})`}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        <Path d="M32 54 L48 54 L42 44 L38 44 Z" fill={`url(#${sandId})`} />
      </Svg>
    </Animated.View>
  );
}

type SavingsJarProps = {
  size?: number;
  fillRatio: number;
  targetRatio?: number;
  animate?: boolean;
};

/** 3D sculpted glass & brushed-gold Savings Goal jar with animated champagne liquid fill. */
export function SavingsJar3D({
  size = 54,
  fillRatio,
  targetRatio,
  animate = true,
}: SavingsJarProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const clampedStart = Math.max(0, Math.min(1, fillRatio));
  const clampedEnd = Math.max(0, Math.min(1, targetRatio ?? fillRatio));
  const level = useSharedValue(reduced || !animate ? clampedEnd : clampedStart);
  const shimmer = useSharedValue(0);

  useEffect(() => {
    if (reduced || !animate) {
      level.value = clampedEnd;
      shimmer.value = 0;
      return;
    }
    level.value = withTiming(clampedEnd, { duration: 540, easing: Easing.out(Easing.cubic) });
    shimmer.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(level);
      cancelAnimation(shimmer);
    };
  }, [animate, clampedEnd, level, reduced, shimmer]);

  const liquidStyle = useAnimatedStyle(() => ({
    height: `${Math.round(level.value * 100)}%`,
  }));

  const meniscusStyle = useAnimatedStyle(() => ({
    opacity: 0.65 + shimmer.value * 0.35,
  }));

  const height = Math.round(size * 1.18);
  const lidId = `jarLid_${uid}`;
  const glassId = `jarGlass_${uid}`;
  const pct = Math.min(100, Math.floor(clampedEnd * 100));

  return (
    <View style={{ width: size, height, alignItems: 'center', justifyContent: 'flex-end' }}>
      {/* Extruded brushed-gold jar lid */}
      <View style={{ width: Math.round(size * 0.72), height: Math.round(height * 0.17), zIndex: 2 }}>
        <Svg width="100%" height="100%" viewBox="0 0 44 12">
          <Defs>
            <LinearGradient id={lidId} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#8E5F1A" />
              <Stop offset="35%" stopColor="#FFF2BE" />
              <Stop offset="70%" stopColor="#E8C574" />
              <Stop offset="100%" stopColor="#7C5114" />
            </LinearGradient>
          </Defs>
          <Rect x={2} y={1} width={40} height={10} rx={3} fill={`url(#${lidId})`} />
          <Path d="M8 3V9 M14 3V9 M20 3V9 M26 3V9 M32 3V9 M36 3V9" stroke="#7C5114" strokeWidth={1.1} />
        </Svg>
      </View>

      {/* Glass jar body */}
      <View
        style={[
          styles.jar3dBody,
          {
            width: size,
            height: Math.round(height * 0.83),
            borderColor: c.champagne,
            backgroundColor: c.canvas,
          },
        ]}
      >
        <Animated.View style={[styles.jar3dLiquid, { backgroundColor: c.champagne }, liquidStyle]}>
          <Animated.View style={[styles.jar3dMeniscus, meniscusStyle]} />
        </Animated.View>

        {/* Glass specular highlight overlay */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 56 54">
            <Defs>
              <LinearGradient id={glassId} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                <Stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.04" />
                <Stop offset="100%" stopColor="#0B0E14" stopOpacity="0.2" />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={56} height={54} rx={12} fill={`url(#${glassId})`} />
            <Path d="M9 8V44" stroke="#FFF2BE" strokeOpacity={0.35} strokeWidth={2.2} strokeLinecap="round" />
          </Svg>
        </View>

        <View style={styles.jar3dLabelWrap}>
          <Text style={[type.tab, { color: pct >= 55 ? c.canvas : c.champagne, fontWeight: '700' }]}>
            ₹
          </Text>
          <Text
            style={[
              type.tab,
              type.numeric,
              { color: pct >= 55 ? c.canvas : c.ink, fontSize: 11, lineHeight: 13 },
            ]}
          >
            {pct}%
          </Text>
        </View>
      </View>
    </View>
  );
}

/** 3D beveled circular cool-down progress dial showing 48h timer or ready check. */
export function CooldownRing3D({
  progress,
  isReady,
  size = 52,
}: {
  progress: number;
  isReady: boolean;
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (!isReady || reduced) {
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [isReady, pulse, reduced]);

  const wrapStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const clamped = Math.max(0, Math.min(1, progress));
  const r = 20;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - clamped);
  const ringId = `ringGrad_${uid}`;

  return (
    <Animated.View
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, wrapStyle]}
      accessible={false}
    >
      <Svg width={size} height={size} viewBox="0 0 52 52">
        <Defs>
          <LinearGradient id={ringId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF2BE" />
            <Stop offset="55%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#BF882E" />
          </LinearGradient>
        </Defs>
        <Circle cx={26} cy={26} r={24} fill={c.raised} stroke={isReady ? c.champagne : c.edge} strokeWidth={1} />
        <Circle cx={26} cy={26} r={r} fill="none" stroke={c.canvas} strokeWidth={4.5} />
        <Circle
          cx={26}
          cy={26}
          r={r}
          fill="none"
          stroke={`url(#${ringId})`}
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 26 26)"
        />
      </Svg>
      <Text
        style={[
          type.tab,
          type.numeric,
          {
            position: 'absolute',
            color: isReady ? c.champagne : c.ink,
            fontSize: 11,
            fontWeight: '700',
          },
        ]}
      >
        {isReady ? '✓' : '48h'}
      </Text>
    </Animated.View>
  );
}

/** Smooth spring-fade entrance wrapper for composer and tab transitions. */
export function ImpulseSectionTransition({ children }: PropsWithChildren) {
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

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={[{ gap: 16 }, style]}>{children}</Animated.View>;
}

type HeroProps = {
  totalSavedPaise: number;
  readyCount: number;
  coolingCount: number;
  skippedCount: number;
  boughtCount?: number;
  composerOpen: boolean;
  onToggleComposer: () => void;
};

/** 3D gyroscope-tilting Brushed Gold hero card; tilts frame & glint while keeping ₹ steady. */
export function ImpulseVaultHero({
  totalSavedPaise,
  readyCount,
  coolingCount,
  skippedCount,
  boughtCount = 0,
  composerOpen,
  onToggleComposer,
}: HeroProps) {
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  const resolvedTotal = skippedCount + boughtCount;
  const winRatio = resolvedTotal > 0 ? skippedCount / resolvedTotal : 0;
  const barProgress = useSharedValue(reduced ? winRatio : 0);

  useEffect(() => {
    barProgress.value = reduced ? winRatio : withTiming(winRatio, { duration: 420 });
    return () => cancelAnimation(barProgress);
  }, [barProgress, reduced, winRatio]);

  useEffect(() => {
    if (!focused || reduced) {
      tiltX.value = 0;
      tiltY.value = 0;
      return;
    }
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

  const frameStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 800 },
      { rotateX: `${tiltX.value}deg` },
      { rotateY: `${tiltY.value}deg` },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 20 }],
  }));

  const winFillStyle = useAnimatedStyle(() => ({
    width: `${Math.round(barProgress.value * 100)}%`,
  }));

  const isEmpty =
    totalSavedPaise === 0 && readyCount === 0 && coolingCount === 0 && boughtCount === 0;

  return (
    <View style={styles.heroWrap}>
      {/* Tilting 3D metallic frame; foreground ₹ amount stays still */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.metallicFrame,
          {
            backgroundColor: c.metal,
            borderColor: readyCount > 0 ? c.champagne : c.edge,
          },
          frameStyle,
        ]}
      >
        <Animated.View style={[styles.glint, { backgroundColor: c.champagne }, glintStyle]} />
        <View style={styles.grainWrap}>
          {Array.from({ length: 12 }, (_, i) => (
            <View key={i} style={[styles.grainLine, { backgroundColor: c.edge }]} />
          ))}
        </View>
      </Animated.View>

      <Row>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
          <ImpulseVaultEmblem3D size={54} active={readyCount > 0 || totalSavedPaise > 0} animate />
          <View style={{ gap: 2, flex: 1 }}>
            <Label small>Saved by waiting</Label>
            <Amount hero value={totalSavedPaise} />
          </View>
        </View>
      </Row>

      <View style={styles.pillRow}>
        <View
          style={[
            styles.statPill,
            {
              backgroundColor: c.raised,
              borderColor: readyCount > 0 ? c.champagne : c.edge,
            },
          ]}
        >
          <Text style={[type.tab, { color: readyCount > 0 ? c.champagne : c.secondary }]}>
            Ready
          </Text>
          <Text style={[type.body, type.numeric, { color: c.ink, fontWeight: '700' }]}>
            {readyCount}
          </Text>
        </View>
        <View style={[styles.statPill, { backgroundColor: c.raised, borderColor: c.edge }]}>
          <Text style={[type.tab, { color: c.secondary }]}>Cooling</Text>
          <Text style={[type.body, type.numeric, { color: c.ink, fontWeight: '700' }]}>
            {coolingCount}
          </Text>
        </View>
        <View style={[styles.statPill, { backgroundColor: c.raised, borderColor: c.edge }]}>
          <Text style={[type.tab, { color: c.secondary }]}>Wins</Text>
          <Text style={[type.body, type.numeric, { color: c.ink, fontWeight: '700' }]}>
            {skippedCount}
          </Text>
        </View>
      </View>

      {isEmpty ? (
        <View style={[styles.flowStrip, { backgroundColor: c.raised, borderColor: c.edge }]}>
          <Label small>1. Lock 48h → 2. Cool down → 3. Skip to jar</Label>
        </View>
      ) : resolvedTotal > 0 ? (
        <View style={{ gap: 4 }}>
          <Row>
            <Label small>Restraint win rate</Label>
            <Label small tone="champagne">
              {Math.round(winRatio * 100)}% ({skippedCount}/{resolvedTotal})
            </Label>
          </Row>
          <View style={[styles.track, { backgroundColor: c.canvas, borderColor: c.edge }]}>
            <Animated.View
              style={[styles.trackFill, { backgroundColor: c.champagne }, winFillStyle]}
            />
          </View>
        </View>
      ) : null}

      <AppButton
        label={composerOpen ? 'Hide form' : 'Add temptation'}
        onPress={onToggleComposer}
      />
    </View>
  );
}

const SPARKS = 8;

function JarSpark({
  index,
  burst,
  color,
}: {
  index: number;
  burst: SharedValue<number>;
  color: string;
}) {
  const angle = (index / SPARKS) * Math.PI * 2 + 0.2;
  const style = useAnimatedStyle(() => {
    const b = burst.value;
    const reach = 34 + (index % 2) * 12;
    return {
      opacity: b > 0 && b < 1 ? 1 - b : 0,
      transform: [
        { translateX: Math.cos(angle) * reach * b },
        { translateY: Math.sin(angle) * reach * b },
        { scale: 1 - b * 0.65 },
      ],
    };
  });
  return <Animated.View style={[styles.spark, { backgroundColor: color }, style]} />;
}

/** Tactile 3D vault-lock confirmation banner shown when a temptation enters 48h cool-down. */
export function ImpulseLockAnimation({
  title,
  amountPaise,
  onComplete,
}: {
  title: string;
  amountPaise: number;
  onComplete: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const ring = useSharedValue(reduced ? 1 : 0);
  const seal = useSharedValue(reduced ? 1 : 0.72);
  const slide = useSharedValue(reduced ? 1 : 0);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value > 0 && ring.value < 1 ? 0.85 * (1 - ring.value) : 0,
    transform: [{ scale: 0.75 + ring.value * 0.9 }],
  }));

  const sealStyle = useAnimatedStyle(() => ({
    transform: [{ scale: seal.value }],
  }));

  const textStyle = useAnimatedStyle(() => ({
    opacity: slide.value,
    transform: [{ translateY: (1 - slide.value) * 8 }],
  }));

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (!reduced) {
      ring.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) });
      seal.value = withSpring(1, { damping: 12, stiffness: 260 });
      slide.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
    }
    const timer = setTimeout(() => onCompleteRef.current(), reduced ? 250 : 750);
    return () => {
      clearTimeout(timer);
      cancelAnimation(ring);
      cancelAnimation(seal);
      cancelAnimation(slide);
    };
  }, [reduced, ring, seal, slide]);

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.celebrationCard,
        { backgroundColor: c.metal, borderColor: c.champagne },
      ]}
    >
      <View style={styles.lockStage}>
        <Animated.View style={[styles.ring, { borderColor: c.champagne }, ringStyle]} />
        <Animated.View style={sealStyle}>
          <ImpulseVaultEmblem3D size={46} active animate={false} />
        </Animated.View>
      </View>
      <Animated.View style={[{ flex: 1, gap: 2 }, textStyle]}>
        <Label tone="champagne">
          Locked {title} · {money(amountPaise)}
        </Label>
        <Label small>48h timer started</Label>
      </Animated.View>
    </View>
  );
}

export type SkipCelebration = {
  amountPaise: number;
  goalTitle: string;
  previousSavedPaise: number;
  newSavedPaise: number;
  targetPaise: number;
};

/** Tactile 3D coin-into-jar animation when an expired impulse is converted into savings. */
export function ImpulseSkipAnimation({
  celebration,
  onComplete,
}: {
  celebration: SkipCelebration;
  onComplete: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const prevRatio = Math.max(
    0,
    Math.min(1, celebration.previousSavedPaise / Math.max(1, celebration.targetPaise)),
  );
  const nextRatio = Math.max(
    0,
    Math.min(1, celebration.newSavedPaise / Math.max(1, celebration.targetPaise)),
  );

  const coinDrop = useSharedValue(reduced ? 1 : 0);
  const burst = useSharedValue(reduced ? 1 : 0);
  const ring = useSharedValue(reduced ? 1 : 0);
  const slide = useSharedValue(reduced ? 1 : 0);

  const coinStyle = useAnimatedStyle(() => ({
    opacity: coinDrop.value < 0.95 ? 1 : 0,
    transform: [
      { perspective: 480 },
      { translateY: -22 + coinDrop.value * 36 },
      { scale: 1 - coinDrop.value * 0.28 },
      { rotateY: `${coinDrop.value * 540}deg` },
    ],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value > 0 && ring.value < 1 ? 0.85 * (1 - ring.value) : 0,
    transform: [{ scale: 0.7 + ring.value * 1.1 }],
  }));

  const textStyle = useAnimatedStyle(() => ({
    opacity: slide.value,
    transform: [{ translateY: (1 - slide.value) * 8 }],
  }));

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (!reduced) {
      coinDrop.value = withTiming(1, { duration: 380, easing: Easing.in(Easing.quad) });
      ring.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) });
      burst.value = withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) });
      slide.value = withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) });
    }
    const timer = setTimeout(() => onCompleteRef.current(), reduced ? 250 : 900);
    return () => {
      clearTimeout(timer);
      cancelAnimation(coinDrop);
      cancelAnimation(burst);
      cancelAnimation(ring);
      cancelAnimation(slide);
    };
  }, [burst, coinDrop, reduced, ring, slide]);

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.celebrationCard,
        { backgroundColor: c.metal, borderColor: c.champagne },
      ]}
    >
      <View style={styles.jarStage}>
        <Animated.View style={[styles.ring, { borderColor: c.champagne }, ringStyle]} />
        {!reduced &&
          Array.from({ length: SPARKS }, (_, idx) => (
            <JarSpark key={idx} index={idx} burst={burst} color={c.champagne} />
          ))}
        {!reduced && (
          <Animated.View style={[styles.droppingCoin, coinStyle]}>
            <Text style={[type.tab, { color: c.canvas, fontWeight: '700' }]}>₹</Text>
          </Animated.View>
        )}
        <SavingsJar3D size={46} fillRatio={prevRatio} targetRatio={nextRatio} animate={!reduced} />
      </View>
      <Animated.View style={[{ flex: 1, gap: 2 }, textStyle]}>
        <Label tone="champagne">
          +{money(celebration.amountPaise)} → {celebration.goalTitle}
        </Label>
        <Label small>
          {money(celebration.newSavedPaise)} of {money(celebration.targetPaise)} saved
        </Label>
      </Animated.View>
    </View>
  );
}

type GoalPreview = {
  id: string;
  title: string;
  savedPaise: number;
  targetPaise: number;
};

type CardProps = {
  index?: number;
  item: Impulse;
  nowMs: number;
  categoryName?: string;
  goals: readonly (readonly [string, string])[];
  selectedGoalId: string;
  selectedGoal?: GoalPreview;
  goalTitle?: string;
  disabled?: boolean;
  onSelectGoal: (goalId: string) => void;
  onSkip: () => void;
  onBought: () => void;
  onDelete: () => void;
  onCreateGoal: () => void;
  onLogExpense: () => void;
};

/** Memoized tactile card with staggered spring entry, 3D dial, and live jar preview. */
export const ImpulseCard = memo(function ImpulseCard({
  index = 0,
  item,
  nowMs,
  categoryName,
  goals,
  selectedGoalId,
  selectedGoal,
  goalTitle,
  disabled,
  onSelectGoal,
  onSkip,
  onBought,
  onDelete,
  onCreateGoal,
  onLogExpense,
}: CardProps) {
  const c = useColors();
  const reduced = useReducedMotion();
  const enter = useSharedValue(reduced ? 1 : 0);
  const slide = useSharedValue(reduced ? 0 : 14);

  useEffect(() => {
    if (reduced) {
      enter.value = 1;
      slide.value = 0;
      return;
    }
    const delay = Math.min(index, 5) * 45;
    enter.value = withDelay(delay, withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) }));
    slide.value = withDelay(delay, withSpring(0, { damping: 16, stiffness: 220 }));
    return () => {
      cancelAnimation(enter);
      cancelAnimation(slide);
    };
  }, [enter, index, reduced, slide]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: slide.value }],
  }));

  const timer = cooldownProgress(item, nowMs);
  const resolvedLabel = item.resolvedAt
    ? new Date(item.resolvedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : '';
  const isCooling = item.status === 'cooling';
  const afterSkipPaise = selectedGoal ? selectedGoal.savedPaise + item.amountPaise : 0;

  return (
    <Animated.View
      style={[
        styles.itemCard,
        {
          backgroundColor: c.metal,
          borderColor: isCooling && timer.isReady ? c.champagne : c.edge,
        },
        cardStyle,
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.cardGlint,
          {
            backgroundColor: isCooling && timer.isReady ? c.champagne : c.edge,
            opacity: isCooling && timer.isReady ? 0.65 : 0.25,
          },
        ]}
      />

      <Row>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          {isCooling && <CooldownRing3D progress={timer.progress} isReady={timer.isReady} />}
          <View style={{ flex: 1, gap: 2 }}>
            <Label heading>{item.title}</Label>
            {(categoryName || item.note) && (
              <Label small>{[categoryName, item.note].filter(Boolean).join(' · ')}</Label>
            )}
          </View>
        </View>
        <Amount value={item.amountPaise} />
      </Row>

      {isCooling && !timer.isReady && (
        <>
          <Row>
            <Label small tone="amber">
              {timer.label}
            </Label>
            <Label small>{Math.round(timer.progress * 100)}% cooled</Label>
          </Row>
          <View style={[styles.track, { backgroundColor: c.canvas, borderColor: c.edge }]}>
            <View
              style={[
                styles.trackFill,
                {
                  backgroundColor: c.champagne,
                  width: `${Math.max(4, Math.round(timer.progress * 100))}%`,
                },
              ]}
            />
          </View>
          <Row>
            <AppButton label="Bought it" disabled={disabled} onPress={onBought} />
            <AppButton label="Remove" disabled={disabled} onPress={onDelete} />
          </Row>
        </>
      )}

      {isCooling && timer.isReady && (
        <>
          <Label small tone="champagne">
            48h complete · Ready to decide
          </Label>
          {goals.length > 0 ? (
            <>
              <Label small>Move {money(item.amountPaise)} to jar</Label>
              <Choices items={goals} value={selectedGoalId} onChange={onSelectGoal} />
              {selectedGoal && (
                <View style={[styles.previewStrip, { backgroundColor: c.raised, borderColor: c.edge }]}>
                  <SavingsJar3D
                    size={40}
                    fillRatio={selectedGoal.savedPaise / Math.max(1, selectedGoal.targetPaise)}
                    targetRatio={afterSkipPaise / Math.max(1, selectedGoal.targetPaise)}
                    animate={false}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Label small tone="champagne">
                      After skip: {money(afterSkipPaise)} of {money(selectedGoal.targetPaise)}
                    </Label>
                    <Label small>{selectedGoal.title}</Label>
                  </View>
                </View>
              )}
              <Row>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Skipped It, move ${money(item.amountPaise)} to savings jar`}
                  disabled={disabled || !selectedGoalId}
                  onPress={onSkip}
                  style={({ pressed }) => [
                    styles.primaryAction,
                    {
                      backgroundColor: pressed ? c.amber : c.champagne,
                      opacity: disabled || !selectedGoalId ? 0.5 : 1,
                      transform: [{ scale: pressed ? 0.97 : 1 }],
                    },
                  ]}
                >
                  <Text style={[type.body, { color: c.canvas, fontWeight: '700' }]}>
                    Skipped It
                  </Text>
                </Pressable>
                <AppButton label="Bought it" disabled={disabled} onPress={onBought} />
                <AppButton label="Remove" disabled={disabled} onPress={onDelete} />
              </Row>
            </>
          ) : (
            <Row>
              <AppButton label="Create savings jar" onPress={onCreateGoal} />
              <AppButton label="Bought it" disabled={disabled} onPress={onBought} />
              <AppButton label="Remove" disabled={disabled} onPress={onDelete} />
            </Row>
          )}
        </>
      )}

      {item.status === 'skipped' && (
        <Row>
          <Label small tone="champagne">
            Saved to {goalTitle ?? 'Savings jar'}
            {resolvedLabel ? ` · ${resolvedLabel}` : ''}
          </Label>
          <AppButton label="Remove" disabled={disabled} onPress={onDelete} />
        </Row>
      )}

      {item.status === 'bought' && (
        <>
          <Label small>Bought{resolvedLabel ? ` · ${resolvedLabel}` : ''}</Label>
          <Row>
            <AppButton label="Log expense" disabled={disabled} onPress={onLogExpense} />
            <AppButton label="Remove" disabled={disabled} onPress={onDelete} />
          </Row>
        </>
      )}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  heroWrap: {
    borderRadius: radius.card,
    padding: space.gutter,
    gap: 12,
    overflow: 'hidden',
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
  glint: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1.5,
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
  pillRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statPill: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    justifyContent: 'center',
  },
  flowStrip: {
    borderRadius: radius.control,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  itemCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space.gutter,
    gap: space.gap,
    overflow: 'hidden',
  },
  cardGlint: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
  },
  previewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  track: {
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 4,
  },
  primaryAction: {
    minHeight: 48,
    minWidth: 120,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  celebrationCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space.gutter,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  lockStage: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jarStage: {
    width: 64,
    height: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jar3dBody: {
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  jar3dLiquid: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  jar3dMeniscus: {
    height: 3,
    width: '100%',
    backgroundColor: '#FFF2BE',
  },
  jar3dLabelWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  droppingCoin: {
    position: 'absolute',
    top: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E8C574',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  ring: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
  },
  spark: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
});
