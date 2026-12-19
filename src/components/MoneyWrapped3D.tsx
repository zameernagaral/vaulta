import { memo, type PropsWithChildren, useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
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
  useAnimatedScrollHandler,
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
import { money } from '../services/summary';
import {
  WRAPPED_CARDS,
  formatMonthLabel,
  type WrappedCardId,
  type WrappedSummary,
} from '../services/wrapped';
import { radius, space, type as typeTokens, useColors } from '../theme/tokens';

const MAX_TILT_DEG = 4.5;

function clampTilt(value: number) {
  return Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, value * 2.5));
}

function triggerLightHaptic() {
  if (typeof Haptics.impactAsync === 'function') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  } else {
    void Haptics.selectionAsync().catch(() => {});
  }
}

export function useWrappedGyroTilt(enabled = true) {
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const [sensorActive, setSensorActive] = useState(false);

  useEffect(() => {
    if (!enabled || !focused || reduced) {
      tiltX.value = 0;
      tiltY.value = 0;
      setSensorActive(false);
      return;
    }

    let live = true;
    let sub: ReturnType<typeof Gyroscope.addListener> | undefined;

    const stop = () => {
      sub?.remove();
      sub = undefined;
      tiltX.value = 0;
      tiltY.value = 0;
      if (live) setSensorActive(false);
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
          tiltX.value = withTiming(clampTilt(event.x), {
            duration: 90,
            easing: Easing.out(Easing.quad),
          });
          tiltY.value = withTiming(clampTilt(event.y), {
            duration: 90,
            easing: Easing.out(Easing.quad),
          });
        });
        if (live) setSensorActive(true);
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

  return { tiltX, tiltY, sensorActive, reduced };
}

/** Calm UI-thread entrance transition for minimalist sections. */
export function WrappedSectionTransition({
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
    progress.value = withDelay(
      delay,
      withSpring(1, { damping: 22, stiffness: 260, mass: 0.65 }),
    );
    return () => {
      cancelAnimation(progress);
    };
  }, [delay, progress, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 14 }],
  }));

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

/** Clean 3D metallic pill button with crisp spring press compression. */
export function WrappedBevelKeycap({
  label,
  hintLabel,
  onPress,
  disabled = false,
  tone = 'primary',
  style,
}: {
  label: string;
  hintLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'neutral';
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const press = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => {
    if (reduced) return {};
    return {
      transform: [{ translateY: press.value * 2 }, { scale: 1 - press.value * 0.015 }],
    };
  });

  const isPrimary = tone === 'primary';
  const faceColor = isPrimary ? c.champagne : c.metal;
  const textColor = isPrimary ? c.canvas : c.ink;
  const edgeColor = isPrimary ? c.champagne : c.edge;
  const lipColor = isPrimary ? '#9E7F34' : c.canvas;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hintLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={() => {
        if (!disabled && !reduced) {
          press.value = withSpring(1, { damping: 18, stiffness: 420, mass: 0.5 });
        }
      }}
      onPressOut={() => {
        if (!reduced) {
          press.value = withSpring(0, { damping: 16, stiffness: 340, mass: 0.5 });
        }
      }}
      onPress={() => {
        if (disabled) return;
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={[styles.keycapOuter, disabled && { opacity: 0.45 }, style]}
    >
      <Animated.View
        style={[
          styles.keycapFace,
          {
            backgroundColor: faceColor,
            borderColor: edgeColor,
            borderTopColor: isPrimary ? '#F7E09E' : c.edge,
            borderBottomColor: lipColor,
          },
          animatedStyle,
        ]}
      >
        <Text
          style={[
            typeTokens.body,
            { color: textColor, fontWeight: '700', textAlign: 'center' },
          ]}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** Whisper-quiet spring-animated confirmation pill. */
export function WrappedToastBanner({ message }: { message: string }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const show = useSharedValue(0);

  useEffect(() => {
    if (!message) {
      show.value = 0;
      return;
    }
    if (reduced) {
      show.value = 1;
      return;
    }
    show.value = 0;
    show.value = withSpring(1, { damping: 18, stiffness: 220 });
    return () => {
      cancelAnimation(show);
    };
  }, [message, reduced, show]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: show.value,
    transform: [{ translateY: (1 - show.value) * 6 }],
  }));

  if (!message) return null;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.toastPill,
        { backgroundColor: c.metal, borderColor: c.champagne },
        animStyle,
      ]}
    >
      <Text style={[typeTokens.tab, { color: c.champagne }]}>{message}</Text>
    </Animated.View>
  );
}

/** 3-card fanned Brushed Gold 3D stack emblem with gentle float. */
export function WrappedDeckEmblem3D({
  size = 40,
  animate = false,
}: {
  size?: number;
  animate?: boolean;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const goldGrad = `wrappedDeckGold_${uid}`;
  const metalGrad = `wrappedDeckMetal_${uid}`;
  const bob = useSharedValue(0);
  const rock = useSharedValue(0);

  useEffect(() => {
    if (!animate || reduced) {
      bob.value = 0;
      rock.value = 0;
      return;
    }
    bob.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
        withTiming(2.5, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );
    rock.value = withRepeat(
      withSequence(
        withTiming(-4, { duration: 2400, easing: Easing.inOut(Easing.ease) }),
        withTiming(4, { duration: 2400, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(bob);
      cancelAnimation(rock);
      bob.value = 0;
      rock.value = 0;
    };
  }, [animate, bob, reduced, rock]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 400 },
      { translateY: bob.value },
      { rotateY: `${rock.value}deg` },
    ],
  }));

  return (
    <Animated.View style={floatStyle}>
      <Svg width={size} height={size} viewBox="0 0 48 48" accessible={false}>
        <Defs>
          <LinearGradient id={goldGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#F8E2A3" stopOpacity="1" />
            <Stop offset="55%" stopColor={c.champagne} stopOpacity="0.85" />
            <Stop offset="100%" stopColor="#8F7128" stopOpacity="0.95" />
          </LinearGradient>
          <LinearGradient id={metalGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={c.raised} stopOpacity="1" />
            <Stop offset="100%" stopColor={c.canvas} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect
          x="14"
          y="6"
          width="24"
          height="32"
          rx="5"
          fill={c.canvas}
          stroke={c.edge}
          strokeOpacity="0.65"
          strokeWidth="1"
          transform="rotate(13 26 22)"
        />
        <Rect
          x="11"
          y="7"
          width="24"
          height="32"
          rx="5"
          fill={c.raised}
          stroke={c.edge}
          strokeWidth="1"
          transform="rotate(4 23 23)"
        />
        <Rect
          x="8"
          y="9"
          width="25"
          height="32"
          rx="5"
          fill={`url(#${metalGrad})`}
          stroke={`url(#${goldGrad})`}
          strokeWidth="1.6"
          transform="rotate(-6 20.5 25)"
        />
        <Path
          d="M11 16 L28 14"
          stroke={c.champagne}
          strokeOpacity="0.95"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <Path
          d="M12 23 L25 22"
          stroke={c.secondary}
          strokeOpacity="0.85"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <Circle
          cx="23"
          cy="31"
          r="4.2"
          fill={c.champagne}
          fillOpacity="0.26"
          stroke={c.champagne}
          strokeWidth="1.4"
        />
        <Circle cx="23" cy="31" r="1.6" fill="#F8E2A3" />
      </Svg>
    </Animated.View>
  );
}

/** Minimalist floating 3D loading emblem. */
export function WrappedLoadingCard3D() {
  const c = useColors();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0.6);

  useEffect(() => {
    if (reduced) {
      pulse.value = 0.85;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.55, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(pulse);
    };
  }, [pulse, reduced]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  return (
    <View accessibilityLabel="Loading Monthly Wrapped" style={styles.loadingStage}>
      <WrappedDeckEmblem3D size={64} animate />
      <Animated.View style={[styles.loadingBar, { backgroundColor: c.metal }, pulseStyle]} />
    </View>
  );
}

/** Frameless, gallery-grade 3D centerpiece sculpture with tap-to-spin physics. */
export const WrappedStageModel3D = memo(function WrappedStageModel3D({
  cardId,
  summary,
  isActive,
  tiltY,
}: {
  cardId: WrappedCardId;
  summary: WrappedSummary;
  isActive: boolean;
  tiltY: SharedValue<number>;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const hover = useSharedValue(0);
  const orbit = useSharedValue(0);
  const spark = useSharedValue(0);
  const barGrow = useSharedValue(isActive ? 1 : 0.25);
  const sheen = useSharedValue(-1);
  const coinBob = useSharedValue(0);
  const corePulse = useSharedValue(1);
  const tapSpin = useSharedValue(0);
  const tapPop = useSharedValue(1);

  useEffect(() => {
    if (!isActive || reduced) {
      hover.value = 0;
      orbit.value = 0;
      spark.value = 0;
      sheen.value = 0;
      coinBob.value = 0;
      corePulse.value = 1;
      barGrow.value = isActive ? 1 : 0.4;
      return;
    }

    hover.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1900, easing: Easing.inOut(Easing.ease) }),
        withTiming(5, { duration: 1900, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );

    orbit.value = withRepeat(
      withTiming(360, { duration: 11000, easing: Easing.linear }),
      -1,
      false,
    );

    if (cardId === 'no-spend-streak') {
      spark.value = withRepeat(
        withTiming(1, { duration: 2400, easing: Easing.linear }),
        -1,
        false,
      );
      corePulse.value = withRepeat(
        withSequence(
          withTiming(1.06, { duration: 1300, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.96, { duration: 1300, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        true,
      );
    }

    if (cardId === 'saved-vs-last-month') {
      barGrow.value = 0.18;
      barGrow.value = withSpring(1, { damping: 14, stiffness: 105 });
      coinBob.value = withRepeat(
        withSequence(
          withTiming(-5, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
          withTiming(2, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        true,
      );
    }

    if (cardId === 'biggest-expense') {
      sheen.value = withRepeat(
        withSequence(
          withTiming(-1, { duration: 0 }),
          withTiming(1, { duration: 2100, easing: Easing.inOut(Easing.ease) }),
          withDelay(1200, withTiming(1, { duration: 100 })),
        ),
        -1,
        false,
      );
    }

    return () => {
      cancelAnimation(hover);
      cancelAnimation(orbit);
      cancelAnimation(spark);
      cancelAnimation(barGrow);
      cancelAnimation(sheen);
      cancelAnimation(coinBob);
      cancelAnimation(corePulse);
    };
  }, [barGrow, cardId, coinBob, corePulse, hover, isActive, orbit, reduced, sheen, spark]);

  function handleStageTap() {
    triggerLightHaptic();
    if (reduced) return;
    tapSpin.value = withTiming(tapSpin.value + 360, {
      duration: 480,
      easing: Easing.out(Easing.cubic),
    });
    tapPop.value = withSequence(
      withSpring(1.08, { damping: 14, stiffness: 320, mass: 0.6 }),
      withSpring(1, { damping: 16, stiffness: 240, mass: 0.6 }),
    );
  }

  const modelFloatStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: hover.value },
      { perspective: 720 },
      { rotateY: `${reduced ? 0 : tiltY.value * 1.5 + tapSpin.value}deg` },
      { scale: tapPop.value },
    ],
  }));

  const shadowStyle = useAnimatedStyle(() => {
    const scale = interpolate(hover.value, [-5, 5], [0.82, 1.06], Extrapolation.CLAMP);
    const opacity = interpolate(hover.value, [-5, 5], [0.24, 0.45], Extrapolation.CLAMP);
    return {
      opacity: reduced ? 0.35 : opacity,
      transform: [{ scaleX: reduced ? 1 : scale }, { scaleY: reduced ? 1 : scale }],
    };
  });

  const orbitRingStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 520 },
      { rotateX: '72deg' },
      { rotateZ: `${reduced ? 25 : orbit.value}deg` },
    ],
  }));

  const spark1Style = useAnimatedStyle(() => ({
    opacity: spark.value > 0.06 && spark.value < 0.88 ? 0.85 : 0,
    transform: [
      { translateY: -spark.value * 30 },
      { translateX: Math.sin(spark.value * Math.PI * 2) * 5 },
    ],
  }));

  const spark2Style = useAnimatedStyle(() => {
    const p = (spark.value + 0.5) % 1;
    return {
      opacity: p > 0.06 && p < 0.88 ? 0.72 : 0,
      transform: [{ translateY: -p * 26 }, { translateX: -Math.sin(p * Math.PI * 2) * 5 }],
    };
  });

  const corePulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: corePulse.value }],
  }));

  const pillarScaleStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: barGrow.value }],
  }));

  const coinFloatStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: coinBob.value },
      { perspective: 400 },
      { rotateY: `${reduced ? 0 : orbit.value * 0.5}deg` },
    ],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    opacity: reduced || !isActive ? 0 : 0.24,
    transform: [{ translateX: sheen.value * 100 }, { skewX: '-22deg' }],
  }));

  const metalGrad = `stageMetal_${uid}`;
  const goldGrad = `stageGold_${uid}`;
  const darkGoldGrad = `stageDarkGold_${uid}`;
  const glowGrad = `stageGlow_${uid}`;

  const sharePct = summary.topCategory?.sharePct ?? 0;
  const arcRadius = 52;
  const arcCirc = 2 * Math.PI * arcRadius;
  const arcDash = Math.max(0, Math.min(arcCirc, (sharePct / 100) * arcCirc));

  const prevVal = Math.max(0, Math.abs(summary.savedVsLastMonth.prevValuePaise));
  const curVal = Math.max(0, Math.abs(summary.savedVsLastMonth.currentValuePaise));
  const maxVal = Math.max(1, prevVal, curVal);
  const prevBarH = Math.max(20, Math.round((prevVal / maxVal) * 66));
  const curBarH = Math.max(20, Math.round((curVal / maxVal) * 66));
  const savedUp = summary.savedVsLastMonth.direction === 'up';
  const savedDown = summary.savedVsLastMonth.direction === 'down';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Spin 3D model"
      onPress={handleStageTap}
      style={styles.stageContainer}
    >
      {/* Subtle 3D Orbital Halo */}
      <Animated.View
        pointerEvents="none"
        style={[styles.orbitRing, { borderColor: c.champagne }, orbitRingStyle]}
      >
        <View style={[styles.orbitBead, { backgroundColor: '#F8E2A3' }]} />
      </Animated.View>

      {/* Soft Ambient Radial Glow + Minimalist Plinth */}
      <Svg
        width={184}
        height={44}
        viewBox="0 0 184 44"
        style={styles.pedestalSvg}
        accessible={false}
      >
        <Defs>
          <RadialGradient id={glowGrad} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={c.champagne} stopOpacity="0.24" />
            <Stop offset="100%" stopColor={c.champagne} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="92" cy="24" rx="84" ry="15" fill={`url(#${glowGrad})`} />
        <Ellipse
          cx="92"
          cy="24"
          rx="58"
          ry="9"
          fill="none"
          stroke={c.champagne}
          strokeOpacity="0.32"
          strokeWidth="1"
        />
      </Svg>

      {/* Dynamic contact shadow */}
      <Animated.View
        pointerEvents="none"
        style={[styles.stageShadow, { backgroundColor: '#000000' }, shadowStyle]}
      />

      <Animated.View
        renderToHardwareTextureAndroid
        shouldRasterizeIOS
        style={[styles.stageModelBox, modelFloatStyle]}
      >
        {cardId === 'top-category' && (
          <Svg width={144} height={138} viewBox="0 0 128 122" accessible={false}>
            <Defs>
              <LinearGradient id={metalGrad} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={c.raised} stopOpacity="1" />
                <Stop offset="100%" stopColor={c.canvas} stopOpacity="1" />
              </LinearGradient>
              <LinearGradient id={goldGrad} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#FFF0BD" stopOpacity="1" />
                <Stop offset="50%" stopColor={c.champagne} stopOpacity="0.95" />
                <Stop offset="100%" stopColor="#8F7128" stopOpacity="1" />
              </LinearGradient>
              <LinearGradient id={darkGoldGrad} x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#B8923A" stopOpacity="1" />
                <Stop offset="100%" stopColor="#5C4410" stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Circle
              cx="64"
              cy="60"
              r={arcRadius}
              fill={`url(#${metalGrad})`}
              stroke={c.edge}
              strokeOpacity="0.24"
              strokeWidth="7"
            />
            <Circle
              cx="64"
              cy="60"
              r={arcRadius}
              fill="none"
              stroke={`url(#${goldGrad})`}
              strokeWidth="7"
              strokeLinecap="round"
              transform="rotate(-90 64 60)"
              strokeDasharray={`${arcDash} ${arcCirc}`}
            />
            <Circle
              cx="64"
              cy="60"
              r="38"
              fill={c.metal}
              stroke={c.champagne}
              strokeOpacity="0.35"
              strokeWidth="1.2"
            />
            <Polygon
              points="40,75 45,49 56,60 64,37 72,60 83,49 88,75"
              fill={`url(#${darkGoldGrad})`}
              stroke={`url(#${goldGrad})`}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <Polygon
              points="40,75 45,49 56,60 64,37 64,75"
              fill={`url(#${goldGrad})`}
              fillOpacity="0.95"
            />
            <Polygon points="56,60 64,37 72,60 64,75" fill="#FFF0BD" fillOpacity="0.4" />
            <Rect
              x="39"
              y="74"
              width="50"
              height="6.5"
              rx="3"
              fill={`url(#${goldGrad})`}
              stroke={c.canvas}
              strokeWidth="0.8"
            />
            <Circle cx="64" cy="34" r="3.8" fill="#FFF0BD" stroke={c.canvas} strokeWidth="0.8" />
            <Circle cx="45" cy="46" r="2.6" fill={c.champagne} />
            <Circle cx="83" cy="46" r="2.6" fill={c.champagne} />
          </Svg>
        )}

        {cardId === 'no-spend-streak' && (
          <View style={styles.prismWrap}>
            <Animated.View style={corePulseStyle}>
              <Svg width={144} height={138} viewBox="0 0 128 122" accessible={false}>
                <Defs>
                  <LinearGradient id={goldGrad} x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop offset="0%" stopColor="#FFF0BD" stopOpacity="1" />
                    <Stop offset="50%" stopColor={c.champagne} stopOpacity="0.9" />
                    <Stop offset="100%" stopColor="#765510" stopOpacity="1" />
                  </LinearGradient>
                  <LinearGradient id={metalGrad} x1="0%" y1="0%" x2="0%" y2="100%">
                    <Stop offset="0%" stopColor={c.raised} stopOpacity="1" />
                    <Stop offset="100%" stopColor={c.canvas} stopOpacity="1" />
                  </LinearGradient>
                </Defs>
                <Ellipse
                  cx="64"
                  cy="74"
                  rx="46"
                  ry="11"
                  fill="none"
                  stroke={c.champagne}
                  strokeOpacity="0.3"
                  strokeWidth="1.2"
                  transform="rotate(-10 64 74)"
                />
                <Polygon
                  points="64,14 94,54 64,102 34,54"
                  fill={`url(#${metalGrad})`}
                  stroke={`url(#${goldGrad})`}
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
                <Polygon points="64,14 64,56 34,54" fill="#FFF0BD" fillOpacity="0.32" />
                <Polygon points="64,14 94,54 64,56" fill={c.champagne} fillOpacity="0.48" />
                <Polygon points="34,54 64,56 64,102" fill={c.champagne} fillOpacity="0.18" />
                <Polygon points="64,56 94,54 64,102" fill="#765510" fillOpacity="0.36" />
                <Polygon
                  points="64,34 78,55 64,78 50,55"
                  fill={`url(#${goldGrad})`}
                  stroke={c.canvas}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
                <Polygon points="64,34 78,55 64,55" fill="#FFFFFF" fillOpacity="0.36" />
              </Svg>
            </Animated.View>
            <Animated.View
              style={[styles.spark, styles.sparkLeft, { backgroundColor: c.champagne }, spark1Style]}
            />
            <Animated.View
              style={[styles.spark, styles.sparkRight, { backgroundColor: '#FFF0BD' }, spark2Style]}
            />
          </View>
        )}

        {cardId === 'saved-vs-last-month' && (
          <View style={styles.pillarsStage}>
            <Animated.View
              style={[
                styles.floatingCoin,
                {
                  backgroundColor: savedDown ? c.coral : c.champagne,
                  borderColor: savedDown ? '#FFD2CD' : '#FFF0BD',
                },
                coinFloatStyle,
              ]}
            >
              <Text style={[typeTokens.tab, { color: c.canvas, fontWeight: '800' }]}>
                {savedUp ? '↑' : savedDown ? '↓' : '₹'}
              </Text>
            </Animated.View>

            <View style={styles.pillarsRow}>
              <Animated.View style={[styles.pillarUnit, pillarScaleStyle]}>
                <View
                  style={[
                    styles.pillarTop,
                    { backgroundColor: c.secondary, borderColor: c.edge },
                  ]}
                />
                <View style={styles.pillarBodyRow}>
                  <View
                    style={[
                      styles.pillarFront,
                      { height: prevBarH, backgroundColor: c.raised, borderColor: c.edge },
                    ]}
                  />
                  <View
                    style={[
                      styles.pillarSide,
                      { height: prevBarH, backgroundColor: c.canvas, borderColor: c.edge },
                    ]}
                  />
                </View>
              </Animated.View>

              <Animated.View style={[styles.pillarUnit, pillarScaleStyle]}>
                <View
                  style={[
                    styles.pillarTop,
                    {
                      backgroundColor: savedDown ? c.coral : '#FFF0BD',
                      borderColor: savedDown ? c.coral : c.champagne,
                    },
                  ]}
                />
                <View style={styles.pillarBodyRow}>
                  <View
                    style={[
                      styles.pillarFront,
                      {
                        height: curBarH,
                        backgroundColor: savedDown ? c.coral : c.champagne,
                        borderColor: savedDown ? c.coral : '#FFF0BD',
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.pillarSide,
                      {
                        height: curBarH,
                        backgroundColor: savedDown ? '#7D2824' : '#8F7128',
                        borderColor: savedDown ? c.coral : '#8F7128',
                      },
                    ]}
                  />
                </View>
              </Animated.View>
            </View>
          </View>
        )}

        {cardId === 'biggest-expense' && (
          <View style={styles.receiptStage}>
            <View style={[styles.receiptDepthBack, { backgroundColor: '#4E390B' }]} />
            <View style={[styles.receiptDepth, { backgroundColor: '#8F7128' }]} />
            <View
              style={[
                styles.receiptPlaque,
                { backgroundColor: c.raised, borderColor: c.champagne },
              ]}
            >
              <Svg width={96} height={108} viewBox="0 0 92 102" accessible={false}>
                <Defs>
                  <LinearGradient id={goldGrad} x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop offset="0%" stopColor="#FFF0BD" stopOpacity="1" />
                    <Stop offset="100%" stopColor={c.champagne} stopOpacity="0.7" />
                  </LinearGradient>
                </Defs>
                <Rect x="10" y="10" width="72" height="7" rx="3.5" fill={`url(#${goldGrad})`} />
                <Line
                  x1="12"
                  y1="30"
                  x2="66"
                  y2="30"
                  stroke={c.ink}
                  strokeOpacity="0.88"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <Line
                  x1="12"
                  y1="42"
                  x2="54"
                  y2="42"
                  stroke={c.secondary}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <Line
                  x1="12"
                  y1="56"
                  x2="78"
                  y2="56"
                  stroke={c.edge}
                  strokeWidth="1.4"
                  strokeDasharray="3 3"
                />
                <Rect
                  x="12"
                  y="66"
                  width="46"
                  height="15"
                  rx="4"
                  fill={c.champagne}
                  fillOpacity="0.24"
                  stroke={c.champagne}
                  strokeWidth="1.2"
                />
                <Line
                  x1="20"
                  y1="73.5"
                  x2="50"
                  y2="73.5"
                  stroke={c.champagne}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <Path
                  d="M0 93 L9 100 L18 93 L27 100 L36 93 L45 100 L54 93 L63 100 L72 93 L81 100 L92 93"
                  fill="none"
                  stroke={c.champagne}
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                />
              </Svg>
              <Animated.View style={[styles.receiptSheen, sheenStyle]} />
            </View>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
});

/** Hair-thin 3dp animated story progress segments with >=48dp touch targets. */
export function WrappedProgressBar({
  activeIndex,
  onSelect,
}: {
  activeIndex: number;
  onSelect: (index: number) => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();

  return (
    <View style={styles.progressRow} accessibilityRole="tablist">
      {WRAPPED_CARDS.map((card, index) => (
        <ProgressSegment
          key={card.id}
          label={`Card ${index + 1}: ${card.title}`}
          active={index === activeIndex}
          filled={index <= activeIndex}
          reduced={reduced}
          activeColor={c.champagne}
          trackColor={c.edge}
          onPress={() => onSelect(index)}
        />
      ))}
    </View>
  );
}

function ProgressSegment({
  label,
  active,
  filled,
  reduced,
  activeColor,
  trackColor,
  onPress,
}: {
  label: string;
  active: boolean;
  filled: boolean;
  reduced: boolean;
  activeColor: string;
  trackColor: string;
  onPress: () => void;
}) {
  const fill = useSharedValue(filled ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      fill.value = filled ? 1 : 0;
      return;
    }
    fill.value = withTiming(filled ? 1 : 0, {
      duration: active ? 190 : 120,
      easing: Easing.out(Easing.cubic),
    });
  }, [active, fill, filled, reduced]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, fill.value * 100))}%`,
    opacity: active ? 1 : 0.45,
  }));

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={styles.progressHit}
    >
      <View
        style={[
          styles.progressTrack,
          { backgroundColor: trackColor, opacity: active ? 0.38 : 0.22 },
        ]}
      >
        <Animated.View style={[styles.progressFill, { backgroundColor: activeColor }, fillStyle]} />
      </View>
    </Pressable>
  );
}

/** Ultra-minimalist 4-element gallery card: eyebrow, 3D centerpiece, hero metric, 2-line takeaway. */
export const WrappedCardView = memo(function WrappedCardView({
  cardId,
  index,
  isActive,
  summary,
  scrollX,
  tiltX,
  tiltY,
  width,
}: {
  cardId: WrappedCardId;
  index: number;
  isActive: boolean;
  summary: WrappedSummary;
  scrollX: SharedValue<number>;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
  width: number;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const contentPop = useSharedValue(isActive ? 1 : 0.78);

  useEffect(() => {
    if (reduced) {
      contentPop.value = 1;
      return;
    }
    if (isActive) {
      contentPop.value = 0.9;
      contentPop.value = withSpring(1, { damping: 20, stiffness: 280, mass: 0.6 });
    } else {
      contentPop.value = withTiming(0.9, { duration: 120 });
    }
  }, [contentPop, isActive, reduced]);

  const card3DStyle = useAnimatedStyle(() => {
    if (reduced) {
      return { opacity: 1, transform: [{ scale: 1 }] };
    }
    const position = width > 0 ? (scrollX.value - index * width) / width : 0;
    const clamped = Math.max(-1, Math.min(1, position));
    const coverflowRotateY = clamped * -12;
    const coverflowScale = interpolate(
      Math.abs(clamped),
      [0, 1],
      [1, 0.92],
      Extrapolation.CLAMP,
    );
    const coverflowOpacity = interpolate(
      Math.abs(clamped),
      [0, 1],
      [1, 0.55],
      Extrapolation.CLAMP,
    );

    return {
      opacity: coverflowOpacity,
      transform: [
        { perspective: 950 },
        { rotateX: `${isActive ? tiltX.value : 0}deg` },
        { rotateY: `${coverflowRotateY + (isActive ? tiltY.value : 0)}deg` },
        { scale: coverflowScale },
      ],
    };
  });

  const heroRevealStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 1 : contentPop.value,
    transform: [{ translateY: reduced ? 0 : (1 - contentPop.value) * 8 }],
  }));

  const { topCategory, noSpendStreak, savedVsLastMonth, biggestExpense } = summary;
  const prevLabel = formatMonthLabel(savedVsLastMonth.prevPeriod);

  let eyebrow = '';
  let heroText = '—';
  let heroColor = c.ink;
  let line1 = '';
  let line2 = '';

  if (cardId === 'top-category') {
    eyebrow = 'TOP CATEGORY';
    if (topCategory) {
      heroText = money(topCategory.amountPaise);
      line1 = topCategory.name;
      line2 = `${topCategory.sharePct}% of monthly spend`;
    } else {
      heroText = money(0);
      line1 = 'No expenses logged';
    }
  } else if (cardId === 'no-spend-streak') {
    eyebrow = 'NO-SPEND STREAK';
    heroText = `${noSpendStreak.bestDays} ${noSpendStreak.bestDays === 1 ? 'day' : 'days'}`;
    heroColor = noSpendStreak.bestDays > 0 ? c.champagne : c.ink;
    line1 = noSpendStreak.rangeLabel ?? 'Every day had spend';
    line2 = `${noSpendStreak.noSpendCount} of ${noSpendStreak.elapsedDays} days ₹0`;
  } else if (cardId === 'saved-vs-last-month') {
    eyebrow = `VS. ${prevLabel.toUpperCase()}`;
    if (!savedVsLastMonth.prevMonthAvailable) {
      heroText = 'Offline';
      line1 = `${prevLabel} is offline`;
      line2 = 'Connect to compare';
    } else if (!savedVsLastMonth.prevHasData) {
      heroText = money(savedVsLastMonth.currentValuePaise);
      line1 = `No data in ${prevLabel}`;
      line2 = 'Baseline starts next month';
    } else {
      const sign =
        savedVsLastMonth.deltaPaise > 0 ? '+' : savedVsLastMonth.deltaPaise < 0 ? '−' : '';
      heroText = `${sign}${money(Math.abs(savedVsLastMonth.deltaPaise))}`;
      heroColor =
        savedVsLastMonth.direction === 'up'
          ? c.champagne
          : savedVsLastMonth.direction === 'down'
            ? c.coral
            : c.ink;
      if (savedVsLastMonth.mode === 'savings') {
        line1 =
          savedVsLastMonth.direction === 'up'
            ? `Saved more than ${prevLabel}`
            : savedVsLastMonth.direction === 'down'
              ? `Saved less than ${prevLabel}`
              : `Matched ${prevLabel}`;
      } else {
        line1 =
          savedVsLastMonth.direction === 'up'
            ? `Spent less than ${prevLabel}`
            : savedVsLastMonth.direction === 'down'
              ? `Spent more than ${prevLabel}`
              : `Matched ${prevLabel}`;
      }
      line2 = `${money(savedVsLastMonth.currentValuePaise)} vs ${money(savedVsLastMonth.prevValuePaise)}`;
    }
  } else {
    eyebrow = 'BIGGEST EXPENSE';
    if (biggestExpense) {
      heroText = money(biggestExpense.amountPaise);
      line1 = biggestExpense.note
        ? `${biggestExpense.categoryName} · ${biggestExpense.note}`
        : biggestExpense.categoryName;
      line2 =
        biggestExpense.cashbackPaise > 0
          ? `${biggestExpense.dateLabel} · −${money(biggestExpense.cashbackPaise)} cashback`
          : `${biggestExpense.dateLabel} · ${biggestExpense.shareOfMonthPct}% of month`;
    } else {
      heroText = money(0);
      line1 = 'No expenses logged';
    }
  }

  return (
    <View style={{ width, justifyContent: 'center' }}>
      <Animated.View
        renderToHardwareTextureAndroid
        shouldRasterizeIOS
        style={[styles.card, card3DStyle]}
      >
        <Text style={[typeTokens.tab, styles.eyebrow, { color: c.champagne }]}>{eyebrow}</Text>

        <WrappedStageModel3D
          cardId={cardId}
          summary={summary}
          isActive={isActive}
          tiltY={tiltY}
        />

        <Animated.View style={[styles.metricWrap, heroRevealStyle]}>
          <Text style={[styles.heroValue, typeTokens.numeric, { color: heroColor }]}>
            {heroText}
          </Text>

          <View style={styles.takeawayBlock}>
            <Text
              style={[
                typeTokens.body,
                { color: c.ink, fontWeight: '600', textAlign: 'center' },
              ]}
            >
              {line1}
            </Text>
            {!!line2 && (
              <Text style={[typeTokens.hint, { color: c.secondary, textAlign: 'center' }]}>
                {line2}
              </Text>
            )}
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
});

/** Hick's Law deck: swipeable 3D coverflow + ONE primary thumb action. */
export function WrappedCardDeck({
  summary,
  activeIndex,
  onSelectIndex,
  onDone,
  onShare,
  tiltX,
  tiltY,
}: {
  summary: WrappedSummary;
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onDone: () => void;
  onShare?: () => void;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
}) {
  const c = useColors();
  const { width: windowWidth } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const cardWidth =
    measuredWidth > 0 ? measuredWidth : Math.max(240, windowWidth - space.gutter * 2);
  const listRef = useRef<FlatList<(typeof WRAPPED_CARDS)[number]>>(null);
  const swipeIndexRef = useRef<number | null>(null);
  const lastWidthRef = useRef(cardWidth);
  const scrollX = useSharedValue(activeIndex * cardWidth);

  const isFirst = activeIndex === 0;
  const isLast = activeIndex === WRAPPED_CARDS.length - 1;

  useEffect(() => {
    const targetOffset = activeIndex * cardWidth;
    if (lastWidthRef.current !== cardWidth) {
      lastWidthRef.current = cardWidth;
      scrollX.value = targetOffset;
      try {
        listRef.current?.scrollToOffset({ offset: targetOffset, animated: false });
      } catch {
        // Ignore scroll errors during unmount.
      }
      return;
    }

    if (swipeIndexRef.current === activeIndex) {
      swipeIndexRef.current = null;
      return;
    }

    try {
      listRef.current?.scrollToOffset({ offset: targetOffset, animated: true });
    } catch {
      // Ignore scroll errors during unmount.
    }
  }, [activeIndex, cardWidth, scrollX]);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  const goTo = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(WRAPPED_CARDS.length - 1, next));
      if (clamped === activeIndex) return;
      swipeIndexRef.current = null;
      void Haptics.selectionAsync().catch(() => {});
      onSelectIndex(clamped);
    },
    [activeIndex, onSelectIndex],
  );

  const handleMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetX = event.nativeEvent.contentOffset.x;
      const next = Math.max(
        0,
        Math.min(WRAPPED_CARDS.length - 1, Math.round(offsetX / cardWidth)),
      );
      if (next !== activeIndex) {
        swipeIndexRef.current = next;
        void Haptics.selectionAsync().catch(() => {});
        onSelectIndex(next);
      }
    },
    [activeIndex, cardWidth, onSelectIndex],
  );

  const renderCard = useCallback(
    ({ item, index }: { item: (typeof WRAPPED_CARDS)[number]; index: number }) => (
      <WrappedCardView
        cardId={item.id}
        index={index}
        isActive={index === activeIndex}
        summary={summary}
        scrollX={scrollX}
        tiltX={tiltX}
        tiltY={tiltY}
        width={cardWidth}
      />
    ),
    [activeIndex, cardWidth, scrollX, summary, tiltX, tiltY],
  );

  return (
    <View
      style={styles.deckWrap}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 0 && w !== measuredWidth) setMeasuredWidth(w);
      }}
    >
      <View style={styles.listStage}>
        <Animated.FlatList
          ref={listRef}
          data={WRAPPED_CARDS}
          keyExtractor={(item) => item.id}
          horizontal
          pagingEnabled
          snapToAlignment="center"
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          windowSize={5}
          onScroll={scrollHandler}
          onMomentumScrollEnd={handleMomentumEnd}
          getItemLayout={(_, index) => ({
            length: cardWidth,
            offset: cardWidth * index,
            index,
          })}
          renderItem={renderCard}
        />
      </View>

      {/* Hick's Law thumb-zone: ONE primary CTA, quiet back arrow when needed */}
      <View style={styles.ctaArea}>
        <View style={styles.navRow}>
          {!isFirst && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous card"
              onPress={() => goTo(activeIndex - 1)}
              style={styles.backIconBtn}
            >
              <Text style={[typeTokens.title, { color: c.secondary }]}>‹</Text>
            </Pressable>
          )}
          <WrappedBevelKeycap
            label={isLast ? 'Done' : 'Next'}
            hintLabel={isLast ? 'Close Money Wrapped' : 'Show next recap card'}
            tone="primary"
            onPress={() => (isLast ? onDone() : goTo(activeIndex + 1))}
            style={styles.primaryCta}
          />
        </View>

        {isLast && onShare && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share monthly wrapped recap"
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onShare();
            }}
            style={styles.quietBtn}
          >
            <Text style={[typeTokens.hint, { color: c.champagne }]}>Share recap</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** Frameless minimalist empty state with floating 3D emblem and single primary CTA. */
export function WrappedEmptyState3D({
  periodLabel,
  onLogEntry,
  onPrevMonth,
}: {
  periodLabel: string;
  onLogEntry: () => void;
  onPrevMonth: () => void;
}) {
  const c = useColors();
  return (
    <View style={styles.emptyWrap}>
      <WrappedDeckEmblem3D size={76} animate />
      <Text
        accessibilityRole="header"
        style={[typeTokens.section, { color: c.ink, textAlign: 'center' }]}
      >
        {`Nothing in ${periodLabel}`}
      </Text>
      <Text style={[typeTokens.hint, { color: c.secondary, textAlign: 'center' }]}>
        Log an expense to start your monthly recap.
      </Text>
      <WrappedBevelKeycap
        label="Log entry"
        tone="primary"
        onPress={onLogEntry}
        style={styles.emptyCta}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Check previous month"
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          onPrevMonth();
        }}
        style={styles.quietBtn}
      >
        <Text style={[typeTokens.hint, { color: c.secondary }]}>Check previous month</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  keycapOuter: {
    minHeight: 52,
    minWidth: 48,
    justifyContent: 'center',
  },
  keycapFace: {
    minHeight: 52,
    paddingHorizontal: 24,
    borderRadius: 999,
    borderWidth: 1,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  loadingStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    minHeight: 360,
  },
  loadingBar: {
    width: 120,
    height: 12,
    borderRadius: 6,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 6,
  },
  progressHit: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
  },
  progressTrack: {
    height: 3,
    borderRadius: 1.5,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 1.5,
  },
  deckWrap: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 12,
  },
  listStage: {
    flex: 1,
    justifyContent: 'center',
  },
  card: {
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  eyebrow: {
    letterSpacing: 2,
    textAlign: 'center',
  },
  stageContainer: {
    height: 176,
    width: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitRing: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 1,
    opacity: 0.28,
    alignItems: 'center',
  },
  orbitBead: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: -3,
  },
  pedestalSvg: {
    position: 'absolute',
    bottom: 2,
  },
  stageShadow: {
    position: 'absolute',
    bottom: 18,
    width: 72,
    height: 10,
    borderRadius: 999,
  },
  stageModelBox: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  prismWrap: {
    width: 144,
    height: 138,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spark: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  sparkLeft: {
    left: 28,
    top: 62,
  },
  sparkRight: {
    right: 28,
    top: 64,
  },
  pillarsStage: {
    width: 144,
    height: 130,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 12,
  },
  floatingCoin: {
    position: 'absolute',
    top: 6,
    right: 20,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillarsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 22,
  },
  pillarUnit: {
    alignItems: 'flex-start',
  },
  pillarTop: {
    width: 36,
    height: 9,
    borderWidth: 1,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    transform: [{ skewX: '-28deg' }, { translateX: 4 }],
  },
  pillarBodyRow: {
    flexDirection: 'row',
  },
  pillarFront: {
    width: 28,
    borderWidth: 1,
  },
  pillarSide: {
    width: 8,
    borderWidth: 1,
    transform: [{ skewY: '-28deg' }, { translateY: -2 }],
  },
  receiptStage: {
    width: 112,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptDepthBack: {
    position: 'absolute',
    width: 96,
    height: 108,
    borderRadius: 10,
    transform: [{ translateX: 7 }, { translateY: 7 }, { rotate: '-3deg' }],
  },
  receiptDepth: {
    position: 'absolute',
    width: 96,
    height: 108,
    borderRadius: 10,
    transform: [{ translateX: 4 }, { translateY: 4 }, { rotate: '-3deg' }],
  },
  receiptPlaque: {
    width: 96,
    height: 108,
    borderRadius: 10,
    borderWidth: 1.5,
    overflow: 'hidden',
    transform: [{ rotate: '-3deg' }],
  },
  receiptSheen: {
    position: 'absolute',
    top: -12,
    bottom: -12,
    width: 24,
    backgroundColor: '#FFFFFF',
  },
  metricWrap: {
    alignItems: 'center',
    gap: 10,
  },
  heroValue: {
    fontSize: 42,
    lineHeight: 50,
    fontWeight: '700',
    textAlign: 'center',
  },
  takeawayBlock: {
    gap: 4,
    alignItems: 'center',
  },
  ctaArea: {
    gap: 4,
    alignItems: 'center',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
  },
  backIconBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCta: {
    flex: 1,
  },
  emptyWrap: {
    flex: 1,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  emptyCta: {
    minWidth: 200,
    marginTop: 8,
  },
  quietBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
