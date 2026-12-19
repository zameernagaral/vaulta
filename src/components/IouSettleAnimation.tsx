import { useEffect, useId, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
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

const SPARKS = 10;

function Spark({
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
    const reach = 42 + (index % 2) * 16;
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
  const ring2 = useSharedValue(reduced ? 1 : 0);
  const burst = useSharedValue(reduced ? 1 : 0);
  const flip = useSharedValue(reduced ? 1 : 0);
  const badge = useSharedValue(reduced ? 1 : 0);
  const sheen = useSharedValue(reduced ? 1 : 0);
  const slide = useSharedValue(reduced ? 1 : 0);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value > 0 && ring.value < 1 ? 0.85 * (1 - ring.value) : 0,
    transform: [{ scale: 0.65 + ring.value * 1.2 }],
  }));

  const ring2Style = useAnimatedStyle(() => ({
    opacity: ring2.value > 0 && ring2.value < 1 ? 0.55 * (1 - ring2.value) : 0,
    transform: [{ scale: 0.75 + ring2.value * 1.5 }],
  }));

  const coinStyle = useAnimatedStyle(() => ({
    opacity: badge.value,
    transform: [
      { perspective: 560 },
      { scale: 0.68 + badge.value * 0.32 },
      { rotateY: (1 - flip.value) * 360 + 'deg' },
      { rotateX: (1 - flip.value) * 18 + 'deg' },
    ],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    opacity: sheen.value > 0 && sheen.value < 1 ? 0.85 : 0,
    transform: [{ translateX: -52 + sheen.value * 104 }, { rotateZ: '20deg' }],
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
      ring2.value = withDelay(75, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
      burst.value = withTiming(1, { duration: 540, easing: Easing.out(Easing.cubic) });
      sheen.value = withTiming(1, { duration: 500, easing: Easing.inOut(Easing.quad) });
      badge.value = withSpring(1, { damping: 13, stiffness: 280, mass: 0.6 });
      slide.value = withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) });
    }
    const timer = setTimeout(() => onCompleteRef.current(), reduced ? 250 : 650);
    return () => {
      clearTimeout(timer);
      [ring, ring2, burst, flip, badge, sheen, slide].forEach(cancelAnimation);
    };
  }, [badge, burst, flip, reduced, ring, ring2, sheen, slide]);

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
      <View style={[styles.topGlint, { backgroundColor: c.champagne }]} pointerEvents="none" />
      <View style={styles.badgeWrap} accessible={false}>
        {!reduced && (
          <>
            <Animated.View style={[styles.ring, { borderColor: c.champagne }, ringStyle]} />
            <Animated.View style={[styles.ring, { borderColor: '#FFF4CC' }, ring2Style]} />
            {Array.from({ length: SPARKS }, (_, i) => (
              <Spark
                key={i}
                index={i}
                burst={burst}
                color={i % 2 === 0 ? c.champagne : '#FFF4CC'}
              />
            ))}
          </>
        )}
        <Animated.View renderToHardwareTextureAndroid style={[styles.badge, coinStyle]}>
          <Svg width={56} height={58} viewBox="0 0 56 58">
            <Defs>
              <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#825516" />
                <Stop offset="50%" stopColor="#F7D986" />
                <Stop offset="100%" stopColor="#EAC46E" />
              </LinearGradient>
              <LinearGradient id={faceId} x1="10%" y1="0%" x2="90%" y2="100%">
                <Stop offset="0%" stopColor="#FFF4CC" />
                <Stop offset="50%" stopColor="#E8C574" />
                <Stop offset="100%" stopColor="#C48D32" />
              </LinearGradient>
            </Defs>
            <Circle cx={28} cy={30} r={25} fill={`url(#${edgeId})`} />
            <Circle cx={28} cy={27} r={25} stroke="#926720" strokeWidth={1.2} fill={`url(#${faceId})`} />
            <Circle cx={28} cy={27} r={20.5} fill="none" stroke="#FFF4CC" strokeOpacity={0.8} />
            <Path
              d="M17.5 27.5 L24.5 34.5 L39 20"
              stroke="#342205"
              strokeWidth={4.4}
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
    minHeight: 132,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space.gutter,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.gap,
    overflow: 'hidden',
  },
  topGlint: {
    position: 'absolute',
    top: 0,
    width: '54%',
    height: 2,
    opacity: 0.85,
  },
  badgeWrap: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
  },
  spark: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  badge: {
    width: 56,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clip: {
    position: 'absolute',
    top: 2,
    width: 50,
    height: 50,
    borderRadius: 25,
    overflow: 'hidden',
  },
  sheen: {
    position: 'absolute',
    top: -12,
    width: 14,
    height: 76,
    backgroundColor: 'rgba(255,246,208,0.8)',
  },
  textWrap: {
    alignItems: 'center',
    gap: 2,
  },
});
