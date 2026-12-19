import { useEffect, useId, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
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
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { money } from '../services/summary';
import { radius, useColors } from '../theme/tokens';
import { VaultAllocationRing3D } from './AccountModels3D';
import { Amount, Label, Row } from './ui';

type ShieldProps = {
  size?: number;
  active?: boolean;
  animate?: boolean;
};

/** 3D extruded Brushed Gold / Titanium vault shield emblem with UI-thread sway. */
export function VaultShield3D({ size = 48, active = true, animate = true }: ShieldProps) {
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

  const shieldStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 540 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: '8deg' },
      { scale: pop.value },
    ],
  }));

  const height = Math.round((size * 88) / 80);
  const edgeId = `shieldEdge_${uid}`;
  const faceId = `shieldFace_${uid}`;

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
    <Animated.View style={[{ width: size, height }, shieldStyle]} accessible={false}>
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
          d="M40 10L68 20V44C68 62 56 75 40 82C24 75 12 62 12 44V20L40 10Z"
          fill={`url(#${edgeId})`}
        />
        {/* Sculpted metallic shield face */}
        <Path
          d="M40 6L68 16V40C68 58 56 71 40 78C24 71 12 58 12 40V16L40 6Z"
          fill={`url(#${faceId})`}
          stroke={active ? '#926720' : '#8491A2'}
          strokeWidth={1.5}
        />
        {/* Inner engraved crest */}
        <Path
          d="M40 12L62 20V40C62 54 52 65 40 71C28 65 18 54 18 40V20L40 12Z"
          fill="none"
          stroke={active ? '#FFF1BB' : '#BBC3CF'}
          strokeOpacity={active ? 0.72 : 0.35}
          strokeWidth={1.25}
        />
        {/* Specular highlight line */}
        <Path
          d="M54 18L26 60"
          stroke="#FFF2BE"
          strokeOpacity={active ? 0.42 : 0.16}
          strokeWidth={2}
          strokeLinecap="round"
        />
        {active ? (
          <>
            <Path
              d="M33 38V33C33 29 36 26 40 26C44 26 47 29 47 33V38"
              fill="none"
              stroke="#4A300A"
              strokeWidth={3.6}
              strokeLinecap="round"
            />
            <Path
              d="M30 38H50C51.5 38 52.5 39 52.5 40.5V51C52.5 52.5 51.5 53.5 50 53.5H30C28.5 53.5 27.5 52.5 27.5 51V40.5C27.5 39 28.5 38 30 38Z"
              fill="#4A300A"
            />
            <Circle cx={40} cy={45.5} r={2.3} fill="#F9DC92" />
          </>
        ) : (
          <Circle
            cx={40}
            cy={42}
            r={9}
            fill="none"
            stroke="#BBC3CF"
            strokeWidth={2.5}
            strokeDasharray="4 4"
          />
        )}
      </Svg>
    </Animated.View>
  );
}

type SpendableVaultHeroProps = {
  spendableBalancePaise: number;
  protectedBalancePaise: number;
  netWorthPaise: number;
  spendableCount: number;
  protectedCount: number;
  expense: number;
  income: number;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
};

/** Minimalist Spendable Cash & Protected Vault summary strip with 3D allocation ring. */
export function SpendableVaultHero({
  spendableBalancePaise,
  protectedBalancePaise,
  netWorthPaise,
  spendableCount,
  protectedCount,
  tiltX,
  tiltY,
}: SpendableVaultHeroProps) {
  const c = useColors();
  const reduced = useReducedMotion();

  const ratio =
    netWorthPaise > 0 ? Math.max(0, Math.min(1, spendableBalancePaise / netWorthPaise)) : 1;
  const spendableProgress = useSharedValue(reduced ? ratio : 0);

  useEffect(() => {
    spendableProgress.value = reduced ? ratio : withTiming(ratio, { duration: 420 });
    return () => cancelAnimation(spendableProgress);
  }, [ratio, reduced, spendableProgress]);

  const frameStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: tiltX.value * 0.6 + 'deg' },
      { rotateY: tiltY.value * 0.6 + 'deg' },
    ],
  }));

  const spendableBarStyle = useAnimatedStyle(() => ({
    width: (spendableProgress.value * 100 + '%') as `${number}%`,
  }));

  return (
    <Animated.View
      style={[
        styles.strip,
        {
          backgroundColor: c.metal,
          borderColor: c.edge,
        },
        frameStyle,
      ]}
    >
      <Row>
        <View style={styles.leftCol}>
          <Label small>Spendable cash</Label>
          <Amount hero align="left" value={spendableBalancePaise} />
        </View>
        <VaultAllocationRing3D spendableRatio={ratio} size={56} />
      </Row>

      <View style={[styles.track, { backgroundColor: c.raised }]}>
        <Animated.View
          style={[
            styles.fill,
            { backgroundColor: c.champagne },
            spendableBarStyle,
          ]}
        />
      </View>

      <View style={styles.footer}>
        <Row>
          <Label small>Protected vault</Label>
          <Amount value={protectedBalancePaise} />
        </Row>
        <Row>
          <Label small>{`Net worth ${money(netWorthPaise)}`}</Label>
          <Label small>{`${protectedCount} protected · ${spendableCount} spendable`}</Label>
        </Row>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  strip: {
    borderRadius: radius.card + 4,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 16,
    gap: 12,
  },
  leftCol: {
    flex: 1,
    gap: 2,
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 2,
  },
  footer: {
    gap: 4,
  },
});
