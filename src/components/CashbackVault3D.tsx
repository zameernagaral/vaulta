import { memo, type PropsWithChildren, useEffect, useId, useRef, useState } from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  Text,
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
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { money } from '../services/summary';
import { radius, space, type as typeTokens, useColors } from '../theme/tokens';
import { Amount, Label } from './ui';

function useSafeFocused(): boolean {
  try {
    return useIsFocused();
  } catch {
    return true;
  }
}

type EmblemProps = {
  size?: number;
  active?: boolean;
  animate?: boolean;
};

/** 3D extruded Brushed Gold / Titanium twin-ring cashback medallion (single UI-thread driver). */
export const CashbackLinkEmblem3D = memo(function CashbackLinkEmblem3D({
  size = 48,
  active = true,
  animate = true,
}: EmblemProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const focused = useSafeFocused();
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  const pop = useSharedValue(1);
  const prevActive = useRef(active);

  useEffect(() => {
    if (prevActive.current !== active) {
      prevActive.current = active;
      if (!reduced) {
        pop.value = 0.88;
        pop.value = withSpring(1, { damping: 16, stiffness: 360, mass: 0.45 });
      }
    }
  }, [active, pop, reduced]);

  useEffect(() => {
    if (reduced || !animate || !focused) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }),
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
      { perspective: 540 },
      { translateY: interpolate(phase.value, [0, 1], [-2.5, 2.5]) },
      { rotateY: interpolate(phase.value, [0, 1], [-12, 12]) + 'deg' },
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
        <Circle cx={40} cy={44} r={36} fill={`url(#${edgeId})`} />
        <Circle
          cx={40}
          cy={40}
          r={36}
          fill={`url(#${faceId})`}
          stroke={active ? '#926720' : '#8491A2'}
          strokeWidth={1.5}
        />
        <Circle
          cx={40}
          cy={40}
          r={30}
          fill="none"
          stroke={active ? '#FFF1BB' : '#BBC3CF'}
          strokeOpacity={active ? 0.72 : 0.35}
          strokeWidth={1.25}
        />
        <Path
          d="M54 16L24 62"
          stroke="#FFF2BE"
          strokeOpacity={active ? 0.45 : 0.16}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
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
});

/**
 * 3D Revolving Brushed Gold Cashback Vault Pedestal Model:
 * Single harmonic UI-thread phase driver (paused when off-screen) for silky 60/120fps motion.
 */
export const CashbackVaultStage3D = memo(function CashbackVaultStage3D({
  size = 96,
  active = true,
  savedPct = 0,
}: {
  size?: number;
  active?: boolean;
  savedPct?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const focused = useSafeFocused();
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);

  useEffect(() => {
    if (reduced || !active || !focused) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(phase);
  }, [active, focused, phase, reduced]);

  const coinStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 620 },
      { translateY: interpolate(phase.value, [0, 1], [-4.5, 3]) },
      { rotateY: interpolate(phase.value, [0, 1], [-15, 15]) + 'deg' },
      { rotateX: '10deg' },
    ],
  }));

  const outerRingStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 620 },
      { rotateX: '68deg' },
      { rotateZ: interpolate(phase.value, [0, 1], [10, -10]) + 'deg' },
    ],
  }));

  const sparkStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 0.55 : interpolate(phase.value, [0, 0.5, 1], [0.35, 1, 0.35]),
    transform: [{ scale: reduced ? 1 : interpolate(phase.value, [0, 0.5, 1], [0.85, 1.12, 0.85]) }],
  }));

  const glowId = `vGlow_${uid}`;
  const pedTopId = `vPedTop_${uid}`;
  const pedSideId = `vPedSide_${uid}`;
  const goldId = `vGold_${uid}`;
  const goldEdgeId = `vGoldEdge_${uid}`;

  return (
    <View style={[styles.stageBox, { width: size, height: size }]} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={glowId} cx="50%" cy="54%" r="48%">
            <Stop
              offset="0%"
              stopColor={active ? '#E8C574' : '#8491A2'}
              stopOpacity={active ? 0.42 : 0.18}
            />
            <Stop offset="100%" stopColor="#0B0E14" stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id={pedTopId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={active ? '#3B3424' : '#262E3B'} />
            <Stop offset="100%" stopColor="#12161E" />
          </LinearGradient>
          <LinearGradient id={pedSideId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#11151D" />
            <Stop offset="50%" stopColor={active ? '#A67C2E' : '#4E5869'} />
            <Stop offset="100%" stopColor="#11151D" />
          </LinearGradient>
        </Defs>
        <Circle cx={60} cy={62} r={54} fill={`url(#${glowId})`} />
        <Path
          d="M24 94 L24 102 A36 10 0 0 0 96 102 L96 94 Z"
          fill={`url(#${pedSideId})`}
        />
        <Ellipse
          cx={60}
          cy={94}
          rx={36}
          ry={10}
          fill={`url(#${pedTopId})`}
          stroke={active ? '#E8C574' : '#68707B'}
          strokeWidth={1.2}
          strokeOpacity={0.7}
        />
        <Ellipse
          cx={60}
          cy={94}
          rx={24}
          ry={6}
          fill="none"
          stroke={active ? '#FFF1BB' : '#9AA4B4'}
          strokeWidth={0.9}
          strokeOpacity={0.45}
        />
      </Svg>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbitalHalo,
          {
            width: size * 0.78,
            height: size * 0.78,
            borderRadius: size * 0.39,
            borderColor: active ? '#E8C574' : '#8491A2',
            top: size * 0.24,
          },
          outerRingStyle,
        ]}
      />

      {active && (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sparkNode,
              { top: size * 0.14, right: size * 0.14, backgroundColor: '#FFF2BE' },
              sparkStyle,
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sparkNodeSmall,
              { bottom: size * 0.3, left: size * 0.12, backgroundColor: '#E8C574' },
              sparkStyle,
            ]}
          />
        </>
      )}

      <Animated.View
        style={[
          {
            width: size * 0.62,
            height: size * 0.65,
            marginBottom: size * 0.16,
          },
          coinStyle,
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 80 84">
          <Defs>
            <LinearGradient id={goldEdgeId} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor={active ? '#6E460F' : '#2A313D'} />
              <Stop offset="38%" stopColor={active ? '#FCE29B' : '#8C97A8'} />
              <Stop offset="70%" stopColor={active ? '#8F601A' : '#3C4554'} />
              <Stop offset="100%" stopColor={active ? '#E8C574' : '#768193'} />
            </LinearGradient>
            <LinearGradient id={goldId} x1="12%" y1="0%" x2="88%" y2="100%">
              <Stop offset="0%" stopColor={active ? '#FFF5CC' : '#6A7587'} />
              <Stop offset="48%" stopColor={active ? '#E8C574' : '#454F60'} />
              <Stop offset="100%" stopColor={active ? '#AE7821' : '#272E3A'} />
            </LinearGradient>
          </Defs>
          <Circle cx={40} cy={45} r={34} fill={`url(#${goldEdgeId})`} />
          <Circle
            cx={40}
            cy={39}
            r={34}
            fill={`url(#${goldId})`}
            stroke={active ? '#926720' : '#8491A2'}
            strokeWidth={1.6}
          />
          <Circle
            cx={40}
            cy={39}
            r={27}
            fill="none"
            stroke={active ? '#FFF5CC' : '#C6CEDB'}
            strokeOpacity={0.7}
            strokeWidth={1.2}
          />
          <Path
            d="M29 27H50M29 34H50M34 27C44 27 44 41 34 41H30L44 53"
            stroke={active ? '#4A300A' : '#EDF1F7'}
            strokeWidth={3.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M55 15L23 61"
            stroke="#FFF5CC"
            strokeOpacity={active ? 0.42 : 0.16}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>

      {savedPct > 0 && (
        <View style={styles.stagePctBadge}>
          <Text style={styles.stagePctText}>{`${savedPct}%`}</Text>
        </View>
      )}
    </View>
  );
});

/**
 * Interactive 3D Magnetic Linking Bridge Model:
 * Visualizes Expense Slab (left) + Magnetic Gold Beam + Cashback Coin (right).
 */
export const CashbackMagneticBridge3D = memo(function CashbackMagneticBridge3D({
  expenseLabel,
  expensePaise,
  cashbackLabel,
  cashbackPaise,
  netPaise,
  isPreview = false,
}: {
  expenseLabel: string;
  expensePaise: number;
  cashbackLabel: string;
  cashbackPaise: number;
  netPaise: number;
  isPreview?: boolean;
}) {
  const c = useColors();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const focused = useSafeFocused();
  const reduced = useReducedMotion();
  const isLinked = cashbackPaise > 0;
  const magnet = useSharedValue(isLinked ? 1 : 0);
  const pulse = useSharedValue(0);

  useEffect(() => {
    magnet.value = reduced
      ? isLinked
        ? 1
        : 0
      : withSpring(isLinked ? 1 : 0, { damping: 18, stiffness: 300, mass: 0.55 });
  }, [isLinked, magnet, reduced]);

  useEffect(() => {
    if (reduced || !isLinked || !focused) {
      cancelAnimation(pulse);
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [focused, isLinked, pulse, reduced]);

  const leftNodeStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 560 },
      { translateX: magnet.value * 6 },
      { rotateY: 10 - magnet.value * 4 + 'deg' },
    ],
  }));

  const rightNodeStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 560 },
      { translateX: -magnet.value * 6 },
      { rotateY: -10 + magnet.value * 4 + 'deg' },
      { scale: 0.94 + magnet.value * 0.08 },
    ],
  }));

  const beamStyle = useAnimatedStyle(() => ({
    opacity: isLinked ? (reduced ? 0.9 : 0.55 + pulse.value * 0.45) : 0.25,
    transform: [{ scaleX: 0.85 + magnet.value * 0.15 }],
  }));

  const slabId = `slab_${uid}`;
  const coinId = `bCoin_${uid}`;

  return (
    <View
      style={[
        styles.bridgeCard,
        {
          backgroundColor: c.metal,
          borderColor: isLinked ? c.champagne : c.edge,
        },
      ]}
    >
      <View style={styles.bridgeRow}>
        <Animated.View style={[styles.bridgeNode, leftNodeStyle]}>
          <Svg width={44} height={44} viewBox="0 0 48 48">
            <Defs>
              <LinearGradient id={slabId} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#394354" />
                <Stop offset="100%" stopColor="#181D27" />
              </LinearGradient>
            </Defs>
            <Rect x={6} y={12} width={36} height={28} rx={7} fill="#0E1219" />
            <Rect
              x={6}
              y={8}
              width={36}
              height={28}
              rx={7}
              fill={`url(#${slabId})`}
              stroke="#8491A2"
              strokeWidth={1.3}
            />
            <Rect x={12} y={16} width={12} height={4} rx={2} fill="#E8C574" opacity={0.8} />
            <Rect x={12} y={24} width={22} height={3} rx={1.5} fill="#BBC3CF" opacity={0.55} />
          </Svg>
          <Text style={[typeTokens.hint, { color: c.secondary }]} numberOfLines={1}>
            {expenseLabel}
          </Text>
          <Text style={[typeTokens.hint, typeTokens.numeric, { color: c.ink, fontWeight: '700' }]}>
            {money(expensePaise)}
          </Text>
        </Animated.View>

        <View style={styles.bridgeCenter}>
          <Animated.View
            style={[
              styles.bridgeBeam,
              { backgroundColor: isLinked ? c.champagne : c.edge },
              beamStyle,
            ]}
          />
          <View
            style={[
              styles.bridgeLock,
              {
                backgroundColor: isLinked ? c.champagne : c.raised,
                borderColor: isLinked ? '#FFF2BE' : c.edge,
              },
            ]}
          >
            <Text
              style={[
                typeTokens.tab,
                { color: isLinked ? c.canvas : c.secondary, fontWeight: '700' },
              ]}
            >
              {isLinked ? '⇄' : '·'}
            </Text>
          </View>
          <Text
            style={[
              typeTokens.tab,
              {
                color: isLinked ? c.champagne : c.secondary,
                textAlign: 'center',
              },
            ]}
          >
            {isLinked ? (isPreview ? 'Preview' : 'Linked') : 'Ready'}
          </Text>
        </View>

        <Animated.View style={[styles.bridgeNode, rightNodeStyle]}>
          <Svg width={44} height={44} viewBox="0 0 48 48">
            <Defs>
              <LinearGradient id={coinId} x1="10%" y1="0%" x2="90%" y2="100%">
                <Stop offset="0%" stopColor={isLinked ? '#FFF3C4' : '#657082'} />
                <Stop offset="50%" stopColor={isLinked ? '#E8C574' : '#434C5C'} />
                <Stop offset="100%" stopColor={isLinked ? '#A7721E' : '#252B36'} />
              </LinearGradient>
            </Defs>
            <Circle cx={24} cy={26} r={17} fill={isLinked ? '#7A5013' : '#1E242E'} />
            <Circle
              cx={24}
              cy={22}
              r={17}
              fill={`url(#${coinId})`}
              stroke={isLinked ? '#FFF2BE' : '#8491A2'}
              strokeWidth={1.3}
            />
            <Path
              d="M18 16H30M18 20H30M21 16C27 16 27 24 21 24H19L27 31"
              stroke={isLinked ? '#4A300A' : '#E7ECF4'}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
          <Text style={[typeTokens.hint, { color: c.secondary }]} numberOfLines={1}>
            {cashbackLabel}
          </Text>
          <Text
            style={[
              typeTokens.hint,
              typeTokens.numeric,
              { color: isLinked ? c.champagne : c.secondary, fontWeight: '700' },
            ]}
          >
            {cashbackPaise > 0 ? `−${money(cashbackPaise)}` : money(0)}
          </Text>
        </Animated.View>
      </View>

      <CashbackSavingsMeter grossPaise={expensePaise} netPaise={netPaise} />

      <View style={styles.bridgeFooter}>
        <Text style={[typeTokens.hint, { color: c.secondary }]}>
          {isPreview ? 'Projected net spend' : 'Net spend'}
        </Text>
        <Text
          style={[
            typeTokens.body,
            typeTokens.numeric,
            { color: c.champagne, fontWeight: '700' },
          ]}
        >
          {money(netPaise)}
        </Text>
      </View>
    </View>
  );
});

/** 3D Coin-Snap Celebration Stage: expanding gold shockwave ring + crisp 3D coin flip. */
export const CashbackSnapCelebration3D = memo(function CashbackSnapCelebration3D({
  amountPaise,
  triggerKey,
}: {
  amountPaise: number;
  triggerKey: number;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const ringScale = useSharedValue(0.6);
  const ringOpacity = useSharedValue(0);
  const coinFlip = useSharedValue(0);

  useEffect(() => {
    if (triggerKey === 0 || amountPaise <= 0) return;
    if (reduced) {
      ringScale.value = 1;
      ringOpacity.value = 0.35;
      coinFlip.value = 0;
      return;
    }
    ringScale.value = 0.6;
    ringOpacity.value = 0.85;
    coinFlip.value = -160;
    ringScale.value = withTiming(1.5, { duration: 420, easing: Easing.out(Easing.cubic) });
    ringOpacity.value = withTiming(0, { duration: 420, easing: Easing.out(Easing.quad) });
    coinFlip.value = withSpring(0, { damping: 16, stiffness: 260, mass: 0.55 });
  }, [amountPaise, coinFlip, reduced, ringOpacity, ringScale, triggerKey]);

  const shockStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  const flipStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 500 }, { rotateY: coinFlip.value + 'deg' }],
  }));

  if (triggerKey === 0 || amountPaise <= 0) return null;

  return (
    <View style={styles.celebrationWrap} pointerEvents="none" accessible={false}>
      <Animated.View style={[styles.shockRing, { borderColor: c.champagne }, shockStyle]} />
      <Animated.View style={flipStyle}>
        <CashbackLinkEmblem3D size={34} active animate={false} />
      </Animated.View>
    </View>
  );
});

/** Tactile 3D metallic beveled keycap with ultra-crisp spring press compression (>=48dp). */
export const CashbackBevelKeycap = memo(function CashbackBevelKeycap({
  label,
  hintLabel,
  onPress,
  disabled = false,
  tone = 'neutral',
  active = false,
  silent = false,
  style,
}: {
  label: string;
  hintLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'neutral';
  active?: boolean;
  silent?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const press = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => {
    if (reduced) return {};
    return {
      transform: [{ translateY: press.value * 2 }, { scale: 1 - press.value * 0.02 }],
    };
  });

  const isGold = tone === 'primary' || active;
  const faceColor = isGold ? c.champagne : c.metal;
  const textColor = isGold ? c.canvas : c.ink;
  const edgeColor = isGold ? c.champagne : c.edge;
  const lipColor = isGold ? '#9A772B' : c.canvas;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hintLabel ?? label}
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPressIn={() => {
        if (!disabled && !reduced) {
          press.value = withSpring(1, { damping: 22, stiffness: 520, mass: 0.4 });
        }
      }}
      onPressOut={() => {
        if (!reduced) {
          press.value = withSpring(0, { damping: 20, stiffness: 440, mass: 0.4 });
        }
      }}
      onPress={() => {
        if (disabled) return;
        if (!silent) void Haptics.selectionAsync().catch(() => { });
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
            borderTopColor: isGold ? '#FCE5A3' : c.edge,
            borderBottomColor: lipColor,
          },
          animatedStyle,
        ]}
      >
        <Text
          style={[
            typeTokens.hint,
            { color: textColor, fontWeight: '700', textAlign: 'center' },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

/** Minimalist 3-choice segmented pill strip with GPU-gliding active thumb. */
export function CashbackSegmentedTabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: readonly (readonly [T, string])[];
  value: T;
  onChange: (next: T) => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const activeIndex = Math.max(
    0,
    items.findIndex(([id]) => id === value),
  );
  const slideX = useSharedValue(0);

  const count = Math.max(1, items.length);
  const innerWidth = Math.max(0, trackWidth - 8);
  const pillWidth = innerWidth / count;

  useEffect(() => {
    const target = activeIndex * pillWidth;
    if (pillWidth <= 0) return;
    slideX.value = reduced
      ? target
      : withSpring(target, { damping: 22, stiffness: 360, mass: 0.5 });
  }, [activeIndex, pillWidth, reduced, slideX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: slideX.value }],
  }));

  return (
    <View
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      style={[styles.segTrack, { backgroundColor: c.metal, borderColor: c.raised }]}
    >
      {pillWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segThumb,
            {
              width: pillWidth,
              backgroundColor: c.raised,
              borderColor: c.champagne,
            },
            indicatorStyle,
          ]}
        />
      )}
      {items.map(([id, label]) => {
        const active = id === value;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (active) return;
              void Haptics.selectionAsync().catch(() => { });
              onChange(id);
            }}
            style={styles.segPill}
          >
            <Text
              numberOfLines={1}
              style={[
                typeTokens.hint,
                {
                  color: active ? c.champagne : c.secondary,
                  fontWeight: active ? '700' : '500',
                },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type HeroProps = {
  netExpensePaise: number;
  grossExpensePaise: number;
  totalLinkedPaise: number;
  linkedCount: number;
  unlinkedCount: number;
};

/** Minimalist centered 3D gyroscope-tilting Brushed Gold Net-Spend Hero Stage (pure GPU transforms). */
export const CashbackNetHero3D = memo(function CashbackNetHero3D({
  netExpensePaise,
  grossExpensePaise,
  totalLinkedPaise,
  unlinkedCount,
}: HeroProps) {
  const c = useColors();
  const focused = useSafeFocused();
  const reduced = useReducedMotion();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  const netRatio =
    grossExpensePaise > 0 ? Math.max(0, Math.min(1, netExpensePaise / grossExpensePaise)) : 1;
  const savedPct =
    grossExpensePaise > 0 ? Math.round((totalLinkedPaise / grossExpensePaise) * 100) : 0;
  const barScale = useSharedValue(reduced ? netRatio : 0);

  useEffect(() => {
    barScale.value = reduced
      ? netRatio
      : withTiming(netRatio, { duration: 240, easing: Easing.out(Easing.cubic) });
    return () => cancelAnimation(barScale);
  }, [barScale, netRatio, reduced]);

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
        Gyroscope.setUpdateInterval(50);
        const clampTilt = (v: number) => Math.min(4.5, Math.max(-4.5, v * 3));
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
      { perspective: 820 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 24 }],
  }));

  const netFillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: barScale.value }],
  }));

  return (
    <View style={styles.cardWrap}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.metallicFrame,
          {
            backgroundColor: c.metal,
            borderColor: totalLinkedPaise > 0 ? c.champagne : c.raised,
          },
          frameStyle,
        ]}
      >
        <Animated.View style={[styles.topGlint, { backgroundColor: c.champagne }, glintStyle]} />
      </Animated.View>

      <Text style={[typeTokens.tab, styles.eyebrow, { color: c.secondary }]}>
        True net spend
      </Text>

      <CashbackVaultStage3D
        size={104}
        active={totalLinkedPaise > 0 || unlinkedCount > 0}
        savedPct={savedPct}
      />

      <Amount hero value={netExpensePaise} />

      {grossExpensePaise > 0 && (
        <View style={styles.heroMetaWrap}>
          <View style={[styles.thinTrack, { backgroundColor: c.champagne }]}>
            <Animated.View
              style={[
                styles.netFillGpu,
                { backgroundColor: c.ink, transformOrigin: 'left' },
                netFillStyle,
              ]}
            />
          </View>
          <View style={styles.heroCaptionRow}>
            <Text style={[typeTokens.hint, { color: c.secondary }]}>Gross</Text>
            <Amount value={grossExpensePaise} />
            {totalLinkedPaise > 0 && (
              <Text style={[typeTokens.hint, { color: c.champagne, fontWeight: '600' }]}>
                {`· −${money(totalLinkedPaise)} saved`}
              </Text>
            )}
          </View>
        </View>
      )}
    </View>
  );
});

/** Calm minimalist 3D empty-state orbit with pulsing concentric rings & vault pedestal. */
export const CashbackEmptyOrbit3D = memo(function CashbackEmptyOrbit3D({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  const c = useColors();
  const focused = useSafeFocused();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reduced || !focused) {
      cancelAnimation(pulse);
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }),
      -1,
      false,
    );
    return () => cancelAnimation(pulse);
  }, [focused, pulse, reduced]);

  const outerRingStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 0.2 : 0.4 * (1 - pulse.value),
    transform: [{ scale: reduced ? 1 : 0.88 + pulse.value * 0.42 }],
  }));

  const innerRingStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 0.35 : 0.55 - pulse.value * 0.3,
    transform: [{ scale: reduced ? 1 : 0.94 + pulse.value * 0.18 }],
  }));

  return (
    <View style={styles.emptyMinimal}>
      <View style={styles.orbitStage}>
        <Animated.View
          pointerEvents="none"
          style={[styles.pulseRing, styles.outerRing, { borderColor: c.champagne }, outerRingStyle]}
        />
        <Animated.View
          pointerEvents="none"
          style={[styles.pulseRing, styles.innerRing, { borderColor: c.champagne }, innerRingStyle]}
        />
        <CashbackVaultStage3D size={92} active />
      </View>

      <View style={styles.emptyCopy}>
        <Text style={[typeTokens.section, { color: c.ink, textAlign: 'center' }]}>{title}</Text>
        <Text style={[typeTokens.hint, { color: c.secondary, textAlign: 'center' }]}>
          {message}
        </Text>
      </View>
    </View>
  );
});

/** Fast 180ms GPU mode transition when switching between Hub / Expense / Cashback views. */
export function CashbackModeTransition({
  children,
  modeKey,
}: PropsWithChildren<{ modeKey: string }>) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
    return () => cancelAnimation(progress);
  }, [modeKey, progress, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 8 }],
  }));

  return <Animated.View style={[{ gap: 12 }, animStyle]}>{children}</Animated.View>;
}

/** Crisp staggered GPU entrance (capped at 3-item × 24ms delay for instant feel). */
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
    const delayMs = Math.min(index, 3) * 24;
    progress.value = withDelay(
      delayMs,
      withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) }),
    );
    return () => cancelAnimation(progress);
  }, [index, progress, reduced, triggerKey]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 8 }],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
}

/** Tactile confirmation banner with sweeping champagne sheen, 3D snap & optional Undo. */
export const CashbackSnapBanner = memo(function CashbackSnapBanner({
  message,
  triggerKey,
  onUndo,
  celebratedPaise = 0,
}: {
  message: string;
  triggerKey: number;
  onUndo?: () => void;
  celebratedPaise?: number;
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
    entrance.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
    sheen.value = -1;
    sheen.value = withTiming(1.5, { duration: 480, easing: Easing.out(Easing.cubic) });
  }, [entrance, message, reduced, sheen, triggerKey]);

  const bannerStyle = useAnimatedStyle(() => ({
    opacity: entrance.value,
    transform: [{ translateY: (1 - entrance.value) * -6 }],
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
      <View style={styles.bannerInner}>
        {celebratedPaise > 0 && (
          <CashbackSnapCelebration3D amountPaise={celebratedPaise} triggerKey={triggerKey} />
        )}
        <View style={{ flex: 1 }}>
          <Label tone="champagne">{message}</Label>
        </View>
        {onUndo && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Undo last cashback link"
            onPress={() => {
              void Haptics.selectionAsync().catch(() => { });
              onUndo();
            }}
            style={[
              styles.undoPill,
              { backgroundColor: c.raised, borderColor: c.champagne },
            ]}
          >
            <Text style={[typeTokens.tab, { color: c.champagne, fontWeight: '700' }]}>
              Undo
            </Text>
          </Pressable>
        )}
      </View>
    </Animated.View>
  );
});

/** GPU-composited horizontal savings meter (scaleX transform, zero layout thrash). */
export const CashbackSavingsMeter = memo(function CashbackSavingsMeter({
  grossPaise,
  netPaise,
}: {
  grossPaise: number;
  netPaise: number;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const ratio = grossPaise > 0 ? Math.max(0, Math.min(1, netPaise / grossPaise)) : 1;
  const scaleX = useSharedValue(reduced ? ratio : 1);

  useEffect(() => {
    scaleX.value = reduced
      ? ratio
      : withTiming(ratio, { duration: 220, easing: Easing.out(Easing.cubic) });
    return () => cancelAnimation(scaleX);
  }, [ratio, reduced, scaleX]);

  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: scaleX.value }],
  }));

  return (
    <View style={[styles.meterTrack, { backgroundColor: c.champagne }]}>
      <Animated.View
        style={[
          styles.netFillGpu,
          { backgroundColor: c.ink, transformOrigin: 'left' },
          fillStyle,
        ]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  cardWrap: {
    paddingVertical: 22,
    paddingHorizontal: space.gutter,
    alignItems: 'center',
    gap: 10,
  },
  eyebrow: {
    textTransform: 'uppercase',
    letterSpacing: 1.4,
  },
  heroMetaWrap: {
    width: '100%',
    gap: 8,
    marginTop: 4,
    alignItems: 'center',
  },
  thinTrack: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  heroCaptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  segTrack: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    position: 'relative',
  },
  segThumb: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  segPill: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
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
    width: '52%',
    alignSelf: 'center',
    opacity: 0.8,
  },
  stageBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitalHalo: {
    position: 'absolute',
    borderWidth: 1.5,
    opacity: 0.45,
  },
  sparkNode: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sparkNodeSmall: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  stagePctBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#E8C574',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  stagePctText: {
    color: '#0B0E14',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  bridgeCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    paddingVertical: 16,
    paddingHorizontal: 14,
    gap: 12,
  },
  bridgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bridgeNode: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  bridgeCenter: {
    width: 68,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  bridgeBeam: {
    position: 'absolute',
    top: 20,
    left: 2,
    right: 2,
    height: 2,
    borderRadius: 1,
  },
  bridgeLock: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bridgeFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  celebrationWrap: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shockRing: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
  },
  keycapOuter: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
  },
  keycapFace: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderTopWidth: 1.5,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meterTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  netFillGpu: {
    width: '100%',
    height: '100%',
  },
  emptyMinimal: {
    paddingVertical: 24,
    paddingHorizontal: space.gutter,
    gap: 12,
    alignItems: 'center',
  },
  orbitStage: {
    width: 118,
    height: 118,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  outerRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
  },
  innerRing: {
    width: 88,
    height: 88,
    borderRadius: 44,
  },
  emptyCopy: {
    alignItems: 'center',
    gap: 4,
  },
  banner: {
    borderRadius: radius.control,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    overflow: 'hidden',
  },
  bannerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  undoPill: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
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
