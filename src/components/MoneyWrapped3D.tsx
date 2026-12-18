import { memo, type PropsWithChildren, useEffect, useId, useRef, useState } from 'react';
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

const MAX_TILT_DEG = 4;

function clampTilt(value: number) {
  return Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, value * 2.4));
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
        Gyroscope.setUpdateInterval(32);
        sub = Gyroscope.addListener((event) => {
          tiltX.value = withSpring(clampTilt(event.x), { overshootClamping: true });
          tiltY.value = withSpring(clampTilt(event.y), { overshootClamping: true });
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

/** Staggered UI-thread entrance transition for sections. */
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
      withSpring(1, { damping: 18, stiffness: 160, mass: 0.9 }),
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

/** 3D extruded metallic keycap button with physical spring press compression. */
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
    return { transform: [{ translateY: press.value * 2 }] };
  });

  const isPrimary = tone === 'primary';
  const faceColor = isPrimary ? c.champagne : c.raised;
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
          press.value = withSpring(1, { damping: 16, stiffness: 320 });
        }
      }}
      onPressOut={() => {
        if (!reduced) {
          press.value = withSpring(0, { damping: 14, stiffness: 260 });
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
            borderTopColor: isPrimary ? '#F7E09E' : c.champagne,
            borderBottomColor: lipColor,
          },
          animatedStyle,
        ]}
      >
        <View
          style={[
            styles.keycapGlint,
            { backgroundColor: isPrimary ? '#FFFFFF55' : '#FFFFFF22' },
          ]}
        />
        <Text style={[typeTokens.body, { color: textColor, fontWeight: '700', textAlign: 'center' }]}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** Spring-animated Brushed Gold confirmation pill. */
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
    show.value = withSpring(1, { damping: 16, stiffness: 220 });
    return () => {
      cancelAnimation(show);
    };
  }, [message, reduced, show]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: show.value,
    transform: [
      { translateY: (1 - show.value) * 8 },
      { scale: 0.94 + show.value * 0.06 },
    ],
  }));

  if (!message) return null;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.toastPill,
        {
          backgroundColor: c.metal,
          borderColor: c.champagne,
        },
        animStyle,
      ]}
    >
      <View style={[styles.toastDot, { backgroundColor: c.champagne }]} />
      <Text style={[typeTokens.hint, { color: c.champagne, flexShrink: 1 }]}>{message}</Text>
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

  useEffect(() => {
    if (!animate || reduced) {
      bob.value = 0;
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
    return () => {
      cancelAnimation(bob);
      bob.value = 0;
    };
  }, [animate, bob, reduced]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }],
  }));

  return (
    <Animated.View style={floatStyle}>
      <Svg width={size} height={size} viewBox="0 0 48 48" accessible={false}>
        <Defs>
          <LinearGradient id={goldGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={c.champagne} stopOpacity="1" />
            <Stop offset="55%" stopColor={c.champagne} stopOpacity="0.6" />
            <Stop offset="100%" stopColor={c.edge} stopOpacity="0.85" />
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
          strokeOpacity="0.9"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <Path
          d="M12 23 L25 22"
          stroke={c.secondary}
          strokeOpacity="0.8"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <Circle
          cx="23"
          cy="31"
          r="4"
          fill={c.champagne}
          fillOpacity="0.22"
          stroke={c.champagne}
          strokeWidth="1.4"
        />
        <Circle cx="23" cy="31" r="1.5" fill={c.champagne} />
      </Svg>
    </Animated.View>
  );
}

/** Centered 136dp 3D stage model tailored to each of the 4 Wrapped cards. */
export function WrappedStageModel3D({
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
  const spark = useSharedValue(0);
  const barGrow = useSharedValue(isActive ? 1 : 0.25);
  const sheen = useSharedValue(-1);

  useEffect(() => {
    if (!isActive || reduced) {
      hover.value = 0;
      spark.value = 0;
      sheen.value = 0;
      barGrow.value = isActive ? 1 : 0.4;
      return;
    }

    hover.value = withRepeat(
      withSequence(
        withTiming(-3.5, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
        withTiming(3.5, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );

    if (cardId === 'no-spend-streak') {
      spark.value = withRepeat(
        withTiming(1, { duration: 2200, easing: Easing.linear }),
        -1,
        false,
      );
    }

    if (cardId === 'saved-vs-last-month') {
      barGrow.value = 0.2;
      barGrow.value = withSpring(1, { damping: 14, stiffness: 110 });
    }

    if (cardId === 'biggest-expense') {
      sheen.value = withRepeat(
        withSequence(
          withTiming(-1, { duration: 0 }),
          withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.ease) }),
          withDelay(900, withTiming(1, { duration: 100 })),
        ),
        -1,
        false,
      );
    }

    return () => {
      cancelAnimation(hover);
      cancelAnimation(spark);
      cancelAnimation(barGrow);
      cancelAnimation(sheen);
    };
  }, [barGrow, cardId, hover, isActive, reduced, sheen, spark]);

  const modelFloatStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: hover.value },
      { perspective: 600 },
      { rotateY: `${reduced ? 0 : tiltY.value * 1.15}deg` },
    ],
  }));

  const spark1Style = useAnimatedStyle(() => ({
    opacity: spark.value > 0.05 && spark.value < 0.9 ? 0.9 : 0,
    transform: [
      { translateY: -spark.value * 26 },
      { translateX: Math.sin(spark.value * Math.PI * 2) * 5 },
    ],
  }));

  const spark2Style = useAnimatedStyle(() => {
    const p = (spark.value + 0.33) % 1;
    return {
      opacity: p > 0.05 && p < 0.9 ? 0.75 : 0,
      transform: [{ translateY: -p * 24 }, { translateX: -Math.sin(p * Math.PI * 2) * 4 }],
    };
  });

  const spark3Style = useAnimatedStyle(() => {
    const p = (spark.value + 0.66) % 1;
    return {
      opacity: p > 0.05 && p < 0.9 ? 0.85 : 0,
      transform: [{ translateY: -p * 20 }],
    };
  });

  const pillarScaleStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: barGrow.value }],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    opacity: reduced || !isActive ? 0 : 0.24,
    transform: [{ translateX: sheen.value * 90 }, { skewX: '-22deg' }],
  }));

  const metalGrad = `stageMetal_${uid}`;
  const goldGrad = `stageGold_${uid}`;
  const pedestalGrad = `stagePedestal_${uid}`;

  const sharePct = summary.topCategory?.sharePct ?? 0;
  const arcRadius = 46;
  const arcCirc = 2 * Math.PI * arcRadius;
  const arcDash = Math.max(0, Math.min(arcCirc, (sharePct / 100) * arcCirc));

  const prevVal = Math.max(0, Math.abs(summary.savedVsLastMonth.prevValuePaise));
  const curVal = Math.max(0, Math.abs(summary.savedVsLastMonth.currentValuePaise));
  const maxVal = Math.max(1, prevVal, curVal);
  const prevBarH = Math.max(18, Math.round((prevVal / maxVal) * 60));
  const curBarH = Math.max(18, Math.round((curVal / maxVal) * 60));
  const savedUp = summary.savedVsLastMonth.direction === 'up';
  const savedDown = summary.savedVsLastMonth.direction === 'down';

  return (
    <View style={styles.stageContainer}>
      <Svg width={144} height={34} viewBox="0 0 144 34" style={styles.pedestalSvg} accessible={false}>
        <Defs>
          <LinearGradient id={pedestalGrad} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={c.canvas} stopOpacity="1" />
            <Stop offset="50%" stopColor={c.raised} stopOpacity="1" />
            <Stop offset="100%" stopColor={c.canvas} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Ellipse cx="72" cy="22" rx="58" ry="10" fill={`url(#${pedestalGrad})`} stroke={c.edge} strokeWidth="1" />
        <Ellipse cx="72" cy="18" rx="58" ry="10" fill={c.metal} stroke={c.champagne} strokeOpacity="0.45" strokeWidth="1" />
        <Ellipse cx="72" cy="18" rx="36" ry="6" fill="none" stroke={c.champagne} strokeOpacity="0.22" strokeWidth="1" />
      </Svg>

      <Animated.View style={[styles.stageModelBox, modelFloatStyle]}>
        {cardId === 'top-category' && (
          <Svg width={124} height={120} viewBox="0 0 120 116" accessible={false}>
            <Defs>
              <LinearGradient id={metalGrad} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={c.raised} stopOpacity="1" />
                <Stop offset="100%" stopColor={c.canvas} stopOpacity="1" />
              </LinearGradient>
              <LinearGradient id={goldGrad} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#F8E2A3" stopOpacity="1" />
                <Stop offset="55%" stopColor={c.champagne} stopOpacity="0.9" />
                <Stop offset="100%" stopColor="#8F7128" stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Circle cx="60" cy="56" r={arcRadius} fill={`url(#${metalGrad})`} stroke={c.edge} strokeOpacity="0.35" strokeWidth="7" />
            <Circle
              cx="60"
              cy="56"
              r={arcRadius}
              fill="none"
              stroke={`url(#${goldGrad})`}
              strokeWidth="7"
              strokeLinecap="round"
              transform="rotate(-90 60 56)"
              strokeDasharray={`${arcDash} ${arcCirc}`}
            />
            <Circle cx="60" cy="56" r="34" fill={c.metal} stroke={c.champagne} strokeOpacity="0.4" strokeWidth="1.2" />
            <Polygon points="38,70 43,46 53,56 60,36 67,56 77,46 82,70" fill="#8F7128" stroke={`url(#${goldGrad})`} strokeWidth="1.5" strokeLinejoin="round" />
            <Polygon points="38,70 43,46 53,56 60,36 60,70" fill={`url(#${goldGrad})`} fillOpacity="0.92" />
            <Polygon points="60,36 67,56 77,46 82,70 60,70" fill={c.champagne} fillOpacity="0.58" />
            <Rect x="37" y="69" width="46" height="6" rx="2.5" fill={`url(#${goldGrad})`} stroke={c.canvas} strokeWidth="0.8" />
            <Circle cx="60" cy="34" r="3.5" fill="#F8E2A3" stroke={c.canvas} strokeWidth="0.8" />
            <Circle cx="43" cy="44" r="2.5" fill={c.champagne} />
            <Circle cx="77" cy="44" r="2.5" fill={c.champagne} />
          </Svg>
        )}

        {cardId === 'no-spend-streak' && (
          <View style={styles.prismWrap}>
            <Svg width={124} height={120} viewBox="0 0 120 116" accessible={false}>
              <Defs>
                <LinearGradient id={goldGrad} x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor="#F8E2A3" stopOpacity="1" />
                  <Stop offset="55%" stopColor={c.champagne} stopOpacity="0.85" />
                  <Stop offset="100%" stopColor="#765510" stopOpacity="1" />
                </LinearGradient>
                <LinearGradient id={metalGrad} x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0%" stopColor={c.raised} stopOpacity="1" />
                  <Stop offset="100%" stopColor={c.canvas} stopOpacity="1" />
                </LinearGradient>
              </Defs>
              <Ellipse cx="60" cy="76" rx="40" ry="11" fill="none" stroke={c.champagne} strokeOpacity="0.35" strokeWidth="1.4" />
              <Polygon points="60,18 86,52 60,94 34,52" fill={`url(#${metalGrad})`} stroke={`url(#${goldGrad})`} strokeWidth="1.8" strokeLinejoin="round" />
              <Polygon points="60,18 60,94 34,52" fill={`url(#${goldGrad})`} fillOpacity="0.28" />
              <Polygon points="60,18 86,52 60,54" fill="#F8E2A3" fillOpacity="0.4" />
              <Polygon points="34,52 60,54 60,94" fill={c.champagne} fillOpacity="0.2" />
              <Polygon points="60,34 73,53 60,72 47,53" fill={`url(#${goldGrad})`} stroke={c.canvas} strokeWidth="0.9" strokeLinejoin="round" />
              <Polygon points="60,34 73,53 60,53" fill="#FFFFFF" fillOpacity="0.28" />
            </Svg>
            <Animated.View style={[styles.spark, styles.sparkLeft, { backgroundColor: c.champagne }, spark1Style]} />
            <Animated.View style={[styles.spark, styles.sparkRight, { backgroundColor: '#F8E2A3' }, spark2Style]} />
            <Animated.View style={[styles.spark, styles.sparkCenter, { backgroundColor: c.champagne }, spark3Style]} />
          </View>
        )}

        {cardId === 'saved-vs-last-month' && (
          <View style={styles.pillarsStage}>
            <View style={styles.pillarsRow}>
              <Animated.View style={[styles.pillarUnit, pillarScaleStyle]}>
                <View style={[styles.pillarTop, { backgroundColor: c.secondary, borderColor: c.edge }]} />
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
                      backgroundColor: savedDown ? c.coral : '#F8E2A3',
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
                        borderColor: savedDown ? c.coral : '#F8E2A3',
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

            <View
              style={[
                styles.directionBadge,
                {
                  backgroundColor: c.metal,
                  borderColor: savedUp ? c.champagne : savedDown ? c.coral : c.edge,
                },
              ]}
            >
              <Text
                style={[
                  typeTokens.hint,
                  {
                    color: savedUp ? c.champagne : savedDown ? c.coral : c.secondary,
                    fontWeight: '700',
                  },
                ]}
              >
                {savedUp ? '↑' : savedDown ? '↓' : '→'}
              </Text>
            </View>
          </View>
        )}

        {cardId === 'biggest-expense' && (
          <View style={styles.receiptStage}>
            <View style={[styles.receiptDepth, { backgroundColor: '#765510' }]} />
            <View style={[styles.receiptPlaque, { backgroundColor: c.raised, borderColor: c.champagne }]}>
              <Svg width={86} height={96} viewBox="0 0 86 96" accessible={false}>
                <Defs>
                  <LinearGradient id={goldGrad} x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop offset="0%" stopColor="#F8E2A3" stopOpacity="1" />
                    <Stop offset="100%" stopColor={c.champagne} stopOpacity="0.6" />
                  </LinearGradient>
                </Defs>
                <Rect x="10" y="10" width="66" height="6" rx="3" fill={`url(#${goldGrad})`} />
                <Line x1="12" y1="28" x2="62" y2="28" stroke={c.ink} strokeOpacity="0.85" strokeWidth="3" strokeLinecap="round" />
                <Line x1="12" y1="40" x2="54" y2="40" stroke={c.secondary} strokeWidth="2.5" strokeLinecap="round" />
                <Line x1="12" y1="52" x2="70" y2="52" stroke={c.edge} strokeWidth="1.5" strokeDasharray="3 3" />
                <Rect x="12" y="62" width="44" height="14" rx="4" fill={c.champagne} fillOpacity="0.22" stroke={c.champagne} strokeWidth="1.2" />
                <Line x1="20" y1="69" x2="48" y2="69" stroke={c.champagne} strokeWidth="2.5" strokeLinecap="round" />
                <Path d="M0 88 L8 95 L16 88 L24 95 L32 88 L40 95 L48 88 L56 95 L64 88 L72 95 L80 88 L86 95" fill="none" stroke={c.champagne} strokeOpacity="0.55" strokeWidth="1.5" />
              </Svg>
              <Animated.View style={[styles.receiptSheen, sheenStyle]} />
            </View>
          </View>
        )}
      </Animated.View>
    </View>
  );
}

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
      duration: active ? 280 : 180,
      easing: Easing.out(Easing.cubic),
    });
  }, [active, fill, filled, reduced]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, fill.value * 100))}%`,
    opacity: active ? 1 : 0.55,
  }));

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={styles.progressHit}
    >
      <View style={[styles.progressTrack, { backgroundColor: trackColor, opacity: 0.3 }]}>
        <Animated.View style={[styles.progressFill, { backgroundColor: activeColor }, fillStyle]} />
      </View>
    </Pressable>
  );
}

/** Minimalist 4-element Brushed Gold hero card: eyebrow, 3D model, metric, 2-line takeaway. */
export const WrappedCardView = memo(function WrappedCardView({
  cardId,
  isActive,
  summary,
  tiltX,
  tiltY,
  width,
}: {
  cardId: WrappedCardId;
  isActive: boolean;
  summary: WrappedSummary;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
  width: number;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const activeScale = useSharedValue(isActive ? 1 : 0.94);

  useEffect(() => {
    if (reduced) {
      activeScale.value = 1;
      return;
    }
    activeScale.value = withSpring(isActive ? 1 : 0.94, { damping: 17, stiffness: 180 });
  }, [activeScale, isActive, reduced]);

  const card3DStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 1 : isActive ? 1 : 0.72,
    transform: [
      { perspective: 950 },
      { rotateX: `${reduced || !isActive ? 0 : tiltX.value}deg` },
      { rotateY: `${reduced || !isActive ? 0 : tiltY.value}deg` },
      { scale: activeScale.value },
    ],
  }));

  const rimGlintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: reduced || !isActive ? 0 : tiltY.value * 14 }],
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
    <View style={{ width, paddingVertical: 4 }}>
      <Animated.View
        style={[
          styles.card,
          {
            backgroundColor: c.metal,
            borderColor: c.edge,
            borderTopColor: c.champagne,
            borderBottomColor: '#0A0D12',
          },
          card3DStyle,
        ]}
      >
        <Animated.View
          style={[styles.specularRim, { backgroundColor: c.champagne }, rimGlintStyle]}
        />

        <Text style={[typeTokens.tab, styles.eyebrow, { color: c.champagne }]}>{eyebrow}</Text>

        <WrappedStageModel3D
          cardId={cardId}
          summary={summary}
          isActive={isActive}
          tiltY={tiltY}
        />

        <Text style={[styles.heroValue, typeTokens.numeric, { color: heroColor }]}>{heroText}</Text>

        <View style={styles.takeawayBlock}>
          <Text style={[typeTokens.body, { color: c.ink, fontWeight: '600', textAlign: 'center' }]}>
            {line1}
          </Text>
          {!!line2 && (
            <Text style={[typeTokens.hint, { color: c.secondary, textAlign: 'center' }]}>
              {line2}
            </Text>
          )}
        </View>
      </Animated.View>
    </View>
  );
});

/** Minimalist swipeable deck with a single primary thumb CTA and quiet back arrow. */
export function WrappedCardDeck({
  summary,
  activeIndex,
  onSelectIndex,
  onDone,
  tiltX,
  tiltY,
}: {
  summary: WrappedSummary;
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onDone: () => void;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
}) {
  const c = useColors();
  const { width: windowWidth } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const cardWidth = measuredWidth > 0 ? measuredWidth : Math.max(240, windowWidth - space.gutter * 2);
  const listRef = useRef<FlatList<(typeof WRAPPED_CARDS)[number]>>(null);
  const isFirst = activeIndex === 0;
  const isLast = activeIndex === WRAPPED_CARDS.length - 1;

  useEffect(() => {
    try {
      listRef.current?.scrollToOffset({ offset: activeIndex * cardWidth, animated: true });
    } catch {
      // Ignore scroll errors during unmount.
    }
  }, [activeIndex, cardWidth]);

  function goTo(next: number) {
    const clamped = Math.max(0, Math.min(WRAPPED_CARDS.length - 1, next));
    if (clamped === activeIndex) return;
    void Haptics.selectionAsync().catch(() => {});
    onSelectIndex(clamped);
  }

  function handleMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const offsetX = event.nativeEvent.contentOffset.x;
    const next = Math.max(0, Math.min(WRAPPED_CARDS.length - 1, Math.round(offsetX / cardWidth)));
    if (next !== activeIndex) {
      void Haptics.selectionAsync().catch(() => {});
      onSelectIndex(next);
    }
  }

  return (
    <View
      style={styles.deckWrap}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 0 && w !== measuredWidth) setMeasuredWidth(w);
      }}
    >
      <FlatList
        ref={listRef}
        data={WRAPPED_CARDS}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        snapToAlignment="center"
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumEnd}
        getItemLayout={(_, index) => ({
          length: cardWidth,
          offset: cardWidth * index,
          index,
        })}
        renderItem={({ item, index }) => (
          <WrappedCardView
            cardId={item.id}
            isActive={index === activeIndex}
            summary={summary}
            tiltX={tiltX}
            tiltY={tiltY}
            width={cardWidth}
          />
        )}
      />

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
    </View>
  );
}

/** Minimalist empty state with one primary keycap and one quiet link. */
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
      <WrappedDeckEmblem3D size={72} animate />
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
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
  },
  keycapFace: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: radius.control,
    borderWidth: 1,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  keycapGlint: {
    position: 'absolute',
    top: 0,
    left: 6,
    right: 6,
    height: 1,
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  toastDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 8,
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
    gap: 16,
  },
  card: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderBottomWidth: 3,
    paddingVertical: 28,
    paddingHorizontal: 24,
    minHeight: 380,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    overflow: 'hidden',
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    width: '56%',
    height: 2,
    opacity: 0.72,
    borderRadius: 1,
  },
  eyebrow: {
    letterSpacing: 1.4,
    textAlign: 'center',
  },
  stageContainer: {
    height: 136,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pedestalSvg: {
    position: 'absolute',
    bottom: 0,
  },
  stageModelBox: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  prismWrap: {
    width: 124,
    height: 120,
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
    top: 56,
  },
  sparkRight: {
    right: 28,
    top: 58,
  },
  sparkCenter: {
    top: 40,
  },
  pillarsStage: {
    width: 124,
    height: 108,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 14,
  },
  pillarsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 18,
  },
  pillarUnit: {
    alignItems: 'flex-start',
  },
  pillarTop: {
    width: 32,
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
    width: 24,
    borderWidth: 1,
  },
  pillarSide: {
    width: 8,
    borderWidth: 1,
    transform: [{ skewY: '-28deg' }, { translateY: -2 }],
  },
  directionBadge: {
    position: 'absolute',
    top: 4,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptStage: {
    width: 96,
    height: 106,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptDepth: {
    position: 'absolute',
    width: 86,
    height: 96,
    borderRadius: 8,
    transform: [{ translateX: 4 }, { translateY: 4 }, { rotate: '-3deg' }],
  },
  receiptPlaque: {
    width: 86,
    height: 96,
    borderRadius: 8,
    borderWidth: 1.5,
    overflow: 'hidden',
    transform: [{ rotate: '-3deg' }],
  },
  receiptSheen: {
    position: 'absolute',
    top: -12,
    bottom: -12,
    width: 22,
    backgroundColor: '#FFFFFF',
  },
  heroValue: {
    fontSize: 36,
    lineHeight: 44,
    fontWeight: '700',
    textAlign: 'center',
  },
  takeawayBlock: {
    gap: 4,
    alignItems: 'center',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
    paddingVertical: 32,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 14,
  },
  emptyCta: {
    minWidth: 180,
    marginTop: 6,
  },
  quietBtn: {
    minHeight: 48,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
