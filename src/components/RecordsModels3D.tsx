import { memo, type PropsWithChildren, useEffect, useId } from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useIsFocused } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Gyroscope } from 'expo-sensors';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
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
  Line,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { useColors } from '../theme/tokens';

const MAX_TILT_DEG = 4.5;
const SNAPPY_SPRING = { damping: 24, stiffness: 420, mass: 0.5 } as const;
const TWO_PI = Math.PI * 2;

function clampTilt(value: number) {
  return Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, value * 2.2));
}

function triggerLightHaptic() {
  if (typeof Haptics.impactAsync === 'function') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  } else {
    void Haptics.selectionAsync().catch(() => {});
  }
}

export type LedgerMood = 'surplus' | 'deficit' | 'neutral';

/** Battery-safe, throttled gyroscope tilt hook (15Hz -> smoothly interpolated on UI thread). */
export function useRecordsGyroTilt(enabled = true) {
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  useEffect(() => {
    if (!enabled || !focused || reduced) {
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
        Gyroscope.setUpdateInterval(66);
        sub = Gyroscope.addListener((event) => {
          tiltX.value = withTiming(clampTilt(event.x), {
            duration: 110,
            easing: Easing.out(Easing.quad),
          });
          tiltY.value = withTiming(clampTilt(event.y), {
            duration: 110,
            easing: Easing.out(Easing.quad),
          });
        });
      } catch {
        stop();
      }
    }

    void start();
    const appListener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void start();
      else stop();
    });

    return () => {
      live = false;
      appListener.remove();
      sub?.remove();
      sub = undefined;
      cancelAnimation(tiltX);
      cancelAnimation(tiltY);
      tiltX.value = 0;
      tiltY.value = 0;
    };
  }, [enabled, focused, reduced, tiltX, tiltY]);

  return { tiltX, tiltY, reduced };
}

/** Fast, snappy UI-thread entrance transition for minimalist sections. */
export function RecordsSectionTransition({
  children,
  delay = 0,
  style,
}: PropsWithChildren<{ delay?: number; style?: StyleProp<ViewStyle> }>) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(delay, withSpring(1, SNAPPY_SPRING));
    return () => {
      cancelAnimation(progress);
    };
  }, [delay, progress, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 8 }],
  }));

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

/**
 * Zero-overhead staggered row entrance: only attaches Reanimated hooks
 * to the first 6 visible rows so deep scrolling stays locked at 60/120fps.
 */
const AnimatedEntryRowWrap = memo(function AnimatedEntryRowWrap({
  children,
  index,
}: PropsWithChildren<{ index: number }>) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(index * 18, withSpring(1, SNAPPY_SPRING));
    return () => {
      cancelAnimation(progress);
    };
  }, [index, progress, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 6 }],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
});

export function RecordsEntryTransition({
  children,
  index,
}: PropsWithChildren<{ index: number }>) {
  if (index >= 6) return <>{children}</>;
  return <AnimatedEntryRowWrap index={index}>{children}</AnimatedEntryRowWrap>;
}

/**
 * Interactive 3D Ledger Vault centerpiece sculpture.
 * Uses a SINGLE GPU clock (`phase`) + hardware texture caching for locked 60/120fps.
 */
export const RecordsVaultHero3D = memo(function RecordsVaultHero3D({
  mood,
  tiltX,
  tiltY,
  size = 104,
  animate = true,
}: {
  mood: LedgerMood;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
  size?: number;
  animate?: boolean;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  // Single unified 0..1 GPU clock drives hover, shadow, and orbital halo simultaneously
  const phase = useSharedValue(0);
  const tapSpin = useSharedValue(0);
  const tapPop = useSharedValue(1);
  const moodPop = useSharedValue(1);

  useEffect(() => {
    if (reduced) {
      moodPop.value = 1;
      return;
    }
    moodPop.value = withSequence(
      withTiming(0.95, { duration: 40, easing: Easing.out(Easing.quad) }),
      withSpring(1, SNAPPY_SPRING),
    );
    return () => {
      cancelAnimation(moodPop);
    };
  }, [mood, moodPop, reduced]);

  useEffect(() => {
    if (!animate || reduced) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withTiming(1, { duration: 10000, easing: Easing.linear }),
      -1,
      false,
    );
    return () => {
      cancelAnimation(phase);
      phase.value = 0;
    };
  }, [animate, phase, reduced]);

  function handleTap() {
    triggerLightHaptic();
    if (reduced) return;
    tapSpin.value = withTiming(tapSpin.value + 360, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
    });
    tapPop.value = withSequence(
      withSpring(1.08, { damping: 16, stiffness: 400, mass: 0.45 }),
      withSpring(1, SNAPPY_SPRING),
    );
  }

  const floatStyle = useAnimatedStyle(() => {
    const hover = reduced ? 0 : Math.sin(phase.value * TWO_PI * 2) * 4;
    return {
      transform: [
        { translateY: hover },
        { perspective: 720 },
        { rotateX: `${reduced ? 0 : tiltX.value}deg` },
        { rotateY: `${reduced ? 0 : tiltY.value * 1.4 + tapSpin.value}deg` },
        { scale: tapPop.value * moodPop.value },
      ],
    };
  });

  const shadowStyle = useAnimatedStyle(() => {
    if (reduced) return { opacity: 0.34, transform: [{ scaleX: 1 }, { scaleY: 1 }] };
    const hover = Math.sin(phase.value * TWO_PI * 2) * 4;
    const sc = interpolate(hover, [-4, 4], [0.85, 1.05], Extrapolation.CLAMP);
    const op = interpolate(hover, [-4, 4], [0.22, 0.4], Extrapolation.CLAMP);
    return {
      opacity: op,
      transform: [{ scaleX: sc }, { scaleY: sc }],
    };
  });

  const orbitRingStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 480 },
      { rotateX: '72deg' },
      { rotateZ: `${reduced ? 28 : phase.value * 360}deg` },
    ],
  }));

  const accent =
    mood === 'deficit' ? c.coral : mood === 'surplus' ? c.champagne : c.secondary;
  const accentBright =
    mood === 'deficit' ? '#FFD2CE' : mood === 'surplus' ? '#FFF0BD' : '#DCE4EE';
  const accentDeep =
    mood === 'deficit' ? '#8A302A' : mood === 'surplus' ? '#7E5E18' : '#434E5E';

  const metalId = `recHeroMetal_${uid}`;
  const goldId = `recHeroGold_${uid}`;
  const deepId = `recHeroDeep_${uid}`;
  const glowId = `recHeroGlow_${uid}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Spin 3D ledger model"
      onPress={handleTap}
      style={[styles.heroStage, { width: size + 28, height: size + 20 }]}
    >
      {/* Orbital 3D Halo */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbitRing,
          {
            width: size + 14,
            height: size + 14,
            borderRadius: (size + 14) / 2,
            borderColor: accent,
          },
          orbitRingStyle,
        ]}
      >
        <View style={[styles.orbitBead, { backgroundColor: accentBright }]} />
      </Animated.View>

      {/* Ambient Pedestal Glow */}
      <Svg
        width={size + 24}
        height={32}
        viewBox="0 0 136 32"
        style={styles.pedestal}
        accessible={false}
      >
        <Defs>
          <RadialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={accent} stopOpacity="0.28" />
            <Stop offset="100%" stopColor={accent} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="68" cy="18" rx="60" ry="11" fill={`url(#${glowId})`} />
      </Svg>

      {/* Dynamic Contact Shadow */}
      <Animated.View pointerEvents="none" style={[styles.contactShadow, shadowStyle]} />

      {/* 3D Isometric Vault Cube & Coin Stack */}
      <Animated.View
        renderToHardwareTextureAndroid
        shouldRasterizeIOS
        style={[styles.heroModelBox, floatStyle]}
      >
        <Svg width={size} height={size} viewBox="0 0 112 112" accessible={false}>
          <Defs>
            <LinearGradient id={metalId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={c.raised} stopOpacity="1" />
              <Stop offset="100%" stopColor={c.canvas} stopOpacity="1" />
            </LinearGradient>
            <LinearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={accentBright} stopOpacity="1" />
              <Stop offset="50%" stopColor={accent} stopOpacity="0.95" />
              <Stop offset="100%" stopColor={accentDeep} stopOpacity="1" />
            </LinearGradient>
            <LinearGradient id={deepId} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={c.metal} stopOpacity="1" />
              <Stop offset="100%" stopColor={c.canvas} stopOpacity="1" />
            </LinearGradient>
          </Defs>

          {/* Back obsidian isometric ledger slab */}
          <Polygon
            points="56,14 96,34 56,54 16,34"
            fill={`url(#${metalId})`}
            stroke={accent}
            strokeOpacity="0.5"
            strokeWidth="1.2"
          />
          {/* Left facet */}
          <Polygon
            points="16,34 56,54 56,94 16,74"
            fill={`url(#${deepId})`}
            stroke={c.edge}
            strokeOpacity="0.4"
            strokeWidth="1"
          />
          {/* Right facet */}
          <Polygon
            points="96,34 56,54 56,94 96,74"
            fill={c.metal}
            stroke={c.edge}
            strokeOpacity="0.35"
            strokeWidth="1"
          />

          {/* Recessed metallic ledger lines on left facet */}
          <Line
            x1="25"
            y1="52"
            x2="47"
            y2="63"
            stroke={accent}
            strokeOpacity="0.55"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <Line
            x1="25"
            y1="62"
            x2="42"
            y2="71"
            stroke={c.secondary}
            strokeOpacity="0.45"
            strokeWidth="1.6"
            strokeLinecap="round"
          />

          {/* Brushed-gold floating coin medallion on top face */}
          <Ellipse
            cx="56"
            cy="35"
            rx="20"
            ry="10.5"
            fill={`url(#${goldId})`}
            stroke={accentBright}
            strokeWidth="1.1"
          />
          <Ellipse
            cx="56"
            cy="32"
            rx="20"
            ry="10.5"
            fill={`url(#${goldId})`}
            stroke={accentBright}
            strokeWidth="1.2"
          />
          <Ellipse
            cx="56"
            cy="32"
            rx="12.5"
            ry="6.2"
            fill="none"
            stroke={c.canvas}
            strokeOpacity="0.45"
            strokeWidth="1"
          />

          {/* Mood indicator emblem on right facet */}
          {mood === 'surplus' && (
            <Path
              d="M68,72 L76,60 L84,66"
              fill="none"
              stroke={accentBright}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {mood === 'deficit' && (
            <Path
              d="M68,62 L76,74 L84,68"
              fill="none"
              stroke={accentBright}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {mood === 'neutral' && (
            <Circle
              cx="76"
              cy="67"
              r="5.5"
              fill="none"
              stroke={accentBright}
              strokeWidth="2"
            />
          )}

          {/* Top specular glint */}
          <Circle cx="49" cy="29" r="2.2" fill="#FFFFFF" fillOpacity="0.8" />
        </Svg>
      </Animated.View>
    </Pressable>
  );
});

/** Hardware-cached 3D metallic medallion for individual transaction rows. */
export const TransactionBadge3D = memo(function TransactionBadge3D({
  kind,
  size = 36,
}: {
  kind: 'expense' | 'income' | 'transfer';
  size?: number;
}) {
  const c = useColors();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const discGrad = `txDisc_${uid}`;
  const rimGrad = `txRim_${uid}`;

  const rimBright =
    kind === 'income' ? '#FFF0BD' : kind === 'expense' ? '#FFD0CC' : '#DCE4EE';
  const rimMain =
    kind === 'income' ? c.champagne : kind === 'expense' ? c.coral : c.secondary;
  const rimDeep =
    kind === 'income' ? '#7A5B18' : kind === 'expense' ? '#7E2B25' : '#455061';

  return (
    <View renderToHardwareTextureAndroid shouldRasterizeIOS>
      <Svg width={size} height={size} viewBox="0 0 40 40" accessible={false}>
        <Defs>
          <LinearGradient id={discGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={c.raised} stopOpacity="1" />
            <Stop offset="100%" stopColor={c.canvas} stopOpacity="1" />
          </LinearGradient>
          <LinearGradient id={rimGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={rimBright} stopOpacity="1" />
            <Stop offset="55%" stopColor={rimMain} stopOpacity="0.95" />
            <Stop offset="100%" stopColor={rimDeep} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        {/* 3D depth lip */}
        <Circle cx="20" cy="21.5" r="16.5" fill={rimDeep} fillOpacity="0.65" />
        {/* Sculpted metallic face */}
        <Circle
          cx="20"
          cy="19"
          r="16.5"
          fill={`url(#${discGrad})`}
          stroke={`url(#${rimGrad})`}
          strokeWidth="1.8"
        />
        <Circle
          cx="20"
          cy="19"
          r="12.5"
          fill="none"
          stroke={rimMain}
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        {kind === 'income' && (
          <Path
            d="M20 25 V13 M15 18 L20 13 L25 18"
            fill="none"
            stroke={rimBright}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {kind === 'expense' && (
          <Path
            d="M20 13 V25 M15 20 L20 25 L25 20"
            fill="none"
            stroke={rimMain}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {kind === 'transfer' && (
          <Path
            d="M14 16 H25 M22 13 L25 16 L22 19 M26 22 H15 M18 19 L15 22 L18 25"
            fill="none"
            stroke={rimBright}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </Svg>
    </View>
  );
});

/** Smooth GPU-animated Income vs Expense proportion hairline bar. */
export const AnimatedCashflowBar = memo(function AnimatedCashflowBar({
  income,
  expense,
}: {
  income: number;
  expense: number;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const total = Math.max(1, income + expense);
  const targetRatio = income + expense === 0 ? 0.5 : Math.max(0.06, Math.min(0.94, income / total));
  const ratio = useSharedValue(reduced ? targetRatio : 0.5);

  useEffect(() => {
    if (reduced) {
      ratio.value = targetRatio;
      return;
    }
    ratio.value = withSpring(targetRatio, SNAPPY_SPRING);
    return () => {
      cancelAnimation(ratio);
    };
  }, [ratio, reduced, targetRatio]);

  const incomeFillStyle = useAnimatedStyle(() => ({
    width: `${Math.round(ratio.value * 100)}%`,
  }));

  return (
    <View
      accessible
      accessibilityLabel={`Cashflow split: ${Math.round(targetRatio * 100)}% income`}
      style={[
        styles.cashflowTrack,
        {
          backgroundColor: expense > 0 ? c.coral : c.raised,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.cashflowIncome,
          {
            backgroundColor: income > 0 ? c.champagne : c.raised,
            borderRightColor: c.canvas,
          },
          incomeFillStyle,
        ]}
      />
    </View>
  );
});

/** Floating 3D open ledger vault sculpture for the empty Records state. */
export const RecordsEmptyVault3D = memo(function RecordsEmptyVault3D({
  size = 80,
}: {
  size?: number;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bob = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      bob.value = 0;
      return;
    }
    bob.value = withRepeat(
      withSequence(
        withTiming(-3.5, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
        withTiming(3.5, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(bob);
      bob.value = 0;
    };
  }, [bob, reduced]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }],
  }));

  const metalId = `emptyMetal_${uid}`;
  const goldId = `emptyGold_${uid}`;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={[styles.emptyModelWrap, floatStyle]}
    >
      <Svg width={size} height={size} viewBox="0 0 96 96" accessible={false}>
        <Defs>
          <LinearGradient id={metalId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={c.raised} stopOpacity="1" />
            <Stop offset="100%" stopColor={c.canvas} stopOpacity="1" />
          </LinearGradient>
          <LinearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF0BD" stopOpacity="1" />
            <Stop offset="55%" stopColor={c.champagne} stopOpacity="0.95" />
            <Stop offset="100%" stopColor="#7A5B18" stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Ellipse cx="48" cy="78" rx="32" ry="7" fill={c.champagne} fillOpacity="0.18" />
        <Polygon
          points="48,20 80,36 48,52 16,36"
          fill={`url(#${metalId})`}
          stroke={`url(#${goldId})`}
          strokeWidth="1.5"
        />
        <Polygon
          points="16,36 48,52 48,74 16,58"
          fill={c.metal}
          stroke={c.edge}
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        <Polygon
          points="80,36 48,52 48,74 80,58"
          fill={c.canvas}
          stroke={c.edge}
          strokeOpacity="0.4"
          strokeWidth="1"
        />
        <Circle
          cx="48"
          cy="22"
          r="10"
          fill={`url(#${goldId})`}
          stroke="#FFF0BD"
          strokeWidth="1.1"
        />
        <Path
          d="M48 17 V27 M43 22 H53"
          stroke={c.canvas}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
});

/** 3D Brushed-Gold Search Lens sculpture for the Search modal empty state. */
export const SearchLens3D = memo(function SearchLens3D({ size = 64 }: { size?: number }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const rock = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      rock.value = 0;
      return;
    }
    rock.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1700, easing: Easing.inOut(Easing.ease) }),
        withTiming(5, { duration: 1700, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(rock);
      rock.value = 0;
    };
  }, [reduced, rock]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 400 }, { rotateZ: `${rock.value}deg` }],
  }));

  const goldId = `lensGold_${uid}`;
  const glassId = `lensGlass_${uid}`;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={[styles.emptyModelWrap, animStyle]}
    >
      <Svg width={size} height={size} viewBox="0 0 72 72" accessible={false}>
        <Defs>
          <LinearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF0BD" stopOpacity="1" />
            <Stop offset="55%" stopColor={c.champagne} stopOpacity="0.95" />
            <Stop offset="100%" stopColor="#7A5B18" stopOpacity="1" />
          </LinearGradient>
          <RadialGradient id={glassId} cx="35%" cy="35%" r="65%">
            <Stop offset="0%" stopColor={c.raised} stopOpacity="0.9" />
            <Stop offset="100%" stopColor={c.canvas} stopOpacity="0.95" />
          </RadialGradient>
        </Defs>
        <Rect
          x="43"
          y="42"
          width="20"
          height="7"
          rx="3.5"
          fill={`url(#${goldId})`}
          transform="rotate(45 45 45)"
        />
        <Circle
          cx="31"
          cy="31"
          r="18"
          fill={`url(#${glassId})`}
          stroke={`url(#${goldId})`}
          strokeWidth="3.2"
        />
        <Path
          d="M22 25 A10 10 0 0 1 32 19"
          fill="none"
          stroke="#FFF0BD"
          strokeOpacity="0.7"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  heroStage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitRing: {
    position: 'absolute',
    borderWidth: 1,
    opacity: 0.42,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  orbitBead: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginLeft: -3,
  },
  pedestal: {
    position: 'absolute',
    bottom: 2,
  },
  contactShadow: {
    position: 'absolute',
    bottom: 10,
    width: 56,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#000000',
  },
  heroModelBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cashflowTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    width: '100%',
  },
  cashflowIncome: {
    height: '100%',
    borderRightWidth: 2,
  },
  emptyModelWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
