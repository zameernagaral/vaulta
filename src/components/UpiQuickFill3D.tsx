import { memo, type PropsWithChildren, type ReactNode, useEffect, useId, useRef } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Gyroscope } from 'expo-sensors';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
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
  Stop,
} from 'react-native-svg';
import type { UpiProvider } from '../services/upi';
import { space, type as typeTokens, useColors } from '../theme/tokens';
import { Label } from './ui';

const MAX_TILT_DEG = 4.2;
const GYRO_DEADZONE = 0.035;

const FAST_SPRING = { damping: 20, stiffness: 320, mass: 0.75 } as const;
const TAP_SPRING = { damping: 18, stiffness: 420, mass: 0.65 } as const;

function clampTilt(value: number) {
  return Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, value * 3.8));
}

/** Shared low-overhead gyroscope tilt hook (50ms + deadzone); stops on blur, background, or reduced motion. */
export function useUpiGyroTilt(enabled = true) {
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
    let lastX = 0;
    let lastY = 0;

    const stop = () => {
      sub?.remove();
      sub = undefined;
      lastX = 0;
      lastY = 0;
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
          if (
            Math.abs(event.x - lastX) < GYRO_DEADZONE &&
            Math.abs(event.y - lastY) < GYRO_DEADZONE
          ) {
            return;
          }
          lastX = event.x;
          lastY = event.y;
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
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void start();
      else stop();
    });

    return () => {
      live = false;
      listener.remove();
      stop();
      cancelAnimation(tiltX);
      cancelAnimation(tiltY);
    };
  }, [enabled, focused, reduced, tiltX, tiltY]);

  return { tiltX, tiltY, reduced };
}

type PrismProps = {
  size?: number;
  active?: boolean;
  animate?: boolean;
};

/** 3D extruded Brushed Gold / Titanium hexagonal UPI prism emblem on a single unified GPU clock. */
export const UpiPrism3D = memo(function UpiPrism3D({
  size = 48,
  active = true,
  animate = true,
}: PrismProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  const pop = useSharedValue(1);
  const prevActive = useRef(active);

  useEffect(() => {
    if (prevActive.current !== active) {
      prevActive.current = active;
      if (!reduced) {
        pop.value = 0.88;
        pop.value = withSpring(1, FAST_SPRING);
      }
    }
  }, [active, pop, reduced]);

  useEffect(() => {
    if (reduced || !animate) {
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
        withTiming(-1, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(phase);
      cancelAnimation(pop);
    };
  }, [animate, phase, pop, reduced]);

  const prismStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 540 },
      { translateY: interpolate(phase.value, [-1, 0, 1], [2.2, -3.2, 2.2]) },
      { rotateY: phase.value * 12 + 'deg' },
      { rotateX: '9deg' },
      { scale: pop.value },
    ],
  }));

  const height = Math.round((size * 88) / 80);
  const edgeId = `upiEdge_${uid}`;
  const faceId = `upiFace_${uid}`;
  const sheenId = `upiSheen_${uid}`;

  const edgeStops = active
    ? [
        ['0%', '#6F4610'],
        ['30%', '#F7D986'],
        ['68%', '#8A5A16'],
        ['100%', '#EAC46E'],
      ]
    : [
        ['0%', '#2B3340'],
        ['35%', '#8B96A8'],
        ['70%', '#434D5D'],
        ['100%', '#7A8597'],
      ];
  const faceStops = active
    ? [
        ['0%', '#FFF5CC'],
        ['38%', '#E8C574'],
        ['58%', '#FBE19C'],
        ['100%', '#B98126'],
      ]
    : [
        ['0%', '#6D788A'],
        ['45%', '#465061'],
        ['62%', '#5C6779'],
        ['100%', '#2C3441'],
      ];

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[{ width: size, height }, prismStyle]}
      accessible={false}
    >
      <Svg width={size} height={height} viewBox="0 0 80 88">
        <Defs>
          <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
            {edgeStops.map(([offset, color]) => (
              <Stop key={offset} offset={offset} stopColor={color} />
            ))}
          </LinearGradient>
          <LinearGradient id={faceId} x1="10%" y1="0%" x2="90%" y2="100%">
            {faceStops.map(([offset, color]) => (
              <Stop key={offset} offset={offset} stopColor={color} />
            ))}
          </LinearGradient>
          <LinearGradient id={sheenId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.58" />
            <Stop offset="55%" stopColor="#FFF2BE" stopOpacity="0.14" />
            <Stop offset="100%" stopColor="#FFF2BE" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Path d="M40 13L68 28V63L40 79L12 63V28L40 13Z" fill={`url(#${edgeId})`} />
        <Path
          d="M40 6L68 21V56L40 72L12 56V21L40 6Z"
          fill={`url(#${faceId})`}
          stroke={active ? '#926720' : '#8491A2'}
          strokeWidth={1.5}
        />
        <Polygon points="40,6 68,21 40,38 12,21" fill={`url(#${sheenId})`} />
        <Path
          d="M40 12L62 24V53L40 65L18 53V24L40 12Z"
          fill="none"
          stroke={active ? '#FFF1BB' : '#BBC3CF'}
          strokeOpacity={active ? 0.78 : 0.35}
          strokeWidth={1.25}
        />
        <Path
          d="M29 27H50 M29 34H50 M35 27C47 27 47 41 35 41H30L45 54"
          stroke={active ? '#4A300A' : '#E7ECF4'}
          strokeWidth={3.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Path
          d="M48 45L54 50L48 55"
          stroke={active ? '#4A300A' : '#E7ECF4'}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Path
          d="M55 18L25 58"
          stroke="#FFF5CC"
          strokeOpacity={active ? 0.48 : 0.16}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
});

type ProviderPalette = {
  edge: [string, string, string];
  face: [string, string, string];
  glyph: string;
  stroke: string;
};

const PROVIDER_STYLES: Record<UpiProvider, ProviderPalette> = {
  GPay: {
    edge: ['#1D4ED8', '#60A5FA', '#1E3A8A'],
    face: ['#FDE68A', '#E8C574', '#B45309'],
    glyph: '#1E293B',
    stroke: '#93C5FD',
  },
  PhonePe: {
    edge: ['#4C1D95', '#A78BFA', '#3B0764'],
    face: ['#EDE9FE', '#A78BFA', '#5B21B6'],
    glyph: '#FFFFFF',
    stroke: '#DDD6FE',
  },
  Paytm: {
    edge: ['#0369A1', '#38BDF8', '#0C4A6E'],
    face: ['#E0F2FE', '#38BDF8', '#0284C7'],
    glyph: '#082F49',
    stroke: '#BAE6FD',
  },
  'Amazon Pay': {
    edge: ['#92400E', '#FBBF24', '#78350F'],
    face: ['#FEF3C7', '#F59E0B', '#B45309'],
    glyph: '#451A03',
    stroke: '#FDE68A',
  },
  BHIM: {
    edge: ['#0F766E', '#5EEAD4', '#115E59'],
    face: ['#CCFBF1', '#E8C574', '#0F766E'],
    glyph: '#134E4A',
    stroke: '#99F6E4',
  },
  UPI: {
    edge: ['#7C5114', '#F7D986', '#8E5F1A'],
    face: ['#FFF2BE', '#E8C574', '#BF882E'],
    glyph: '#4A300A',
    stroke: '#FFF1BB',
  },
};

/** 3D sculpted beveled coin medallion tailored to the detected UPI provider with crisp 3D flip. */
export const UpiProviderBadge3D = memo(function UpiProviderBadge3D({
  provider,
  size = 54,
  animate = true,
}: {
  provider: UpiProvider;
  size?: number;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const flip = useSharedValue(reduced || !animate ? 0 : 54);
  const bob = useSharedValue(0);

  useEffect(() => {
    if (reduced || !animate) {
      flip.value = 0;
      bob.value = 0;
      return;
    }
    flip.value = 54;
    flip.value = withSpring(0, FAST_SPRING);
    bob.value = withRepeat(
      withSequence(
        withTiming(-2, { duration: 1650, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1650, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(flip);
      cancelAnimation(bob);
    };
  }, [animate, bob, flip, provider, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 520 },
      { translateY: bob.value },
      { rotateY: flip.value + 'deg' },
      { rotateX: '6deg' },
    ],
  }));

  const palette = PROVIDER_STYLES[provider];
  const edgeId = `provEdge_${uid}`;
  const faceId = `provFace_${uid}`;
  const h = Math.round((size * 52) / 48);

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[{ width: size, height: h }, animStyle]}
      accessible={false}
    >
      <Svg width={size} height={h} viewBox="0 0 48 52">
        <Defs>
          <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={palette.edge[0]} />
            <Stop offset="50%" stopColor={palette.edge[1]} />
            <Stop offset="100%" stopColor={palette.edge[2]} />
          </LinearGradient>
          <LinearGradient id={faceId} x1="15%" y1="0%" x2="85%" y2="100%">
            <Stop offset="0%" stopColor={palette.face[0]} />
            <Stop offset="52%" stopColor={palette.face[1]} />
            <Stop offset="100%" stopColor={palette.face[2]} />
          </LinearGradient>
        </Defs>
        <Circle cx="24" cy="28" r="20" fill={`url(#${edgeId})`} />
        <Circle
          cx="24"
          cy="23"
          r="20"
          fill={`url(#${faceId})`}
          stroke={palette.stroke}
          strokeWidth={1.3}
        />
        <Circle
          cx="24"
          cy="23"
          r="15.5"
          fill="none"
          stroke={palette.stroke}
          strokeOpacity={0.55}
          strokeWidth={1}
        />
        {provider === 'UPI' ? (
          <Path
            d="M17 16H31 M17 21H31 M21 16C29 16 29 25 21 25H18L28 33"
            stroke={palette.glyph}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : provider === 'Amazon Pay' ? (
          <>
            <Path
              d="M17 22C19 16 29 16 29 24V27M29 22C25 21 18 22 18 26C18 28.5 23 28.5 27 26"
              stroke={palette.glyph}
              strokeWidth={2.3}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M15 30C20 34 28 34 33 30"
              stroke={palette.glyph}
              strokeWidth={2.2}
              strokeLinecap="round"
              fill="none"
            />
          </>
        ) : provider === 'GPay' ? (
          <Path
            d="M31 23H24V26H28.5C27.5 29.5 23 31 19.5 29C16 27 15.5 21.5 18.5 18.5C21.5 15.5 26.5 16 29.5 18.5"
            stroke={palette.glyph}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : provider === 'PhonePe' ? (
          <Path
            d="M17 31V16H24.5C28 16 29.5 18 29.5 20.5C29.5 23 28 25 24.5 25H17 M25 26L31 31"
            stroke={palette.glyph}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : provider === 'Paytm' ? (
          <Path
            d="M15 30V17H22C25 17 26.5 18.5 26.5 21C26.5 23.5 25 25 22 25H15 M27 21L33 25L27 29"
            stroke={palette.glyph}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : (
          <Path
            d="M17 15L26 23L17 31 M23 15L32 23L23 31"
            stroke={palette.glyph}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        )}
        <Path
          d="M12 14C16 9 24 8 32 10"
          stroke="#FFFFFF"
          strokeOpacity={0.5}
          strokeWidth={1.6}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
});

/** Minimalist 3D gyroscope-tilting metallic hero card with fast GPU sheen sweep. */
export const UpiReceiptCard3D = memo(function UpiReceiptCard3D({
  children,
  triggerKey,
  tone = 'expense',
}: PropsWithChildren<{ triggerKey: string; tone?: 'expense' | 'income' }>) {
  const c = useColors();
  const { tiltX, tiltY, reduced } = useUpiGyroTilt(true);
  const entrance = useSharedValue(reduced ? 1 : 0);
  const sheen = useSharedValue(-1);

  useEffect(() => {
    if (reduced) {
      entrance.value = 1;
      sheen.value = -1;
      return;
    }
    entrance.value = 0;
    entrance.value = withSpring(1, FAST_SPRING);
    sheen.value = -1.1;
    sheen.value = withTiming(1.4, { duration: 540, easing: Easing.out(Easing.cubic) });
  }, [entrance, reduced, sheen, triggerKey]);

  const cardEnterStyle = useAnimatedStyle(() => ({
    opacity: entrance.value,
    transform: [
      { perspective: 900 },
      { translateY: (1 - entrance.value) * 10 },
      { rotateX: (1 - entrance.value) * 6 + 'deg' },
      { scale: 0.96 + entrance.value * 0.04 },
    ],
  }));

  const frameStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 850 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: sheen.value * 170 + tiltY.value * 18 }, { skewX: '-22deg' }],
  }));

  const accentColor = tone === 'income' ? c.amber : c.champagne;

  return (
    <Animated.View style={[styles.receiptWrap, cardEnterStyle]}>
      <Animated.View
        pointerEvents="none"
        renderToHardwareTextureAndroid
        style={[
          styles.metallicFrame,
          {
            backgroundColor: c.metal,
            borderColor: accentColor,
          },
          frameStyle,
        ]}
      >
        <Animated.View style={[styles.topGlint, { backgroundColor: accentColor }, sheenStyle]} />
        <Animated.View
          style={[styles.diagonalSheen, { backgroundColor: accentColor }, sheenStyle]}
        />
      </Animated.View>
      <View style={styles.receiptBody}>{children}</View>
    </Animated.View>
  );
});

/** Borderless, minimalist 3D scanner stage on a single unified animation clock. */
export const UpiEmptyScanner3D = memo(function UpiEmptyScanner3D() {
  const c = useColors();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const { tiltX, tiltY, reduced } = useUpiGyroTilt(true);
  const clock = useSharedValue(0);
  const enter = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      clock.value = 0.5;
      enter.value = 1;
      return;
    }
    enter.value = 0;
    enter.value = withSpring(1, FAST_SPRING);
    clock.value = withRepeat(
      withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
    return () => {
      cancelAnimation(clock);
      cancelAnimation(enter);
    };
  }, [clock, enter, reduced]);

  const stageStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [
      { perspective: 850 },
      { translateY: (1 - enter.value) * 8 },
      { rotateX: tiltX.value * 0.75 + 'deg' },
      { rotateY: tiltY.value * 0.75 + 'deg' },
    ],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 0.25 : 0.44 * (1 - clock.value),
    transform: [{ scale: reduced ? 1 : 0.84 + clock.value * 0.44 }],
  }));

  const beamStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 0.28 : 0.62,
    transform: [{ translateY: interpolate(clock.value, [0, 0.5, 1], [-28, 28, -28]) }],
  }));

  const padTopId = `padTop_${uid}`;
  const padSideId = `padSide_${uid}`;
  const glowId = `padGlow_${uid}`;

  return (
    <Animated.View style={[styles.emptyStageWrap, stageStyle]}>
      <View style={styles.scannerStage}>
        <Svg
          width={200}
          height={146}
          viewBox="0 0 180 132"
          style={styles.pedestalSvg}
          accessible={false}
        >
          <Defs>
            <RadialGradient id={glowId} cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#E8C574" stopOpacity="0.32" />
              <Stop offset="65%" stopColor="#E8C574" stopOpacity="0.07" />
              <Stop offset="100%" stopColor="#E8C574" stopOpacity="0" />
            </RadialGradient>
            <LinearGradient id={padTopId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#3B4556" />
              <Stop offset="50%" stopColor="#262E3B" />
              <Stop offset="100%" stopColor="#1B212C" />
            </LinearGradient>
            <LinearGradient id={padSideId} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#7C5114" />
              <Stop offset="50%" stopColor="#F5D78A" />
              <Stop offset="100%" stopColor="#7C5114" />
            </LinearGradient>
          </Defs>
          <Ellipse cx="90" cy="100" rx="76" ry="22" fill={`url(#${glowId})`} />
          <Ellipse cx="90" cy="102" rx="56" ry="15" fill={`url(#${padSideId})`} />
          <Ellipse
            cx="90"
            cy="97"
            rx="56"
            ry="15"
            fill={`url(#${padTopId})`}
            stroke="#E8C574"
            strokeOpacity={0.65}
            strokeWidth={1.2}
          />
          <Ellipse
            cx="90"
            cy="97"
            rx="38"
            ry="9.5"
            fill="none"
            stroke="#E8C574"
            strokeOpacity={0.35}
            strokeDasharray="4 4"
            strokeWidth={1}
          />
          <Ellipse cx="90" cy="97" rx="18" ry="4.5" fill="#000000" fillOpacity={0.4} />
        </Svg>

        <Animated.View
          pointerEvents="none"
          style={[styles.pulseRing, styles.outerRing, { borderColor: c.champagne }, ringStyle]}
        />
        <Animated.View
          pointerEvents="none"
          style={[styles.scanBeam, { backgroundColor: c.champagne }, beamStyle]}
        />
        <View style={styles.levitatingPrism}>
          <UpiPrism3D size={72} active animate />
        </View>
      </View>

      <View style={styles.emptyCopy}>
        <Label heading>Ready for a UPI snippet</Label>
        <Text style={[typeTokens.hint, { color: c.secondary, textAlign: 'center', maxWidth: 260 }]}>
          Copy a GPay, PhonePe, or Paytm receipt, then paste below.
        </Text>
      </View>
    </Animated.View>
  );
});

/** Borderless minimalist 3D coral-titanium warning prism with crisp shake animation. */
export const UpiErrorOrb3D = memo(function UpiErrorOrb3D({ message }: { message: string }) {
  const c = useColors();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const shake = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      shake.value = 0;
      return;
    }
    shake.value = withSequence(
      withTiming(-5, { duration: 45 }),
      withTiming(5, { duration: 45 }),
      withTiming(-3, { duration: 45 }),
      withTiming(0, { duration: 50 }),
    );
    return () => cancelAnimation(shake);
  }, [message, reduced, shake]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value }],
  }));

  const edgeId = `errEdge_${uid}`;
  const faceId = `errFace_${uid}`;

  return (
    <Animated.View renderToHardwareTextureAndroid style={[styles.errorStage, animStyle]}>
      <Svg width={64} height={68} viewBox="0 0 64 68" accessible={false}>
        <Defs>
          <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#7F1D1D" />
            <Stop offset="50%" stopColor="#FCA5A5" />
            <Stop offset="100%" stopColor="#991B1B" />
          </LinearGradient>
          <LinearGradient id={faceId} x1="15%" y1="0%" x2="85%" y2="100%">
            <Stop offset="0%" stopColor="#FECACA" />
            <Stop offset="48%" stopColor="#FF958C" />
            <Stop offset="100%" stopColor="#B91C1C" />
          </LinearGradient>
        </Defs>
        <Polygon points="32,12 56,36 32,62 8,36" fill={`url(#${edgeId})`} />
        <Polygon
          points="32,6 56,30 32,56 8,30"
          fill={`url(#${faceId})`}
          stroke="#FEE2E2"
          strokeWidth={1.3}
        />
        <Line
          x1="32"
          y1="19"
          x2="32"
          y2="34"
          stroke="#450A0A"
          strokeWidth={4}
          strokeLinecap="round"
        />
        <Circle cx="32" cy="42" r="2.6" fill="#450A0A" />
      </Svg>
      <Text
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        style={[typeTokens.body, { color: c.coral, textAlign: 'center', maxWidth: 290 }]}
      >
        {message}
      </Text>
    </Animated.View>
  );
});

/** Minimalist 3D Brushed Gold verified coin seal celebration with snappy spring drop. */
export const UpiSavedSeal3D = memo(function UpiSavedSeal3D({
  amountLabel,
  summary,
  onPasteAnother,
  onDone,
}: {
  amountLabel: string;
  summary: string;
  onPasteAnother: () => void;
  onDone: () => void;
}) {
  const c = useColors();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);
  const ring = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      ring.value = 1;
      return;
    }
    progress.value = 0;
    ring.value = 0;
    progress.value = withSpring(1, { damping: 16, stiffness: 280, mass: 0.75 });
    ring.value = withTiming(1, { duration: 400, easing: Easing.out(Easing.cubic) });

    return () => {
      cancelAnimation(progress);
      cancelAnimation(ring);
    };
  }, [progress, reduced, ring]);

  const sealStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 600 },
      { translateY: interpolate(progress.value, [0, 1], [-20, 0]) },
      { rotateY: interpolate(progress.value, [0, 1], [120, 0]) + 'deg' },
      { scale: interpolate(progress.value, [0, 1], [0.78, 1]) },
    ],
  }));

  const shockwaveStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 0.25 : 0.68 * (1 - ring.value),
    transform: [{ scale: reduced ? 1.15 : 0.72 + ring.value * 0.72 }],
  }));

  const edgeId = `sealEdge_${uid}`;
  const faceId = `sealFace_${uid}`;

  return (
    <View style={styles.savedStage}>
      <View style={styles.sealStage}>
        <Animated.View
          pointerEvents="none"
          style={[styles.shockwave, { borderColor: c.champagne }, shockwaveStyle]}
        />
        <Animated.View renderToHardwareTextureAndroid style={sealStyle} accessible={false}>
          <Svg width={88} height={94} viewBox="0 0 84 90">
            <Defs>
              <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#7C5114" />
                <Stop offset="45%" stopColor="#F9E097" />
                <Stop offset="100%" stopColor="#8E5F1A" />
              </LinearGradient>
              <LinearGradient id={faceId} x1="10%" y1="0%" x2="90%" y2="100%">
                <Stop offset="0%" stopColor="#FFF6D6" />
                <Stop offset="46%" stopColor="#E8C574" />
                <Stop offset="100%" stopColor="#B87D22" />
              </LinearGradient>
            </Defs>
            <Circle cx="42" cy="48" r="35" fill={`url(#${edgeId})`} />
            <Circle
              cx="42"
              cy="41"
              r="35"
              fill={`url(#${faceId})`}
              stroke="#FFF2BE"
              strokeWidth={1.6}
            />
            <Circle
              cx="42"
              cy="41"
              r="28"
              fill="none"
              stroke="#FFF2BE"
              strokeOpacity={0.7}
              strokeWidth={1.2}
            />
            <Path
              d="M28 42L37 51L57 31"
              stroke="#4A300A"
              strokeWidth={5.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </Animated.View>
      </View>

      <View style={{ alignItems: 'center', gap: 6 }}>
        <Label small tone="champagne">
          Saved to ledger
        </Label>
        <Text
          accessibilityLabel={amountLabel}
          style={[typeTokens.amount, typeTokens.numeric, { color: c.ink, textAlign: 'center' }]}
        >
          {amountLabel}
        </Text>
        <Text style={[typeTokens.hint, { color: c.secondary, textAlign: 'center' }]}>
          {summary}
        </Text>
      </View>

      <View style={styles.savedFooter}>
        <UpiKeycapButton label="Done" primary onPress={onDone} />
        <UpiQuietLink label="Paste another" onPress={onPasteAnother} />
      </View>
    </View>
  );
});

/** Tactile 3D beveled keycap button (>=48dp) with instant spring compression & haptics. */
export const UpiKeycapButton = memo(function UpiKeycapButton({
  label,
  hintLabel,
  primary = false,
  silent = false,
  disabled = false,
  icon,
  onPress,
}: {
  label: string;
  hintLabel?: string;
  primary?: boolean;
  silent?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  onPress: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const press = useSharedValue(0);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: reduced ? 0 : press.value * 1.8 },
      { scale: reduced ? 1 : 1 - press.value * 0.022 },
    ],
  }));

  return (
    <Animated.View style={animStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hintLabel ?? label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPressIn={() => {
          press.value = withTiming(1, { duration: 45 });
        }}
        onPressOut={() => {
          press.value = withSpring(0, TAP_SPRING);
        }}
        onPress={() => {
          if (!silent) void Haptics.selectionAsync().catch(() => {});
          onPress();
        }}
        style={{
          minHeight: 50,
          minWidth: 48,
          paddingHorizontal: 18,
          paddingVertical: 12,
          borderRadius: 14,
          borderWidth: 1,
          borderBottomWidth: primary ? 3 : 2,
          backgroundColor: primary ? c.champagne : c.raised,
          borderColor: primary ? '#9B6F1F' : c.edge,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        {icon}
        <Text
          style={[
            typeTokens.body,
            {
              color: primary ? '#181B21' : disabled ? c.secondary : c.ink,
              fontWeight: '700',
              textAlign: 'center',
            },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
});

/** Quiet, borderless >=48dp secondary text action for Hick's Law hierarchy. */
export const UpiQuietLink = memo(function UpiQuietLink({
  label,
  hintLabel,
  silent = false,
  tone = 'secondary',
  onPress,
}: {
  label: string;
  hintLabel?: string;
  silent?: boolean;
  tone?: 'secondary' | 'champagne';
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hintLabel ?? label}
      onPress={() => {
        if (!silent) void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        minHeight: 48,
        minWidth: 48,
        paddingHorizontal: 12,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.55 : 1,
      })}
    >
      <Text
        style={[
          typeTokens.hint,
          {
            color: tone === 'champagne' ? c.champagne : c.secondary,
            fontWeight: '600',
            textAlign: 'center',
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
});

/** Fast staggered UI-thread entrance transition for sections inside UPI Quick-Fill. */
export function UpiSectionTransition({
  children,
  index = 0,
}: PropsWithChildren<{ index?: number }>) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(
      Math.min(index, 4) * 24,
      withSpring(1, FAST_SPRING),
    );
    return () => cancelAnimation(progress);
  }, [index, progress, reduced]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 6 }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Smooth UI-thread slide-and-spring entrance wrapper for inline Quick-Add UPI banners. */
export function UpiBannerEntrance({ children }: PropsWithChildren) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withSpring(1, FAST_SPRING);
    return () => cancelAnimation(progress);
  }, [progress, reduced]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * -8 }, { scale: 0.98 + progress.value * 0.02 }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  receiptWrap: {
    position: 'relative',
  },
  receiptBody: {
    paddingVertical: 24,
    paddingHorizontal: space.gutter,
    gap: 10,
    alignItems: 'center',
  },
  metallicFrame: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  topGlint: {
    position: 'absolute',
    top: 0,
    left: '16%',
    width: '46%',
    height: 2,
    opacity: 0.78,
  },
  diagonalSheen: {
    position: 'absolute',
    top: -20,
    bottom: -20,
    left: '20%',
    width: 44,
    opacity: 0.08,
  },
  emptyStageWrap: {
    paddingVertical: 12,
    gap: 14,
    alignItems: 'center',
  },
  scannerStage: {
    width: 200,
    height: 146,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pedestalSvg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  levitatingPrism: {
    marginBottom: 20,
  },
  pulseRing: {
    position: 'absolute',
    borderWidth: 1.5,
    top: 12,
  },
  outerRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
  },
  scanBeam: {
    position: 'absolute',
    width: 96,
    height: 2,
    borderRadius: 1,
  },
  emptyCopy: {
    alignItems: 'center',
    gap: 6,
  },
  errorStage: {
    paddingVertical: 16,
    gap: 12,
    alignItems: 'center',
  },
  savedStage: {
    paddingVertical: 20,
    gap: 18,
    alignItems: 'center',
  },
  sealStage: {
    width: 118,
    height: 118,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shockwave: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
  },
  savedFooter: {
    width: '100%',
    gap: 4,
    paddingTop: 6,
  },
});
