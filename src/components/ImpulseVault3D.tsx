import { memo, type PropsWithChildren, useEffect, useId, useRef, useState } from 'react';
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
import { cooldownProgress } from '../services/impulses';
import type { Impulse } from '../services/model';
import { money } from '../services/summary';
import { radius, space, type, useColors } from '../theme/tokens';
import { AppButton } from './kit';
import { Amount, Choices, Label } from './ui';

const SNAPPY_SPRING = { damping: 22, stiffness: 360, mass: 0.75 } as const;
const CARD_SPRING = { damping: 20, stiffness: 340, mass: 0.8 } as const;

type EmblemProps = {
  size?: number;
  active?: boolean;
  animate?: boolean;
};

/** 3D extruded Brushed Gold / Obsidian vault hourglass medallion with GPU-cached sway. */
export const ImpulseVaultEmblem3D = memo(function ImpulseVaultEmblem3D({
  size = 48,
  active = true,
  animate = true,
}: EmblemProps) {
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
        pop.value = 0.88;
        pop.value = withSpring(1, SNAPPY_SPRING);
      }
    }
  }, [active, pop, reduced]);

  useEffect(() => {
    if (reduced || !animate) {
      cancelAnimation(sway);
      cancelAnimation(float);
      sway.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(12, { duration: 2000, easing: Easing.inOut(Easing.quad) }),
        withTiming(-12, { duration: 2000, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-3, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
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
      { rotateY: `${sway.value}deg` },
      { rotateX: '10deg' },
      { scale: pop.value },
    ],
  }));

  const height = Math.round((size * 84) / 80);
  const rimId = `impRim_${uid}`;
  const faceId = `impFace_${uid}`;
  const sandId = `impSand_${uid}`;
  const glassId = `impGlass_${uid}`;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={[{ width: size, height }, emblemStyle]}
      accessible={false}
    >
      <Svg width={size} height={height} viewBox="0 0 80 84">
        <Defs>
          <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={active ? '#7C5114' : '#2F3744'} />
            <Stop offset="35%" stopColor={active ? '#F7D986' : '#8491A2'} />
            <Stop offset="70%" stopColor={active ? '#8E5F1A' : '#434D5D'} />
            <Stop offset="100%" stopColor={active ? '#EAC46E' : '#7A8597'} />
          </LinearGradient>
          <LinearGradient id={faceId} x1="10%" y1="0%" x2="90%" y2="100%">
            <Stop offset="0%" stopColor="#28303E" />
            <Stop offset="55%" stopColor="#171C25" />
            <Stop offset="100%" stopColor="#0B0E14" />
          </LinearGradient>
          <LinearGradient id={sandId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF2BE" />
            <Stop offset="50%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#BF882E" />
          </LinearGradient>
          <LinearGradient id={glassId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.32" />
            <Stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.04" />
            <Stop offset="100%" stopColor="#000000" stopOpacity="0.2" />
          </LinearGradient>
        </Defs>
        <Circle cx={40} cy={45} r={36} fill={`url(#${rimId})`} />
        <Circle
          cx={40}
          cy={40}
          r={36}
          fill={`url(#${faceId})`}
          stroke={active ? '#E8C574' : '#8491A2'}
          strokeWidth={1.8}
        />
        <Circle
          cx={40}
          cy={40}
          r={30}
          fill="none"
          stroke={active ? '#FFF1BB' : '#BBC3CF'}
          strokeOpacity={active ? 0.45 : 0.25}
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
          fill={`url(#${glassId})`}
          stroke={`url(#${sandId})`}
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
        <Path d="M34 28 L46 28 L41 37 L39 37 Z" fill={`url(#${sandId})`} fillOpacity={0.75} />
        <Path d="M40 38 L40 48" stroke="#FFF2BE" strokeWidth={1.4} strokeDasharray="2 2" />
        <Path d="M31 54 L49 54 L42 44 L38 44 Z" fill={`url(#${sandId})`} />
      </Svg>
    </Animated.View>
  );
});

type VaultDoorState = 'idle' | 'cooling' | 'ready' | 'locked';

/** Interactive 3D Brushed-Gold & Obsidian Bank Vault Door with GPU-cached transforms. */
export const VaultSafeDoor3D = memo(function VaultSafeDoor3D({
  size = 84,
  state = 'idle',
  interactive = false,
  animate = true,
}: {
  size?: number;
  state?: VaultDoorState;
  interactive?: boolean;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const wheelSpin = useSharedValue(0);
  const ambient = useSharedValue(0);
  const pressScale = useSharedValue(1);
  const halo = useSharedValue(0);

  useEffect(() => {
    if (reduced || !animate) {
      cancelAnimation(ambient);
      cancelAnimation(halo);
      ambient.value = 0;
      halo.value = state === 'ready' ? 0.55 : 0;
      return;
    }

    // Single shared ambient driver powers both subtle float & 3D sway on UI thread
    ambient.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
        withTiming(-1, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );

    if (state === 'ready') {
      halo.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.25, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        true,
      );
    } else if (state === 'locked') {
      wheelSpin.value = withSpring(wheelSpin.value + 180, { damping: 16, stiffness: 260, mass: 0.8 });
      halo.value = withTiming(0.7, { duration: 200 });
    } else {
      halo.value = withTiming(state === 'cooling' ? 0.22 : 0, { duration: 240 });
    }

    return () => {
      cancelAnimation(ambient);
      cancelAnimation(halo);
    };
  }, [ambient, animate, halo, reduced, state, wheelSpin]);

  function handleTap() {
    void Haptics.selectionAsync().catch(() => {});
    if (!reduced) {
      pressScale.value = withSequence(
        withTiming(0.93, { duration: 75 }),
        withSpring(1, SNAPPY_SPRING),
      );
      wheelSpin.value = withSpring(wheelSpin.value + 180, { damping: 16, stiffness: 260, mass: 0.8 });
    }
  }

  const doorStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 640 },
      { translateY: ambient.value * -2.5 },
      { rotateY: `${ambient.value * 8}deg` },
      { rotateX: '10deg' },
      { scale: pressScale.value },
    ],
  }));

  const wheelStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${wheelSpin.value}deg` }],
  }));

  const haloStyle = useAnimatedStyle(() => ({
    opacity: halo.value * 0.4,
    transform: [{ scale: 0.94 + halo.value * 0.14 }],
  }));

  const isGold = state === 'ready' || state === 'locked' || state === 'cooling';
  const rimId = `vdRim_${uid}`;
  const bodyId = `vdBody_${uid}`;
  const goldId = `vdGold_${uid}`;
  const glowId = `vdGlow_${uid}`;

  const content = (
    <Animated.View
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={[
        { width: size, height: size + 4, alignItems: 'center', justifyContent: 'center' },
        doorStyle,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.vaultHalo,
          {
            width: size + 10,
            height: size + 10,
            borderRadius: (size + 10) / 2,
            borderColor: '#E8C574',
            backgroundColor: '#E8C574',
          },
          haloStyle,
        ]}
      />

      <Svg width={size} height={size + 4} viewBox="0 0 96 100">
        <Defs>
          <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={isGold ? '#7C5114' : '#2C3441'} />
            <Stop offset="32%" stopColor={isGold ? '#FFF2BE' : '#96A2B5'} />
            <Stop offset="68%" stopColor={isGold ? '#9A691E' : '#454F60'} />
            <Stop offset="100%" stopColor={isGold ? '#E8C574' : '#7C8799'} />
          </LinearGradient>
          <LinearGradient id={bodyId} x1="12%" y1="4%" x2="88%" y2="96%">
            <Stop offset="0%" stopColor="#2A3342" />
            <Stop offset="48%" stopColor="#161B24" />
            <Stop offset="100%" stopColor="#090C11" />
          </LinearGradient>
          <LinearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF4C8" />
            <Stop offset="50%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#A67420" />
          </LinearGradient>
          <RadialGradient id={glowId} cx="35%" cy="28%" r="65%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
            <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Circle cx={48} cy={54} r={42} fill={`url(#${rimId})`} />
        <Circle
          cx={48}
          cy={48}
          r={42}
          fill={`url(#${bodyId})`}
          stroke={`url(#${rimId})`}
          strokeWidth={3.2}
        />
        <Circle
          cx={48}
          cy={48}
          r={33}
          fill="none"
          stroke={isGold ? '#E8C574' : '#8491A2'}
          strokeOpacity={0.35}
          strokeWidth={1.6}
          strokeDasharray="4 4"
        />
        <Rect x={44} y={8} width={8} height={10} rx={2.5} fill={`url(#${goldId})`} />
        <Rect x={44} y={78} width={8} height={10} rx={2.5} fill={`url(#${goldId})`} />
        <Rect x={8} y={44} width={10} height={8} rx={2.5} fill={`url(#${goldId})`} />
        <Rect x={78} y={44} width={10} height={8} rx={2.5} fill={`url(#${goldId})`} />
        <Circle cx={25} cy={25} r={2.2} fill="#E8C574" fillOpacity={0.7} />
        <Circle cx={71} cy={25} r={2.2} fill="#E8C574" fillOpacity={0.7} />
        <Circle cx={25} cy={71} r={2.2} fill="#E8C574" fillOpacity={0.7} />
        <Circle cx={71} cy={71} r={2.2} fill="#E8C574" fillOpacity={0.7} />
        <Circle cx={48} cy={48} r={40} fill={`url(#${glowId})`} />
      </Svg>

      <Animated.View
        pointerEvents="none"
        renderToHardwareTextureAndroid
        shouldRasterizeIOS
        style={[
          StyleSheet.absoluteFill,
          { alignItems: 'center', justifyContent: 'center', paddingBottom: 4 },
          wheelStyle,
        ]}
      >
        <Svg width={size * 0.64} height={size * 0.64} viewBox="0 0 64 64">
          <Defs>
            <LinearGradient id={`${goldId}_w`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FFF4C8" />
              <Stop offset="50%" stopColor="#E8C574" />
              <Stop offset="100%" stopColor="#9A691E" />
            </LinearGradient>
          </Defs>
          <Circle cx={32} cy={32} r={22} fill="none" stroke={`url(#${goldId}_w)`} strokeWidth={4.5} />
          <Path
            d="M32 10 V54 M10 32 H54"
            stroke={`url(#${goldId}_w)`}
            strokeWidth={4.2}
            strokeLinecap="round"
          />
          <Circle cx={32} cy={10} r={3.5} fill="#FFF2BE" />
          <Circle cx={32} cy={54} r={3.5} fill="#FFF2BE" />
          <Circle cx={10} cy={32} r={3.5} fill="#FFF2BE" />
          <Circle cx={54} cy={32} r={3.5} fill="#FFF2BE" />
          <Circle cx={32} cy={32} r={9} fill="#171C25" stroke={`url(#${goldId}_w)`} strokeWidth={3} />
          <Circle cx={32} cy={32} r={3.2} fill="#FFF2BE" />
        </Svg>
      </Animated.View>
    </Animated.View>
  );

  if (!interactive) {
    return <View accessible={false}>{content}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Spin 3D vault wheel"
      onPress={handleTap}
      hitSlop={8}
      style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
    >
      {content}
    </Pressable>
  );
});

/** 3D Isometric Stacked Gold Coins model with single-driver GPU-cached hover. */
export const FloatingCoinStack3D = memo(function FloatingCoinStack3D({
  count = 3,
  size = 52,
  animate = true,
}: {
  count?: number;
  size?: number;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);

  useEffect(() => {
    if (reduced || !animate) {
      cancelAnimation(phase);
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
    return () => cancelAnimation(phase);
  }, [animate, phase, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 520 },
      { translateY: phase.value * -3 },
      { rotateY: `${phase.value * 7}deg` },
    ],
  }));

  const stackCount = Math.max(1, Math.min(5, count));
  const edgeId = `coinEdge_${uid}`;
  const topId = `coinTop_${uid}`;
  const height = Math.round(size * 0.96);

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={[{ width: size, height }, animStyle]}
      accessible={false}
    >
      <Svg width={size} height={height} viewBox="0 0 68 64">
        <Defs>
          <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#7C5114" />
            <Stop offset="30%" stopColor="#F9DF96" />
            <Stop offset="65%" stopColor="#A57322" />
            <Stop offset="100%" stopColor="#E8C574" />
          </LinearGradient>
          <LinearGradient id={topId} x1="15%" y1="0%" x2="85%" y2="100%">
            <Stop offset="0%" stopColor="#FFF5CC" />
            <Stop offset="55%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#B88227" />
          </LinearGradient>
        </Defs>
        <Ellipse cx={34} cy={58} rx={22} ry={4.5} fill="#000000" fillOpacity={0.35} />
        {Array.from({ length: stackCount }, (_, idx) => {
          const y = 48 - idx * 7.5;
          const cx = 34 + (idx % 2 === 0 ? -1 : 1.5);
          return (
            <Path
              key={`coin_${idx}`}
              d={`M${cx - 21} ${y} v5 a21 7.5 0 0 0 42 0 v-5 z`}
              fill={`url(#${edgeId})`}
            />
          );
        })}
        {Array.from({ length: stackCount }, (_, idx) => {
          const y = 48 - idx * 7.5;
          const cx = 34 + (idx % 2 === 0 ? -1 : 1.5);
          return (
            <Ellipse
              key={`top_${idx}`}
              cx={cx}
              cy={y}
              rx={21}
              ry={7.5}
              fill={`url(#${topId})`}
              stroke="#FFF2BE"
              strokeWidth={0.9}
            />
          );
        })}
        <Ellipse
          cx={34 + ((stackCount - 1) % 2 === 0 ? -1 : 1.5)}
          cy={48 - (stackCount - 1) * 7.5}
          rx={14}
          ry={4.6}
          fill="none"
          stroke="#9A691E"
          strokeOpacity={0.65}
          strokeWidth={1}
        />
      </Svg>
    </Animated.View>
  );
});

/** 3D Sculpted Gold & Obsidian Trophy Shield for skipped wins. */
export const VaultTrophy3D = memo(function VaultTrophy3D({
  size = 40,
}: {
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const rimId = `trRim_${uid}`;
  const faceId = `trFace_${uid}`;
  const starId = `trStar_${uid}`;

  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Defs>
          <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF2BE" />
            <Stop offset="50%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#8E5F1A" />
          </LinearGradient>
          <LinearGradient id={faceId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#283140" />
            <Stop offset="100%" stopColor="#0E121A" />
          </LinearGradient>
          <LinearGradient id={starId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF7D6" />
            <Stop offset="100%" stopColor="#D9A84A" />
          </LinearGradient>
        </Defs>
        <Path
          d="M32 8 L54 16 V34 C54 47 44 55 32 60 C20 55 10 47 10 34 V16 Z"
          fill="#7C5114"
        />
        <Path
          d="M32 5 L53 13 V31 C53 44 43 52 32 57 C21 52 11 44 11 31 V13 Z"
          fill={`url(#${faceId})`}
          stroke={`url(#${rimId})`}
          strokeWidth={2.4}
        />
        <Path
          d="M23 31 L29.5 37.5 L42 23"
          fill="none"
          stroke={`url(#${starId})`}
          strokeWidth={3.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
});

type SavingsJarProps = {
  size?: number;
  fillRatio: number;
  targetRatio?: number;
  animate?: boolean;
};

/** 3D sculpted glass & brushed-gold Savings Goal jar with animated champagne liquid. */
export const SavingsJar3D = memo(function SavingsJar3D({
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
  const bubble = useSharedValue(0);

  useEffect(() => {
    if (reduced || !animate) {
      level.value = clampedEnd;
      bubble.value = 0;
      return;
    }
    level.value = withTiming(clampedEnd, { duration: 460, easing: Easing.out(Easing.cubic) });
    bubble.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.out(Easing.quad) }),
      -1,
      false,
    );
    return () => {
      cancelAnimation(level);
      cancelAnimation(bubble);
    };
  }, [animate, bubble, clampedEnd, level, reduced]);

  const liquidStyle = useAnimatedStyle(() => ({
    height: `${Math.round(level.value * 100)}%`,
  }));

  const bubble1Style = useAnimatedStyle(() => ({
    opacity: bubble.value < 0.85 ? 0.75 * (1 - bubble.value) : 0,
    transform: [{ translateY: -bubble.value * 18 }],
  }));

  const bubble2Style = useAnimatedStyle(() => ({
    opacity: bubble.value > 0.15 && bubble.value < 0.95 ? 0.6 * (1 - bubble.value) : 0,
    transform: [{ translateY: -Math.max(0, bubble.value - 0.15) * 16 }],
  }));

  const height = Math.round(size * 1.18);
  const lidId = `jarLid_${uid}`;
  const glassId = `jarGlass_${uid}`;
  const pct = Math.min(100, Math.floor(clampedEnd * 100));

  return (
    <View style={{ width: size, height, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View style={{ width: Math.round(size * 0.74), height: Math.round(height * 0.18), zIndex: 2 }}>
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
          <Path
            d="M8 3V9 M14 3V9 M20 3V9 M26 3V9 M32 3V9 M36 3V9"
            stroke="#7C5114"
            strokeWidth={1.1}
          />
        </Svg>
      </View>

      <View
        style={[
          styles.jar3dBody,
          {
            width: size,
            height: Math.round(height * 0.82),
            borderColor: c.champagne,
            backgroundColor: c.canvas,
          },
        ]}
      >
        <Animated.View style={[styles.jar3dLiquid, { backgroundColor: c.champagne }, liquidStyle]}>
          <View style={styles.jar3dMeniscus} />
          {!reduced && animate && (
            <>
              <Animated.View style={[styles.jarBubble, { left: '26%', bottom: 4 }, bubble1Style]} />
              <Animated.View style={[styles.jarBubble, { left: '66%', bottom: 2 }, bubble2Style]} />
            </>
          )}
        </Animated.View>

        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 56 54">
            <Defs>
              <LinearGradient id={glassId} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.26" />
                <Stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.04" />
                <Stop offset="100%" stopColor="#0B0E14" stopOpacity="0.24" />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={56} height={54} rx={12} fill={`url(#${glassId})`} />
            <Path
              d="M9 8V44"
              stroke="#FFF2BE"
              strokeOpacity={0.38}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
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
});

/** 3D beveled circular cool-down progress dial showing 48h timer or ready check. */
export const CooldownRing3D = memo(function CooldownRing3D({
  progress,
  isReady,
  size = 48,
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
      cancelAnimation(pulse);
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 1200, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.quad) }),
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
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, wrapStyle]}
      accessible={false}
    >
      <Svg width={size} height={size} viewBox="0 0 54 54">
        <Defs>
          <LinearGradient id={ringId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF2BE" />
            <Stop offset="55%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#BF882E" />
          </LinearGradient>
        </Defs>
        <Circle cx={27} cy={29} r={24} fill="#000000" fillOpacity={0.25} />
        <Circle
          cx={27}
          cy={27}
          r={24}
          fill={c.raised}
          stroke={isReady ? c.champagne : c.edge}
          strokeWidth={1}
        />
        <Circle cx={27} cy={27} r={r} fill="none" stroke={c.canvas} strokeWidth={4} />
        <Circle
          cx={27}
          cy={27}
          r={r}
          fill="none"
          stroke={`url(#${ringId})`}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 27 27)"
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
});

/** Snappy 2-option sliding segmented control (Hick's Law). */
export function VaultSegmentedTabs<T extends string>({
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
  const activeIdx = Math.max(
    0,
    items.findIndex(([id]) => id === value),
  );
  const segWidth = trackWidth > 0 ? (trackWidth - 8) / Math.max(1, items.length) : 0;
  const pillX = useSharedValue(0);

  useEffect(() => {
    const target = activeIdx * segWidth;
    if (reduced || segWidth === 0) {
      pillX.value = target;
      return;
    }
    pillX.value = withSpring(target, SNAPPY_SPRING);
    return () => cancelAnimation(pillX);
  }, [activeIdx, pillX, reduced, segWidth]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
  }));

  return (
    <View
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      style={[styles.segTrack, { backgroundColor: c.canvas, borderColor: c.edge }]}
    >
      {segWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segIndicator,
            {
              width: segWidth,
              backgroundColor: c.metal,
              borderColor: c.champagne,
            },
            indicatorStyle,
          ]}
        />
      )}
      {items.map(([id, label]) => {
        const selected = id === value;
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) {
                void Haptics.selectionAsync().catch(() => {});
                onChange(id);
              }
            }}
            style={styles.segButton}
          >
            <Text
              numberOfLines={1}
              style={[
                type.hint,
                {
                  color: selected ? c.champagne : c.secondary,
                  fontWeight: selected ? '700' : '500',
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

/** Snappy 3D perspective spring-fade entrance wrapper for views and composer. */
export function ImpulseSectionTransition({
  children,
  direction = 'up',
}: PropsWithChildren<{ direction?: 'up' | 'left' | 'right' }>) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const offset = useSharedValue(
    reduced ? 0 : direction === 'left' ? -12 : direction === 'right' ? 12 : 8,
  );
  const tilt = useSharedValue(reduced ? 0 : 3);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      offset.value = 0;
      tilt.value = 0;
      return;
    }
    opacity.value = withTiming(1, { duration: 150, easing: Easing.out(Easing.cubic) });
    offset.value = withSpring(0, SNAPPY_SPRING);
    tilt.value = withSpring(0, SNAPPY_SPRING);
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(offset);
      cancelAnimation(tilt);
    };
  }, [offset, opacity, reduced, tilt]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform:
      direction === 'up'
        ? [{ perspective: 800 }, { translateY: offset.value }, { rotateX: `${tilt.value}deg` }]
        : [{ perspective: 800 }, { translateX: offset.value }, { rotateY: `${tilt.value}deg` }],
  }));

  return <Animated.View style={[{ gap: 14 }, style]}>{children}</Animated.View>;
}

type HeroProps = {
  totalSavedPaise: number;
  coolingTotalPaise?: number;
  readyCount: number;
  coolingCount: number;
  skippedCount: number;
};

/** Minimalist 3D gyroscope-tilting vault centerpiece (memoized & 20Hz interpolated). */
export const ImpulseVaultHero = memo(function ImpulseVaultHero({
  totalSavedPaise,
  coolingTotalPaise = 0,
  readyCount,
  coolingCount,
  skippedCount,
}: HeroProps) {
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  useEffect(() => {
    if (!focused || reduced) {
      cancelAnimation(tiltX);
      cancelAnimation(tiltY);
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
        const timingCfg = { duration: 120, easing: Easing.out(Easing.quad) };
        sub = Gyroscope.addListener((event) => {
          tiltX.value = withTiming(Math.min(4.5, Math.max(-4.5, event.x * 5.5)), timingCfg);
          tiltY.value = withTiming(Math.min(4.5, Math.max(-4.5, event.y * 5.5)), timingCfg);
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
    transform: [{ translateX: tiltY.value * 24 }],
  }));

  const doorState: VaultDoorState =
    readyCount > 0 ? 'ready' : coolingCount > 0 ? 'cooling' : 'idle';

  const statusParts: string[] = [];
  if (readyCount > 0) statusParts.push(`${readyCount} ready`);
  if (coolingCount > 0) statusParts.push(`${coolingCount} cooling`);
  if (coolingTotalPaise > 0) statusParts.push(`${money(coolingTotalPaise)} locked`);
  const quietStatus =
    statusParts.length > 0 ? statusParts.join(' · ') : 'Lock 48h · Cool down · Skip to jar';

  return (
    <View style={styles.heroWrap}>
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
      </Animated.View>

      <View style={styles.heroCenter}>
        <VaultSafeDoor3D size={84} state={doorState} interactive animate={focused} />
        <View style={styles.heroTextCenter}>
          <Label small>Saved by waiting</Label>
          <Amount hero align="center" value={totalSavedPaise} />
          <Label small tone={readyCount > 0 ? 'champagne' : undefined}>
            {quietStatus}
          </Label>
        </View>
        {skippedCount > 0 && (
          <View style={styles.heroCoinCorner} pointerEvents="none">
            <FloatingCoinStack3D count={skippedCount} size={42} animate={focused} />
          </View>
        )}
      </View>
    </View>
  );
});

const SPARKS = 10;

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
    const reach = 34 + (index % 3) * 10;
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
  const burst = useSharedValue(reduced ? 1 : 0);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value > 0 && ring.value < 1 ? 0.85 * (1 - ring.value) : 0,
    transform: [{ scale: 0.75 + ring.value * 0.95 }],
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
      ring.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) });
      burst.value = withTiming(1, { duration: 460, easing: Easing.out(Easing.cubic) });
      seal.value = withSpring(1, SNAPPY_SPRING);
      slide.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) });
    }
    const timer = setTimeout(() => onCompleteRef.current(), reduced ? 250 : 750);
    return () => {
      clearTimeout(timer);
      cancelAnimation(ring);
      cancelAnimation(burst);
      cancelAnimation(seal);
      cancelAnimation(slide);
    };
  }, [burst, reduced, ring, seal, slide]);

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
        {!reduced &&
          Array.from({ length: SPARKS }, (_, idx) => (
            <JarSpark key={idx} index={idx} burst={burst} color={c.champagne} />
          ))}
        <Animated.View style={sealStyle}>
          <VaultSafeDoor3D size={52} state="locked" animate={!reduced} />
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
      { translateY: -24 + coinDrop.value * 38 },
      { scale: 1 - coinDrop.value * 0.25 },
      { rotateY: `${coinDrop.value * 540}deg` },
    ],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value > 0 && ring.value < 1 ? 0.85 * (1 - ring.value) : 0,
    transform: [{ scale: 0.7 + ring.value * 1.15 }],
  }));

  const textStyle = useAnimatedStyle(() => ({
    opacity: slide.value,
    transform: [{ translateY: (1 - slide.value) * 8 }],
  }));

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (!reduced) {
      coinDrop.value = withTiming(1, { duration: 340, easing: Easing.in(Easing.quad) });
      ring.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) });
      burst.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
      slide.value = withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) });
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

/** One-shot smooth progress hairline (zero idle GPU loops on list rows). */
const AnimatedCooldownBar = memo(function AnimatedCooldownBar({ progress }: { progress: number }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const clamped = Math.max(0.04, Math.min(1, progress));
  const fill = useSharedValue(reduced ? clamped : 0.04);

  useEffect(() => {
    if (reduced) {
      fill.value = clamped;
      return;
    }
    fill.value = withTiming(clamped, { duration: 320, easing: Easing.out(Easing.cubic) });
    return () => cancelAnimation(fill);
  }, [clamped, fill, reduced]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.round(fill.value * 100)}%`,
  }));

  return (
    <View style={[styles.track, { backgroundColor: c.canvas }]}>
      <Animated.View style={[styles.trackFill, { backgroundColor: c.champagne }, fillStyle]} />
    </View>
  );
});

function QuietAction({
  label,
  onPress,
  disabled,
  tone = 'secondary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'secondary' | 'champagne' | 'coral';
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        minHeight: 48,
        paddingHorizontal: 10,
        justifyContent: 'center',
        opacity: disabled ? 0.45 : pressed ? 0.65 : 1,
      })}
    >
      <Text style={[type.hint, { color: c[tone], fontWeight: '600' }]}>{label}</Text>
    </Pressable>
  );
}

type GoalPreview = {
  id: string;
  title: string;
  savedPaise: number;
  targetPaise: number;
};

type CardProps = {
  id: string;
  index?: number;
  item: Impulse;
  nowMs: number;
  categoryName?: string;
  goals: readonly (readonly [string, string])[];
  selectedGoalId: string;
  selectedGoal?: GoalPreview;
  goalTitle?: string;
  disabled?: boolean;
  onSelectGoal: (id: string, goalId: string) => void;
  onSkip: (id: string) => void;
  onBought: (id: string) => void;
  onDelete: (id: string, title: string, amountPaise: number) => void;
  onCreateGoal: () => void;
  onLogExpense: (item: Impulse) => void;
};

/** Memoized Hick's-Law card with stable callback props and snappy 3D entrance. */
export const ImpulseCard = memo(function ImpulseCard({
  id,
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
  const [menuOpen, setMenuOpen] = useState(false);
  const enter = useSharedValue(reduced ? 1 : 0);
  const slide = useSharedValue(reduced ? 0 : 10);
  const tilt = useSharedValue(reduced ? 0 : 4);

  useEffect(() => {
    if (reduced) {
      enter.value = 1;
      slide.value = 0;
      tilt.value = 0;
      return;
    }
    const delay = Math.min(index, 4) * 28;
    enter.value = withDelay(delay, withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) }));
    slide.value = withDelay(delay, withSpring(0, CARD_SPRING));
    tilt.value = withDelay(delay, withSpring(0, CARD_SPRING));
    return () => {
      cancelAnimation(enter);
      cancelAnimation(slide);
      cancelAnimation(tilt);
    };
  }, [enter, index, reduced, slide, tilt]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [
      { perspective: 900 },
      { translateY: slide.value },
      { rotateX: `${tilt.value}deg` },
      { scale: 0.985 + enter.value * 0.015 },
    ],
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
      <View style={styles.cardHeader}>
        {isCooling && <CooldownRing3D progress={timer.progress} isReady={timer.isReady} />}
        {item.status === 'skipped' && <VaultTrophy3D size={40} />}
        <View style={{ flex: 1, gap: 2 }}>
          <Label heading>{item.title}</Label>
          {isCooling && !timer.isReady ? (
            <Label small tone="amber">
              {timer.label}
            </Label>
          ) : isCooling && timer.isReady ? (
            <Label small tone="champagne">
              48h complete · Ready to decide
            </Label>
          ) : item.status === 'skipped' ? (
            <Label small tone="champagne">
              Saved to {goalTitle ?? 'Savings jar'}
              {resolvedLabel ? ` · ${resolvedLabel}` : ''}
            </Label>
          ) : (
            <Label small>Bought{resolvedLabel ? ` · ${resolvedLabel}` : ''}</Label>
          )}
          {(categoryName || item.note) && (
            <Label small>{[categoryName, item.note].filter(Boolean).join(' · ')}</Label>
          )}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Amount value={item.amountPaise} />
          {!isCooling || !timer.isReady ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Options for ${item.title}`}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                setMenuOpen((prev) => !prev);
              }}
              hitSlop={8}
              style={styles.moreButton}
            >
              <Text style={[type.hint, { color: c.secondary, letterSpacing: 2 }]}>
                {menuOpen ? '×' : '···'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {isCooling && !timer.isReady && <AnimatedCooldownBar progress={timer.progress} />}

      {isCooling && !timer.isReady && menuOpen && (
        <View style={[styles.quietRow, { borderColor: c.edge }]}>
          <QuietAction label="Bought it" disabled={disabled} onPress={() => onBought(id)} />
          <QuietAction
            label="Remove"
            tone="coral"
            disabled={disabled}
            onPress={() => onDelete(id, item.title, item.amountPaise)}
          />
        </View>
      )}

      {isCooling && timer.isReady && (
        <>
          {goals.length > 0 ? (
            <>
              {goals.length > 1 && (
                <Choices
                  items={goals}
                  value={selectedGoalId}
                  onChange={(gId) => onSelectGoal(id, gId)}
                />
              )}
              {selectedGoal && (
                <View style={[styles.previewStrip, { backgroundColor: c.raised }]}>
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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Skipped It, move ${money(item.amountPaise)} to savings jar`}
                disabled={disabled || !selectedGoalId}
                onPress={() => onSkip(id)}
                style={({ pressed }) => [
                  styles.primaryActionFull,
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
              <View style={styles.quietRowCentered}>
                <QuietAction label="Bought it" disabled={disabled} onPress={() => onBought(id)} />
                <QuietAction
                  label="Remove"
                  tone="coral"
                  disabled={disabled}
                  onPress={() => onDelete(id, item.title, item.amountPaise)}
                />
              </View>
            </>
          ) : (
            <>
              <AppButton label="Create savings jar" onPress={onCreateGoal} />
              <View style={styles.quietRowCentered}>
                <QuietAction label="Bought it" disabled={disabled} onPress={() => onBought(id)} />
                <QuietAction
                  label="Remove"
                  tone="coral"
                  disabled={disabled}
                  onPress={() => onDelete(id, item.title, item.amountPaise)}
                />
              </View>
            </>
          )}
        </>
      )}

      {item.status === 'skipped' && menuOpen && (
        <View style={[styles.quietRow, { borderColor: c.edge }]}>
          <QuietAction
            label="Remove"
            tone="coral"
            disabled={disabled}
            onPress={() => onDelete(id, item.title, item.amountPaise)}
          />
        </View>
      )}

      {item.status === 'bought' && menuOpen && (
        <View style={[styles.quietRow, { borderColor: c.edge }]}>
          <QuietAction
            label="Log expense"
            tone="champagne"
            disabled={disabled}
            onPress={() => onLogExpense(item)}
          />
          <QuietAction
            label="Remove"
            tone="coral"
            disabled={disabled}
            onPress={() => onDelete(id, item.title, item.amountPaise)}
          />
        </View>
      )}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  heroWrap: {
    borderRadius: radius.card,
    paddingVertical: 22,
    paddingHorizontal: space.gutter,
    overflow: 'hidden',
  },
  heroCenter: {
    alignItems: 'center',
    gap: 12,
  },
  heroTextCenter: {
    alignItems: 'center',
    gap: 2,
  },
  heroCoinCorner: {
    position: 'absolute',
    right: 4,
    top: 2,
  },
  metallicFrame: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  glint: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1.5,
    opacity: 0.7,
  },
  vaultHalo: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  segTrack: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    position: 'relative',
  },
  segIndicator: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  segButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  itemCard: {
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 14,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  moreButton: {
    minWidth: 48,
    minHeight: 36,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  quietRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
  },
  quietRowCentered: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
  },
  previewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    padding: 12,
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 2,
    overflow: 'hidden',
  },
  primaryActionFull: {
    minHeight: 48,
    width: '100%',
    paddingHorizontal: 16,
    paddingVertical: 12,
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
    width: 58,
    height: 58,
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
    overflow: 'hidden',
  },
  jar3dMeniscus: {
    height: 3,
    width: '100%',
    backgroundColor: '#FFF2BE',
  },
  jarBubble: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFF7D6',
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
