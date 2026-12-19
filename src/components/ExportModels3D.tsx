import { memo, useEffect, useId } from 'react';
import { Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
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
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { space, useColors } from '../theme/tokens';

/** Three stacked sheets that fan out in 3D with a gold file tag; the stack hops on `pulse`. */
export const ExportStack3D = memo(function ExportStack3D({
  label,
  pulse = 0,
  busy = false,
}: {
  label: string;
  pulse?: number;
  busy?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const float = useSharedValue(0);
  const sway = useSharedValue(0);
  const fan = useSharedValue(reduced ? 1 : 0);
  const hop = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    fan.value = withSpring(1, { damping: 16, stiffness: 220 });
    return () => cancelAnimation(fan);
  }, [fan, reduced]);
  useEffect(() => {
    if (reduced || !focused) return;
    float.value = withRepeat(
      withSequence(
        withTiming(-6, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    sway.value = withRepeat(
      withSequence(
        withTiming(16, { duration: 2600, easing: Easing.inOut(Easing.quad) }),
        withTiming(-16, { duration: 2600, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(float);
      cancelAnimation(sway);
    };
  }, [float, focused, reduced, sway]);
  useEffect(() => {
    if (reduced || !pulse) return;
    hop.value = withSequence(
      withTiming(-18, { duration: 140, easing: Easing.out(Easing.quad) }),
      withSpring(0, { damping: 8, stiffness: 200 }),
    );
  }, [hop, pulse, reduced]);

  const stage = useAnimatedStyle(() => ({
    transform: [
      { perspective: 700 },
      { translateY: float.value + hop.value },
      { rotateY: `${sway.value}deg` },
      { rotateX: '12deg' },
    ],
  }));
  const back = useAnimatedStyle(() => ({
    transform: [
      { translateX: -16 * fan.value },
      { translateY: 10 * fan.value },
      { rotateZ: `${-7 * fan.value}deg` },
    ],
  }));
  const mid = useAnimatedStyle(() => ({ transform: [{ rotateZ: '0deg' }] }));
  const front = useAnimatedStyle(() => ({
    transform: [
      { translateX: 16 * fan.value },
      { translateY: -10 * fan.value },
      { rotateZ: `${7 * fan.value}deg` },
    ],
  }));
  const gold = `exGold_${uid}`;
  const w = 78;
  const h = 100;
  const paper = (style: object, tone: string) => (
    <Animated.View
      style={[{ position: 'absolute', width: w, height: h, borderRadius: 10, backgroundColor: tone, borderWidth: 1, borderColor: c.edge }, style]}
    />
  );

  return (
    <View style={{ alignItems: 'center', paddingVertical: space.gap }}>
      <Animated.View
        style={[{ width: w + 40, height: h + 24, alignItems: 'center', justifyContent: 'center' }, stage]}
        accessibilityElementsHidden
        importantForAccessibility="no"
        renderToHardwareTextureAndroid
        shouldRasterizeIOS
      >
        <View
          style={{ position: 'absolute', bottom: -4, width: w, height: 10, borderRadius: 10, backgroundColor: '#000', opacity: 0.25 }}
        />
        {paper(back, c.metal)}
        {paper(mid, c.canvas)}
        <Animated.View style={[{ position: 'absolute', width: w, height: h }, front]}>
          <View style={{ flex: 1, borderRadius: 10, backgroundColor: c.raised, borderWidth: 1, borderColor: c.champagne, padding: 10, gap: 7 }}>
            {[0.9, 0.65, 0.8, 0.5].map((f, i) => (
              <View key={i} style={{ height: 5, width: `${f * 100}%`, borderRadius: 3, backgroundColor: c.edge }} />
            ))}
          </View>
          <Svg width={46} height={22} style={{ position: 'absolute', right: -10, bottom: 12 }}>
            <Defs>
              <LinearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#F6DD9C" />
                <Stop offset="55%" stopColor={c.champagne} />
                <Stop offset="100%" stopColor="#8A6417" />
              </LinearGradient>
            </Defs>
            <Rect width={46} height={22} rx={6} fill={`url(#${gold})`} />
          </Svg>
          <Text style={{ position: 'absolute', right: -3, bottom: 15, color: '#2A1E05', fontSize: 11, fontWeight: '800' }}>
            {busy ? '···' : label}
          </Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
});
