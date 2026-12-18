import { type PropsWithChildren, useEffect, useId, useRef } from 'react';
import { AppState, StyleSheet, View, useWindowDimensions } from 'react-native';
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
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { money } from '../services/summary';
import { radius, space, useColors } from '../theme/tokens';
import { Amount, Label, Row } from './ui';

type EmblemProps = {
  size?: number;
  active?: boolean;
  animate?: boolean;
};

/** 3D extruded Brushed Gold / Titanium twin-ring cashback medallion with UI-thread sway. */
export function CashbackLinkEmblem3D({ size = 48, active = true, animate = true }: EmblemProps) {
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
  const edgeId = `cbEdge_${uid}`;
  const faceId = `cbFace_${uid}`;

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
    <Animated.View style={[{ width: size, height }, emblemStyle]} accessible={false}>
      <Svg width={size} height={height} viewBox="0 0 80 84">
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
        {/* 3D extruded bevel base */}
        <Circle cx={40} cy={44} r={36} fill={`url(#${edgeId})`} />
        {/* Sculpted metallic medallion face */}
        <Circle
          cx={40}
          cy={40}
          r={36}
          fill={`url(#${faceId})`}
          stroke={active ? '#926720' : '#8491A2'}
          strokeWidth={1.5}
        />
        {/* Inner milled ring */}
        <Circle
          cx={40}
          cy={40}
          r={30}
          fill="none"
          stroke={active ? '#FFF1BB' : '#BBC3CF'}
          strokeOpacity={active ? 0.72 : 0.35}
          strokeWidth={1.25}
        />
        {/* Specular highlight slash */}
        <Path
          d="M54 16L24 62"
          stroke="#FFF2BE"
          strokeOpacity={active ? 0.42 : 0.16}
          strokeWidth={2}
          strokeLinecap="round"
        />
        {/* Engraved interlocking link rings + return arrow */}
        <Path
          d="M34 45L29 50A6.5 6.5 0 0 1 20 41L27 34A6.5 6.5 0 0 1 36 34M46 35L51 30A6.5 6.5 0 0 1 60 39L53 46A6.5 6.5 0 0 1 44 46"
          stroke={active ? '#4A300A' : '#E7ECF4'}
          strokeWidth={3.2}
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M34 46L46 34M27 28H42M27 33H42M32 28C40 28 40 38 32 38H29L39 48"
          stroke={active ? '#4A300A' : '#E7ECF4'}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}

type HeroProps = {
  netExpensePaise: number;
  grossExpensePaise: number;
  totalLinkedPaise: number;
  linkedCount: number;
  unlinkedCount: number;
};

/** 3D gyroscope-tilting Brushed Gold Net-Spend & Cashback hero card. */
export function CashbackNetHero3D({
  netExpensePaise,
  grossExpensePaise,
  totalLinkedPaise,
  linkedCount,
  unlinkedCount,
}: HeroProps) {
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const { width, fontScale } = useWindowDimensions();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  const netRatio =
    grossExpensePaise > 0 ? Math.max(0, Math.min(1, netExpensePaise / grossExpensePaise)) : 1;
  const savedPct =
    grossExpensePaise > 0 ? Math.round((totalLinkedPaise / grossExpensePaise) * 100) : 0;
  const barProgress = useSharedValue(reduced ? netRatio : 0);

  useEffect(() => {
    barProgress.value = reduced ? netRatio : withTiming(netRatio, { duration: 420 });
    return () => cancelAnimation(barProgress);
  }, [barProgress, netRatio, reduced]);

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
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 22 }],
  }));

  const netFillStyle = useAnimatedStyle(() => ({
    width: (barProgress.value * 100 + '%') as `${number}%`,
  }));

  return (
    <View style={styles.cardWrap}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.metallicFrame,
          {
            backgroundColor: c.metal,
            borderColor: totalLinkedPaise > 0 ? c.champagne : c.edge,
          },
          frameStyle,
        ]}
      >
        <Animated.View style={[styles.topGlint, { backgroundColor: c.champagne }, glintStyle]} />
        <View style={styles.grainWrap}>
          {Array.from({ length: 14 }, (_, i) => (
            <View key={i} style={[styles.grainLine, { backgroundColor: c.edge }]} />
          ))}
        </View>
      </Animated.View>

      <Row>
        <View style={styles.headerLeft}>
          <Label small>True net spend</Label>
          <Amount hero value={netExpensePaise} />
        </View>
        <CashbackLinkEmblem3D
          size={54}
          active={totalLinkedPaise > 0 || unlinkedCount > 0}
          animate={totalLinkedPaise > 0 || unlinkedCount > 0}
        />
      </Row>

      {grossExpensePaise > 0 && (
        <View style={{ gap: 6 }}>
          <View style={[styles.track, { backgroundColor: c.champagne, borderColor: c.edge }]}>
            <Animated.View
              style={[
                styles.netFill,
                { backgroundColor: c.ink, borderRightColor: c.canvas },
                netFillStyle,
              ]}
            />
          </View>
          <Row>
            <Label small>
              {totalLinkedPaise > 0
                ? `${linkedCount} cashback${linkedCount === 1 ? '' : 's'} applied`
                : 'No cashback linked yet'}
            </Label>
            {savedPct > 0 && <Label tone="champagne">{`${savedPct}% saved`}</Label>}
          </Row>
        </View>
      )}

      <View
        style={{
          gap: 12,
          paddingTop: 6,
          borderTopWidth: 1,
          borderTopColor: c.raised,
          flexDirection: width / fontScale < 340 ? 'column' : 'row',
        }}
      >
        <View style={{ flexGrow: 1, flexBasis: width / fontScale < 340 ? 'auto' : 0, gap: 4 }}>
          <Label small>Gross spend</Label>
          <Amount value={grossExpensePaise} />
        </View>
        <View style={{ flexGrow: 1, flexBasis: width / fontScale < 340 ? 'auto' : 0, gap: 4 }}>
          <Label small>Cashback linked</Label>
          <Label tone="champagne">{money(totalLinkedPaise)}</Label>
        </View>
      </View>

      {unlinkedCount > 0 && (
        <Label small tone="champagne">
          {`${unlinkedCount} wallet cashback${unlinkedCount === 1 ? '' : 's'} ready to tie`}
        </Label>
      )}
    </View>
  );
}

/** Tactile 3D empty-state orbit with pulsing concentric rings and 3-step visual guide. */
export function CashbackEmptyOrbit3D({ title, message }: { title: string; message: string }) {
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
      <View style={styles.orbitStage}>
        <Animated.View
          pointerEvents="none"
          style={[styles.pulseRing, styles.outerRing, { borderColor: c.champagne }, outerRingStyle]}
        />
        <Animated.View
          pointerEvents="none"
          style={[styles.pulseRing, styles.innerRing, { borderColor: c.champagne }, innerRingStyle]}
        />
        <CashbackLinkEmblem3D size={64} active animate />
      </View>

      <View style={styles.emptyCopy}>
        <Label heading>{title}</Label>
        <Label small>{message}</Label>
      </View>

      <View style={styles.stepRow}>
        {(['1. Spend', '2. Earn', '3. Link'] as const).map((step) => (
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

/** Staggered UI-thread spring entrance for cards and mode switches. */
export function CashbackCardTransition({
  children,
  index = 0,
  triggerKey = 'default',
}: PropsWithChildren<{ index?: number; triggerKey?: string }>) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(
      Math.min(index, 6) * 45,
      withSpring(1, { damping: 16, stiffness: 220 }),
    );
    return () => cancelAnimation(progress);
  }, [index, progress, reduced, triggerKey]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateY: (1 - progress.value) * 10 },
      { scale: 0.97 + progress.value * 0.03 },
    ],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
}

/** Tactile spring confirmation banner with sweeping champagne sheen on link/unlink. */
export function CashbackSnapBanner({
  message,
  triggerKey,
}: {
  message: string;
  triggerKey: number;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const entrance = useSharedValue(reduced ? 1 : 0);
  const sheen = useSharedValue(-1);

  useEffect(() => {
    if (!message) return;
    if (reduced) {
      entrance.value = 1;
      sheen.value = -1;
      return;
    }
    entrance.value = 0;
    entrance.value = withSpring(1, { damping: 14, stiffness: 260 });
    sheen.value = -1;
    sheen.value = withTiming(1.4, { duration: 640, easing: Easing.out(Easing.cubic) });
  }, [entrance, message, reduced, sheen, triggerKey]);

  const bannerStyle = useAnimatedStyle(() => ({
    opacity: entrance.value,
    transform: [
      { translateY: (1 - entrance.value) * -8 },
      { scale: 0.96 + entrance.value * 0.04 },
    ],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: sheen.value * 140 }],
  }));

  if (!message) return null;
  return (
    <Animated.View
      style={[
        styles.banner,
        { backgroundColor: c.metal, borderColor: c.champagne },
        bannerStyle,
      ]}
    >
      <Animated.View style={[styles.bannerGlint, { backgroundColor: c.champagne }, sheenStyle]} />
      <Label tone="champagne">{message}</Label>
    </Animated.View>
  );
}

/** Animated horizontal bar illustrating net spend vs cashback saved for an expense. */
export function CashbackSavingsMeter({
  grossPaise,
  netPaise,
}: {
  grossPaise: number;
  netPaise: number;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const ratio = grossPaise > 0 ? Math.max(0, Math.min(1, netPaise / grossPaise)) : 1;
  const widthVal = useSharedValue(reduced ? ratio : 1);

  useEffect(() => {
    widthVal.value = reduced ? ratio : withTiming(ratio, { duration: 360 });
    return () => cancelAnimation(widthVal);
  }, [ratio, reduced, widthVal]);

  const fillStyle = useAnimatedStyle(() => ({
    width: (widthVal.value * 100 + '%') as `${number}%`,
  }));

  return (
    <View style={[styles.meterTrack, { backgroundColor: c.champagne, borderColor: c.edge }]}>
      <Animated.View
        style={[
          styles.netFill,
          { backgroundColor: c.ink, borderRightColor: c.canvas },
          fillStyle,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cardWrap: {
    padding: space.gutter,
    gap: 12,
  },
  metallicFrame: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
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
  track: {
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    overflow: 'hidden',
  },
  meterTrack: {
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
    overflow: 'hidden',
  },
  netFill: {
    height: '100%',
    borderRightWidth: 2,
  },
  emptyCard: {
    borderRadius: radius.card,
    borderTopWidth: 1,
    borderWidth: 1,
    padding: space.gutter,
    gap: 14,
    alignItems: 'center',
  },
  orbitStage: {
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
  banner: {
    borderRadius: radius.control,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    overflow: 'hidden',
  },
  bannerGlint: {
    position: 'absolute',
    top: 0,
    left: '15%',
    width: '40%',
    height: 1.5,
    opacity: 0.75,
  },
});
