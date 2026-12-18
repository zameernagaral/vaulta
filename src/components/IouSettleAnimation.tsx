import { useEffect, useId, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { radius, space, type, useColors } from '../theme/tokens';

type Props = {
  amount: string;
  accountName: string;
  onComplete: () => void;
};

const SPARKS = 8;

function Spark({
  index,
  burst,
  color,
}: {
  index: number;
  burst: SharedValue<number>;
  color: string;
}) {
  const angle = (index / SPARKS) * Math.PI * 2 + 0.25;
  const style = useAnimatedStyle(() => {
    const b = burst.value;
    const reach = 38 + (index % 2) * 14;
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

export function IouSettleAnimation({ amount, accountName, onComplete }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const ring = useSharedValue(reduced ? 1 : 0);
  const burst = useSharedValue(reduced ? 1 : 0);
  const flip = useSharedValue(reduced ? 1 : 0);
  const badge = useSharedValue(reduced ? 1 : 0);
  const sheen = useSharedValue(reduced ? 1 : 0);
  const slide = useSharedValue(reduced ? 1 : 0);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value > 0 && ring.value < 1 ? 0.85 * (1 - ring.value) : 0,
    transform: [{ scale: 0.65 + ring.value * 1.15 }],
  }));

  const coinStyle = useAnimatedStyle(() => ({
    opacity: badge.value,
    transform: [
      { perspective: 520 },
      { scale: 0.7 + badge.value * 0.3 },
      { rotateY: (1 - flip.value) * 360 + 'deg' },
    ],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    opacity: sheen.value > 0 && sheen.value < 1 ? 0.8 : 0,
    transform: [{ translateX: -48 + sheen.value * 96 }, { rotateZ: '20deg' }],
  }));

  const textStyle = useAnimatedStyle(() => ({
    opacity: slide.value,
    transform: [{ translateY: (1 - slide.value) * 10 }],
  }));

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (!reduced) {
      flip.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) });
      ring.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
      burst.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) });
      sheen.value = withTiming(1, { duration: 500, easing: Easing.inOut(Easing.quad) });
      badge.value = withSpring(1, { damping: 13, stiffness: 280, mass: 0.6 });
      slide.value = withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) });
    }
    const timer = setTimeout(() => onCompleteRef.current(), reduced ? 250 : 650);
    return () => {
      clearTimeout(timer);
      [ring, burst, flip, badge, sheen, slide].forEach(cancelAnimation);
    };
  }, [badge, burst, flip, reduced, ring, sheen, slide]);

  const edgeId = `settleEdge_${uid}`;
  const faceId = `settleFace_${uid}`;

  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`Settled ${amount} to ${accountName}`}
      style={[
        styles.container,
        {
          backgroundColor: c.metal,
          borderColor: c.champagne,
        },
      ]}
    >
      <View style={styles.badgeWrap} accessible={false}>
        {!reduced && (
          <>
            <Animated.View style={[styles.ring, { borderColor: c.champagne }, ringStyle]} />
            {Array.from({ length: SPARKS }, (_, i) => (
              <Spark key={i} index={i} burst={burst} color={c.champagne} />
            ))}
          </>
        )}
        <Animated.View style={[styles.badge, coinStyle]}>
          <Svg width={52} height={54} viewBox="0 0 52 54">
            <Defs>
              <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#825516" />
                <Stop offset="50%" stopColor="#F7D986" />
                <Stop offset="100%" stopColor="#EAC46E" />
              </LinearGradient>
              <LinearGradient id={faceId} x1="10%" y1="0%" x2="90%" y2="100%">
                <Stop offset="0%" stopColor="#FFF2BE" />
                <Stop offset="50%" stopColor="#E8C574" />
                <Stop offset="100%" stopColor="#C48D32" />
              </LinearGradient>
            </Defs>
            <Circle cx={26} cy={28} r={24} fill={`url(#${edgeId})`} />
            <Circle cx={26} cy={25} r={24} stroke="#926720" fill={`url(#${faceId})`} />
            <Circle cx={26} cy={25} r={20} fill="none" stroke="#FFF1BB" strokeOpacity={0.75} />
            <Path
              d="M16 25.5L22.5 32L36 18.5"
              stroke="#342205"
              strokeWidth={4.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
          {!reduced && (
            <View style={styles.clip} pointerEvents="none">
              <Animated.View style={[styles.sheen, sheenStyle]} />
            </View>
          )}
        </Animated.View>
      </View>
      <Animated.View style={[styles.textWrap, textStyle]}>
        <Text style={[type.section, type.numeric, { color: c.champagne, textAlign: 'center' }]}>
          +{amount} → {accountName}
        </Text>
        <Text style={[type.hint, { color: c.secondary, textAlign: 'center' }]}>Settled</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 124,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space.gutter,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.gap,
  },
  badgeWrap: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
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
  badge: {
    width: 52,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clip: {
    position: 'absolute',
    top: 1,
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
  },
  sheen: {
    position: 'absolute',
    top: -12,
    width: 14,
    height: 72,
    backgroundColor: 'rgba(255,246,208,0.75)',
  },
  textWrap: {
    alignItems: 'center',
    gap: 2,
  },
});
