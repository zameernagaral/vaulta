import { type PropsWithChildren, useEffect, useId, useRef } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { Gyroscope } from 'expo-sensors';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { radius, space, useColors } from '../theme/tokens';
import { Label } from './ui';

type PrismProps = {
  size?: number;
  active?: boolean;
  animate?: boolean;
};

/** 3D extruded Brushed Gold / Titanium hexagonal UPI prism emblem with UI-thread sway. */
export function UpiPrism3D({ size = 48, active = true, animate = true }: PrismProps) {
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

  const prismStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 540 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: '8deg' },
      { scale: pop.value },
    ],
  }));

  const height = Math.round((size * 88) / 80);
  const edgeId = `upiEdge_${uid}`;
  const faceId = `upiFace_${uid}`;

  const edgeStops = active
    ? [
        ['0%', '#7C5114'],
        ['32%', '#F7D986'],
        ['70%', '#8E5F1A'],
        ['100%', '#EAC46E'],
      ]
    : [
        ['0%', '#2F3744'],
        ['35%', '#8B96A8'],
        ['70%', '#434D5D'],
        ['100%', '#7A8597'],
      ];
  const faceStops = active
    ? [
        ['0%', '#FFF2BE'],
        ['42%', '#E8C574'],
        ['58%', '#F9DC92'],
        ['100%', '#BF882E'],
      ]
    : [
        ['0%', '#6D788A'],
        ['45%', '#465061'],
        ['62%', '#5C6779'],
        ['100%', '#2C3441'],
      ];

  return (
    <Animated.View style={[{ width: size, height }, prismStyle]} accessible={false}>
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
        </Defs>
        {/* 3D extruded bevel depth */}
        <Path
          d="M40 12L68 27V62L40 78L12 62V27L40 12Z"
          fill={`url(#${edgeId})`}
        />
        {/* Sculpted hexagonal prism face */}
        <Path
          d="M40 6L68 21V56L40 72L12 56V21L40 6Z"
          fill={`url(#${faceId})`}
          stroke={active ? '#926720' : '#8491A2'}
          strokeWidth={1.5}
        />
        {/* Inner engraved crest */}
        <Path
          d="M40 12L62 24V53L40 65L18 53V24L40 12Z"
          fill="none"
          stroke={active ? '#FFF1BB' : '#BBC3CF'}
          strokeOpacity={active ? 0.72 : 0.35}
          strokeWidth={1.25}
        />
        {/* Engraved ₹ & instant-transfer chevron */}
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
        {/* Specular highlight line */}
        <Path
          d="M55 18L25 58"
          stroke="#FFF2BE"
          strokeOpacity={active ? 0.44 : 0.16}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
}

/** 3D gyroscope-tilting metallic receipt card with entrance spring and champagne sheen sweep. */
export function UpiReceiptCard3D({
  children,
  triggerKey,
}: PropsWithChildren<{ triggerKey: string }>) {
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const entrance = useSharedValue(reduced ? 1 : 0);
  const sheen = useSharedValue(-1);

  useEffect(() => {
    if (reduced) {
      entrance.value = 1;
      sheen.value = -1;
      return;
    }
    entrance.value = 0;
    entrance.value = withSpring(1, { damping: 16, stiffness: 220 });
    sheen.value = -1;
    sheen.value = withTiming(1.4, { duration: 720, easing: Easing.out(Easing.cubic) });
  }, [entrance, reduced, sheen, triggerKey]);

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

  const cardEnterStyle = useAnimatedStyle(() => ({
    opacity: entrance.value,
    transform: [
      { translateY: (1 - entrance.value) * 12 },
      { scale: 0.95 + entrance.value * 0.05 },
    ],
  }));

  const frameStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 800 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: sheen.value * 160 + tiltY.value * 18 }],
  }));

  return (
    <Animated.View style={[styles.receiptWrap, cardEnterStyle]}>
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
        <Animated.View style={[styles.topGlint, { backgroundColor: c.champagne }, sheenStyle]} />
        <View style={styles.grainWrap}>
          {Array.from({ length: 12 }, (_, i) => (
            <View key={i} style={[styles.grainLine, { backgroundColor: c.edge }]} />
          ))}
        </View>
        <View
          style={[
            styles.ticketNotchLeft,
            { backgroundColor: c.raised, borderColor: c.champagne },
          ]}
        />
        <View
          style={[
            styles.ticketNotchRight,
            { backgroundColor: c.raised, borderColor: c.champagne },
          ]}
        />
      </Animated.View>
      <View style={styles.receiptBody}>{children}</View>
    </Animated.View>
  );
}

/** Tactile 3D empty-state scanner with pulsing concentric rings and 3-step visual guide. */
export function UpiEmptyScanner3D() {
  const c = useColors();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }),
      -1,
      false,
    );
    return () => cancelAnimation(pulse);
  }, [pulse, reduced]);

  const outerRingStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 0.25 : 0.45 * (1 - pulse.value),
    transform: [{ scale: reduced ? 1 : 0.88 + pulse.value * 0.42 }],
  }));

  const innerRingStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 0.45 : 0.65 - pulse.value * 0.35,
    transform: [{ scale: reduced ? 1 : 0.94 + pulse.value * 0.18 }],
  }));

  return (
    <View
      style={[
        styles.emptyCard,
        {
          backgroundColor: c.metal,
          borderColor: c.edge,
        },
      ]}
    >
      <View style={styles.scannerStage}>
        <Animated.View
          pointerEvents="none"
          style={[styles.pulseRing, styles.outerRing, { borderColor: c.champagne }, outerRingStyle]}
        />
        <Animated.View
          pointerEvents="none"
          style={[styles.pulseRing, styles.innerRing, { borderColor: c.champagne }, innerRingStyle]}
        />
        <UpiPrism3D size={64} active animate />
      </View>

      <View style={styles.emptyCopy}>
        <Label heading>Ready for a UPI snippet</Label>
        <Label small>
          Copy a GPay, PhonePe, or Paytm payment message, then tap Paste clipboard.
        </Label>
      </View>

      <View style={styles.stepRow}>
        {(['1. Copy', '2. Paste', '3. Save'] as const).map((step) => (
          <View
            key={step}
            style={[
              styles.stepPill,
              { backgroundColor: c.raised, borderColor: c.edge },
            ]}
          >
            <Label small>{step}</Label>
          </View>
        ))}
      </View>
    </View>
  );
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
    progress.value = withSpring(1, { damping: 16, stiffness: 240 });
  }, [progress, reduced]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * -8 }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  receiptWrap: {
    position: 'relative',
  },
  receiptBody: {
    padding: space.gutter,
    gap: space.gap,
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
    position: 'absolute',
    top: 0,
    left: '16%',
    width: '44%',
    height: 2,
    opacity: 0.72,
  },
  grainWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    opacity: 0.06,
  },
  grainLine: {
    width: 1,
    height: '100%',
  },
  ticketNotchLeft: {
    position: 'absolute',
    left: -8,
    top: 96,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  ticketNotchRight: {
    position: 'absolute',
    right: -8,
    top: 96,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  emptyCard: {
    borderRadius: radius.card,
    borderTopWidth: 1,
    borderWidth: 1,
    padding: space.gutter,
    gap: 14,
    alignItems: 'center',
  },
  scannerStage: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  outerRing: {
    width: 108,
    height: 108,
    borderRadius: 54,
  },
  innerRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
  },
  emptyCopy: {
    alignItems: 'center',
    gap: 6,
  },
  stepRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  stepPill: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
});
