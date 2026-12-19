import { memo, useEffect, useId } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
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
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { radius, space, type as typography, useColors } from '../theme/tokens';
import { IouScaleVault3D } from './IouModels3D';
import { Amount } from './ui';

type CoinProps = {
  size?: number;
  animate?: boolean;
};

/** 3D extruded Brushed Gold split-token coin with gentle UI-thread sway (used in Records). */
export const SplitCoin3D = memo(function SplitCoin3D({
  size = 48,
  animate = true,
}: CoinProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const sway = useSharedValue(0);
  const float = useSharedValue(0);

  useEffect(() => {
    if (reduced || !animate) {
      sway.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(14, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
        withTiming(-14, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-3, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(sway);
      cancelAnimation(float);
    };
  }, [animate, float, reduced, sway]);

  const coinStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 520 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: '8deg' },
    ],
  }));

  const height = Math.round((size * 84) / 80);
  const edgeId = `coinEdge_${uid}`;
  const faceId = `coinFace_${uid}`;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[{ width: size, height }, coinStyle]}
      accessible={false}
    >
      <Svg width={size} height={height} viewBox="0 0 80 84">
        <Defs>
          <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#7C5114" />
            <Stop offset="32%" stopColor="#F7D986" />
            <Stop offset="70%" stopColor="#8E5F1A" />
            <Stop offset="100%" stopColor="#EAC46E" />
          </LinearGradient>
          <LinearGradient id={faceId} x1="10%" y1="0%" x2="90%" y2="100%">
            <Stop offset="0%" stopColor="#FFF2BE" />
            <Stop offset="42%" stopColor="#E8C574" />
            <Stop offset="58%" stopColor="#F9DC92" />
            <Stop offset="100%" stopColor="#BF882E" />
          </LinearGradient>
        </Defs>
        <Circle cx={40} cy={44} r={38} fill={`url(#${edgeId})`} />
        <Circle cx={40} cy={40} r={38} stroke="#926720" strokeWidth={1.5} fill={`url(#${faceId})`} />
        <Circle
          cx={40}
          cy={40}
          r={34}
          fill="none"
          stroke="#825516"
          strokeDasharray="2 4"
          strokeWidth={2.5}
        />
        <Circle cx={40} cy={40} r={29} fill="none" stroke="#FFF1BB" strokeOpacity={0.75} />
        <Path
          d="M28 24H52 M28 32H52 M35 24C50 24 50 41 35 41H29L45 57"
          stroke="#4A300A"
          strokeWidth={4.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Path
          d="M52 16L24 64"
          stroke="#FFF2BE"
          strokeOpacity={0.45}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
});

type HeroProps = {
  pendingTotalPaise: number;
  pendingCount: number;
  settledCount: number;
  peopleCount?: number;
};

/**
 * Minimalist Hick's Law 3D Hero Stage:
 * Centered 3D sculpture -> Hero total -> 1 quiet status line -> Hairline progress edge.
 */
export function IouVaultHero({
  pendingTotalPaise,
  pendingCount,
  settledCount,
  peopleCount = 0,
}: HeroProps) {
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  const totalCount = pendingCount + settledCount;
  const ratio = totalCount > 0 ? settledCount / totalCount : 0;
  const barProgress = useSharedValue(reduced ? ratio : 0);

  useEffect(() => {
    barProgress.value = reduced
      ? ratio
      : withTiming(ratio, { duration: 280, easing: Easing.out(Easing.cubic) });
  }, [barProgress, ratio, reduced]);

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
        const smoothTilt = (v: number) =>
          withTiming(Math.min(4, Math.max(-4, v * 5)), {
            duration: 75,
            easing: Easing.out(Easing.quad),
          });
        sub = Gyroscope.addListener((event) => {
          tiltX.value = smoothTilt(event.x);
          tiltY.value = smoothTilt(event.y);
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
      { perspective: 860 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 24 }],
  }));

  const progressStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.max(0.001, barProgress.value) }],
  }));

  const subtitle =
    totalCount === 0
      ? 'Ready to split'
      : pendingCount === 0
        ? `${settledCount} of ${totalCount} settled`
        : [
            peopleCount > 0
              ? `${peopleCount} ${peopleCount === 1 ? 'person' : 'people'}`
              : `${pendingCount} pending`,
            `${settledCount} of ${totalCount} settled`,
          ].join(' · ');

  return (
    <View style={styles.stageWrap}>
      <Animated.View
        pointerEvents="none"
        renderToHardwareTextureAndroid
        style={[
          styles.metallicFrame,
          {
            backgroundColor: c.metal,
            borderColor: pendingCount > 0 ? c.champagne : c.edge,
          },
          frameStyle,
        ]}
      >
        <Animated.View style={[styles.topGlint, { backgroundColor: c.champagne }, glintStyle]} />
        {totalCount > 0 && (
          <View style={[styles.hairlineTrack, { backgroundColor: c.canvas }]}>
            <Animated.View
              style={[styles.hairlineFill, { backgroundColor: c.champagne }, progressStyle]}
            />
          </View>
        )}
      </Animated.View>

      <IouScaleVault3D pendingCount={pendingCount} size={96} animate={focused} />

      <View style={styles.copyStack}>
        <Amount hero align="center" value={pendingTotalPaise} />
        <Text style={[typography.hint, { color: c.secondary, textAlign: 'center' }]}>
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stageWrap: {
    paddingVertical: 20,
    paddingHorizontal: space.gutter,
    alignItems: 'center',
    gap: 10,
  },
  metallicFrame: {
    position: 'absolute',
    inset: 0,
    overflow: 'hidden',
    borderRadius: radius.card,
    borderWidth: 1,
  },
  topGlint: {
    height: 1.5,
    width: '44%',
    alignSelf: 'center',
    opacity: 0.75,
  },
  hairlineTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
  },
  hairlineFill: {
    width: '100%',
    height: '100%',
    transformOrigin: 'left',
  },
  copyStack: {
    alignItems: 'center',
    gap: 4,
  },
});
