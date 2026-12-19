import { memo, type ReactNode, useEffect, useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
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
  G,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import type { BudgetHealth } from '../services/budgets';
import { useColors } from '../theme/tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedRect = Animated.createAnimatedComponent(Rect);

const FAST_SPRING = { damping: 20, stiffness: 280, mass: 0.75 };

function healthPalette(health: BudgetHealth) {
  switch (health) {
    case 'over':
      return {
        primary: '#FF958C',
        bright: '#FFC7C2',
        deep: '#8C2F29',
        rim: '#FF958C',
      };
    case 'near':
      return {
        primary: '#FFC56A',
        bright: '#FFE2B3',
        deep: '#8E5B13',
        rim: '#FFC56A',
      };
    case 'healthy':
      return {
        primary: '#E8C574',
        bright: '#FFF0C2',
        deep: '#7E5E1E',
        rim: '#E8C574',
      };
    case 'unset':
      return {
        primary: '#9AA7B8',
        bright: '#D2DAE4',
        deep: '#3D4756',
        rim: '#8491A2',
      };
  }
}

/**
 * Extruded 3D metallic Brushed Gold Vault Dial for the Monthly Budget Hero Stage.
 * Memoized and GPU-driven for locked 60/120fps.
 */
export const BudgetVaultDial3D = memo(function BudgetVaultDial3D({
  usedPct,
  health,
  size = 104,
  animate = true,
}: {
  usedPct: number;
  health: BudgetHealth;
  size?: number;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const pal = healthPalette(health);
  const clamped = Math.max(0, Math.min(100, usedPct));

  const radius = 34;
  const circumference = 2 * Math.PI * radius;

  const progress = useSharedValue(clamped / 100);
  const sway = useSharedValue(0);
  const float = useSharedValue(0);

  useEffect(() => {
    const target = clamped / 100;
    progress.value = reduced ? target : withSpring(target, FAST_SPRING);
  }, [clamped, progress, reduced]);

  useEffect(() => {
    if (reduced || !animate) {
      sway.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(7, { duration: 2400, easing: Easing.inOut(Easing.quad) }),
        withTiming(-7, { duration: 2400, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 2000, easing: Easing.inOut(Easing.quad) }),
        withTiming(1.5, { duration: 2000, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(sway);
      cancelAnimation(float);
    };
  }, [animate, float, reduced, sway]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 640 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: '7deg' },
    ],
  }));

  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  const bezelId = `dialBezel_${uid}`;
  const faceId = `dialFace_${uid}`;
  const ringId = `dialRing_${uid}`;

  return (
    <Animated.View style={[{ width: size, height: size }, animStyle]} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 112 112">
        <Defs>
          <LinearGradient id={bezelId} x1="12%" y1="0%" x2="88%" y2="100%">
            <Stop offset="0%" stopColor="#FFF0C2" />
            <Stop offset="42%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#5C4415" />
          </LinearGradient>
          <LinearGradient id={faceId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#232B3A" />
            <Stop offset="100%" stopColor="#0C1018" />
          </LinearGradient>
          <LinearGradient id={ringId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={pal.bright} />
            <Stop offset="55%" stopColor={pal.primary} />
            <Stop offset="100%" stopColor={pal.deep} />
          </LinearGradient>
        </Defs>

        <Ellipse cx="56" cy="103" rx="34" ry="5" fill="#000000" opacity={0.32} />
        <Circle cx="56" cy="58" r="46" fill={pal.deep} opacity={0.9} />
        <Circle cx="56" cy="55" r="46" fill={`url(#${bezelId})`} />
        <Circle cx="56" cy="55" r="41" fill={`url(#${faceId})`} />

        {[0, 90, 180, 270].map((deg) => (
          <Line
            key={deg}
            x1="56"
            y1="17"
            x2="56"
            y2="20"
            stroke="#8491A2"
            strokeOpacity={0.55}
            strokeWidth={1.5}
            strokeLinecap="round"
            transform={`rotate(${deg} 56 55)`}
          />
        ))}

        <Circle cx="56" cy="55" r={radius} fill="none" stroke="#1E2634" strokeWidth={8.5} />

        <AnimatedCircle
          cx="56"
          cy="55"
          r={radius}
          fill="none"
          stroke={`url(#${ringId})`}
          strokeWidth={8.5}
          strokeLinecap="round"
          strokeDasharray={circumference}
          animatedProps={arcProps}
          transform="rotate(-90 56 55)"
        />

        <Circle cx="56" cy="55" r="21" fill="#181F2B" stroke={pal.rim} strokeWidth={1.6} />

        <SvgText x="56" y="59" textAnchor="middle" fill={pal.bright} fontSize="14" fontWeight="700">
          {health === 'unset' ? '—' : `${Math.min(usedPct, 999)}%`}
        </SvgText>

        <Path
          d="M 24 32 A 42 42 0 0 1 68 15"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity={0.36}
          strokeWidth={1.8}
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
});

/**
 * Extruded 3D metallic Budget Envelope for the focused stage & editor.
 */
export const BudgetEnvelope3D = memo(function BudgetEnvelope3D({
  usedPct,
  health,
  size = 54,
  animate = false,
}: {
  usedPct: number;
  health: BudgetHealth;
  size?: number;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const pal = healthPalette(health);
  const clamped = Math.max(0, Math.min(100, usedPct));

  const fillRatio = useSharedValue(health === 'unset' ? 0 : clamped / 100);
  const sway = useSharedValue(0);
  const float = useSharedValue(0);

  useEffect(() => {
    const target = health === 'unset' ? 0 : clamped / 100;
    fillRatio.value = reduced ? target : withSpring(target, FAST_SPRING);
  }, [clamped, fillRatio, health, reduced]);

  useEffect(() => {
    if (reduced || !animate) {
      sway.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(8, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
        withTiming(-8, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
        withTiming(1.5, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(sway);
      cancelAnimation(float);
    };
  }, [animate, float, reduced, sway]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 520 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: '6deg' },
    ],
  }));

  const maxBarWidth = 42;
  const barProps = useAnimatedProps(() => ({
    width: Math.max(0, maxBarWidth * fillRatio.value),
  }));

  const bodyId = `envBody_${uid}`;
  const flapId = `envFlap_${uid}`;

  return (
    <Animated.View style={[{ width: size, height: size }, animStyle]} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 80 80">
        <Defs>
          <LinearGradient id={bodyId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#2A3343" />
            <Stop offset="100%" stopColor="#121721" />
          </LinearGradient>
          <LinearGradient id={flapId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={pal.bright} />
            <Stop offset="55%" stopColor={pal.primary} />
            <Stop offset="100%" stopColor={pal.deep} />
          </LinearGradient>
        </Defs>

        <Ellipse cx="40" cy="72" rx="25" ry="4" fill="#000000" opacity={0.3} />
        <Rect x="10" y="25" width="60" height="42" rx="10" fill={pal.deep} opacity={0.9} />
        <Rect
          x="10"
          y="21"
          width="60"
          height="42"
          rx="10"
          fill={`url(#${bodyId})`}
          stroke={pal.rim}
          strokeWidth={1.6}
        />
        <Path
          d="M 12 24 C 12 22 14 21 16 21 L 64 21 C 66 21 68 22 68 24 L 44 41 C 41.5 42.8 38.5 42.8 36 41 Z"
          fill={`url(#${flapId})`}
          opacity={0.92}
        />
        <Line
          x1="17"
          y1="22.5"
          x2="63"
          y2="22.5"
          stroke="#FFFFFF"
          strokeOpacity={0.45}
          strokeWidth={1.2}
          strokeLinecap="round"
        />
        <Polygon
          points="40,32 46,38 40,44 34,38"
          fill="#0E131C"
          stroke={pal.bright}
          strokeWidth={1.4}
        />
        <Polygon points="40,34.5 43.2,38 40,41.5 36.8,38" fill={pal.primary} />
        <Rect
          x="19"
          y="50"
          width={maxBarWidth}
          height="6.5"
          rx="3.25"
          fill="#0A0E15"
          stroke="#354052"
          strokeWidth={0.8}
        />
        <AnimatedRect
          x="19"
          y="50"
          height="6.5"
          rx="3.25"
          fill={pal.primary}
          animatedProps={barProps}
        />
      </Svg>
    </Animated.View>
  );
});

/**
 * Ultra-lightweight 3D beveled envelope icon for list rows.
 * Zero Reanimated hooks or SVG gradients so 20+ rows render instantly at 60/120fps.
 */
export const BudgetMiniBadge3D = memo(function BudgetMiniBadge3D({
  health,
  size = 34,
}: {
  health: BudgetHealth;
  size?: number;
}) {
  const pal = healthPalette(health);
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Rect x="4" y="11" width="32" height="23" rx="6" fill={pal.deep} />
        <Rect
          x="4"
          y="8"
          width="32"
          height="23"
          rx="6"
          fill="#1B2230"
          stroke={pal.rim}
          strokeWidth={1.3}
        />
        <Path
          d="M 5.5 10.5 L 20 20.5 L 34.5 10.5"
          fill="none"
          stroke={pal.primary}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx="20" cy="20.5" r="2.8" fill={pal.bright} />
      </Svg>
    </View>
  );
});

/**
 * Sculpted 3D Empty Vault Pedestal & Floating Minted Coin when no budgets are set.
 */
export const BudgetEmptyVault3D = memo(function BudgetEmptyVault3D({
  size = 96,
}: {
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const bob = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      bob.value = 0;
      return;
    }
    bob.value = withRepeat(
      withSequence(
        withTiming(-4.5, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => cancelAnimation(bob);
  }, [bob, reduced]);

  const coinStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }],
  }));

  const goldId = `emptyGold_${uid}`;

  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible={false}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Ellipse cx="50" cy="84" rx="34" ry="7" fill="#000000" opacity={0.32} />
        <Polygon
          points="50,58 82,70 50,82 18,70"
          fill="#1E2634"
          stroke="#E8C574"
          strokeOpacity={0.55}
          strokeWidth={1.4}
        />
        <Polygon points="18,70 50,82 50,89 18,77" fill="#141A24" />
        <Polygon points="82,70 50,82 50,89 82,77" fill="#0D1119" />
      </Svg>

      <Animated.View style={[{ width: size, height: size }, coinStyle]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id={goldId} x1="15%" y1="0%" x2="85%" y2="100%">
              <Stop offset="0%" stopColor="#FFF0C2" />
              <Stop offset="50%" stopColor="#E8C574" />
              <Stop offset="100%" stopColor="#8A6721" />
            </LinearGradient>
          </Defs>
          <G>
            <Circle cx="50" cy="40" r="21" fill="#6F5118" />
            <Circle cx="50" cy="37" r="21" fill={`url(#${goldId})`} />
            <Circle
              cx="50"
              cy="37"
              r="16.5"
              fill="none"
              stroke="#FFF6D6"
              strokeOpacity={0.55}
              strokeWidth={1.2}
            />
            <SvgText
              x="50"
              y="43"
              textAnchor="middle"
              fill="#0B0E14"
              fontSize="19"
              fontWeight="700"
            >
              ₹
            </SvgText>
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
});

/**
 * Pure GPU-composited animated budget progress meter (zero Yoga layout per frame).
 */
export const AnimatedBudgetMeter = memo(function AnimatedBudgetMeter({
  usedPct,
  health,
  height = 6,
  animate = true,
}: {
  usedPct: number;
  health: BudgetHealth;
  height?: number;
  animate?: boolean;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, usedPct));
  const [trackWidth, setTrackWidth] = useState(0);
  const ratio = useSharedValue(clamped / 100);

  useEffect(() => {
    const target = clamped / 100;
    ratio.value = reduced || !animate ? target : withSpring(target, FAST_SPRING);
  }, [animate, clamped, ratio, reduced]);

  const fillColor =
    health === 'over'
      ? c.coral
      : health === 'near'
        ? c.amber
        : health === 'healthy'
          ? c.champagne
          : c.edge;

  const fillStyle = useAnimatedStyle(() => {
    if (trackWidth <= 0) return { opacity: 0 };
    return {
      opacity: 1,
      transform: [{ translateX: -(1 - ratio.value) * trackWidth }],
    };
  }, [trackWidth]);

  return (
    <View
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && w !== trackWidth) setTrackWidth(w);
      }}
      style={[
        styles.meterTrack,
        { height, borderRadius: height / 2, backgroundColor: c.raised },
      ]}
    >
      <Animated.View
        style={[
          styles.meterFill,
          { height, borderRadius: height / 2, backgroundColor: fillColor },
          fillStyle,
        ]}
      />
      <View
        pointerEvents="none"
        style={[styles.meterTick, { height, backgroundColor: c.canvas }]}
      />
    </View>
  );
});

/** Crisp entrance wrapper (fast, zero sluggish stagger). */
export function BudgetSectionTransition({
  children,
}: {
  delay?: number;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const offset = useSharedValue(reduced ? 0 : 6);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      offset.value = 0;
      return;
    }
    opacity.value = withTiming(1, { duration: 150, easing: Easing.out(Easing.quad) });
    offset.value = withTiming(0, { duration: 150, easing: Easing.out(Easing.quad) });
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(offset);
    };
  }, [offset, opacity, reduced]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: offset.value }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Tactile toast banner when copying budgets or adjusting limits inline. */
export function BudgetToastBanner({
  borderColor,
  backgroundColor,
  children,
}: {
  borderColor: string;
  backgroundColor: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(reduced ? 1 : 0.96);
  const opacity = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      scale.value = 1;
      opacity.value = 1;
      return;
    }
    scale.value = withSpring(1, FAST_SPRING);
    opacity.value = withTiming(1, { duration: 120 });
    return () => {
      cancelAnimation(scale);
      cancelAnimation(opacity);
    };
  }, [opacity, reduced, scale]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[styles.toast, { borderColor, backgroundColor }, style]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  meterTrack: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  meterFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: '100%',
  },
  meterTick: {
    position: 'absolute',
    left: '80%',
    top: 0,
    width: 2,
    opacity: 0.7,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
});
