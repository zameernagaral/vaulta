import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { router, useNavigation } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue,
  withSequence, withSpring, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { radius, type, useColors } from '../theme/tokens';

type Props = { overBudget: boolean; offline: boolean; amount: string };

const FALL_MS = 520; // gravity drop until contact
const HOLD_MS = 900; // readable hold after contact
const ROLL_MS = 600; // amount counts up after contact
const DROP_HEIGHT = 190;
const SPINS = 4; // full turns while falling
const SPARKS = 12;

function group(n: number) {
  const s = String(n);
  if (s.length <= 3) return s;
  return s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3);
}

// Intermediate frame of the amount counting up, e.g. "₹1,240.50" at 40%.
function rolled(amount: string, p: number) {
  const digits = amount.replace(/[^0-9.]/g, '');
  const target = Number(digits);
  if (!Number.isFinite(target) || p >= 1) return amount;
  const dec = digits.includes('.') ? digits.split('.')[1].length : 0;
  const eased = 1 - (1 - p) ** 3;
  const v = target * eased;
  const [whole, frac] = v.toFixed(dec).split('.');
  const prefix = amount.match(/^[^0-9]*/)?.[0] ?? '';
  return prefix + group(Number(whole)) + (frac ? '.' + frac : '');
}

function MintedCoin() {
  return (
    <Svg width={80} height={84} viewBox="0 0 80 84">
      <Defs>
        <LinearGradient id="edge" x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor="#825516" />
          <Stop offset="32%" stopColor="#F7D986" />
          <Stop offset="70%" stopColor="#91631B" />
          <Stop offset="100%" stopColor="#EAC46E" />
        </LinearGradient>
        <LinearGradient id="face" x1="10%" y1="0%" x2="90%" y2="100%">
          <Stop offset="0%" stopColor="#FFF2BE" />
          <Stop offset="43%" stopColor="#E8C574" />
          <Stop offset="55%" stopColor="#F9DC92" />
          <Stop offset="100%" stopColor="#C48D32" />
        </LinearGradient>
      </Defs>
      <Circle cx={40} cy={44} r={39} fill="url(#edge)" />
      <Circle cx={40} cy={40} r={39} stroke="#926720" fill="url(#face)" />
      <Circle cx={40} cy={40} r={36} fill="none" stroke="#825516" strokeDasharray="1 4" strokeWidth={3} />
      <Circle cx={40} cy={40} r={31} fill="none" stroke="#A87929" />
      <Circle cx={40} cy={41} r={30} fill="none" stroke="#FFF1BB" />
    </Svg>
  );
}

function Spark({ index, burst, color }: { index: number; burst: SharedValue<number>; color: string }) {
  const angle = (index / SPARKS) * Math.PI * 2 + 0.3;
  const style = useAnimatedStyle(() => {
    const b = burst.value;
    const reach = 58 + (index % 2) * 20;
    return {
      opacity: b > 0 && b < 1 ? 1 - b : 0,
      transform: [
        { translateX: Math.cos(angle) * reach * b },
        { translateY: Math.sin(angle) * reach * b },
        { scale: 1 - b * 0.6 },
      ],
    };
  });
  return <Animated.View style={[styles.spark, { backgroundColor: color }, style]} />;
}

export function CoinLanding({ overBudget, offline, amount }: Props) {
  const colors = useColors();
  const navigation = useNavigation();
  const reduced = useReducedMotion();
  const fall = useSharedValue(reduced ? 1 : 0); // eased 0 -> 1 until contact
  const bounce = useSharedValue(0); // px above the ground after contact (<= 0)
  const squash = useSharedValue(0);
  const ripple = useSharedValue(reduced ? 1 : 0);
  const burst = useSharedValue(reduced ? 1 : 0);
  const sheen = useSharedValue(reduced ? 1 : 0);
  const check = useSharedValue(reduced ? 1 : 0);
  const reveal = useSharedValue(reduced ? 1 : 0);
  const wobble = useSharedValue(0);
  const glow = useSharedValue(0);
  const [shown, setShown] = useState(amount);

  const coinStyle = useAnimatedStyle(() => {
    const t = fall.value;
    return {
      opacity: Math.min(1, t * 6),
      transform: [
        { perspective: 520 },
        { translateY: -DROP_HEIGHT * (1 - t) + bounce.value },
        { rotateZ: -12 * (1 - t) + wobble.value + 'deg' },
        { rotateY: (1 - t) * 360 * SPINS + 'deg' },
        { scaleX: 1 + 0.14 * squash.value },
        { scaleY: 1 - 0.2 * squash.value },
      ],
    };
  });
  const glyphStyle = useAnimatedStyle(() => ({
    opacity: Math.cos((1 - fall.value) * 360 * SPINS * Math.PI / 180) > 0 ? 1 - check.value : 0,
  }));
  const sheenStyle = useAnimatedStyle(() => ({
    opacity: sheen.value > 0 && sheen.value < 1 ? 0.85 : 0,
    transform: [{ translateX: -70 + sheen.value * 140 }, { rotateZ: '20deg' }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.55 * glow.value,
    transform: [{ scale: 0.7 + 0.6 * glow.value }],
  }));
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: (0.05 + 0.25 * fall.value ** 2) * (1 + bounce.value / 120),
    transform: [{ scaleX: (0.35 + 0.65 * fall.value) * (1 + bounce.value / 140) }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: fall.value < 1 ? 0 : 0.8 * (1 - ripple.value),
    transform: [{ scale: 1 + ripple.value * 1.9 }],
  }));
  const checkStyle = useAnimatedStyle(() => ({
    opacity: check.value,
    transform: [{ scale: check.value }],
  }));
  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: (1 - reveal.value) * 14 }],
  }));

  useEffect(() => {
    let live = true;
    let second: ReturnType<typeof setTimeout> | undefined;
    let close: ReturnType<typeof setTimeout> | undefined;
    let roll: ReturnType<typeof setInterval> | undefined;
    function pulse() {
      if (!live || !navigation.isFocused()) return;
      const effect = Number(Platform.Version) >= 30
        ? Haptics.AndroidHaptics.Confirm
        : Haptics.AndroidHaptics.Long_Press;
      void Haptics.performAndroidHapticsAsync(effect).catch(() => {});
    }
    function contact() {
      if (!live || close !== undefined) return;
      pulse();
      if (overBudget) second = setTimeout(pulse, 90);
      const start = Date.now();
      setShown(rolled(amount, 0));
      roll = setInterval(() => {
        const p = Math.min(1, (Date.now() - start) / ROLL_MS);
        setShown(rolled(amount, p));
        if (p >= 1) clearInterval(roll);
      }, 32);
      // Measure the readable hold from actual contact, even on a busy device.
      close = setTimeout(() => {
        if (!navigation.isFocused()) return;
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)/records');
      }, HOLD_MS);
    }
    const immediate = reduced ? setTimeout(contact, 0) : undefined;
    if (!reduced) {
      fall.value = withTiming(1, { duration: FALL_MS, easing: Easing.in(Easing.quad) }, (done) => {
        if (!done) return;
        // Everything below runs on the UI thread the frame the coin lands.
        squash.value = withSequence(withTiming(1, { duration: 50 }), withTiming(0, { duration: 150 }));
        const up = Easing.out(Easing.quad), down = Easing.in(Easing.quad);
        bounce.value = withSequence(
          withTiming(-46, { duration: 170, easing: up }),
          withTiming(0, { duration: 170, easing: down }),
          withTiming(-17, { duration: 110, easing: up }),
          withTiming(0, { duration: 110, easing: down }),
          withTiming(-5, { duration: 70, easing: up }),
          withTiming(0, { duration: 70, easing: down }),
        );
        wobble.value = withSequence(
          withTiming(7, { duration: 120 }), withTiming(-5, { duration: 140 }),
          withTiming(3, { duration: 130 }), withTiming(-1, { duration: 120 }), withTiming(0, { duration: 100 }),
        );
        glow.value = withSequence(
          withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) }),
          withTiming(0.35, { duration: 700, easing: Easing.inOut(Easing.quad) }),
        );
        ripple.value = withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) });
        burst.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) });
        sheen.value = withTiming(1, { duration: 650, easing: Easing.inOut(Easing.quad) });
        reveal.value = withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) });
        check.value = withSpring(1, { damping: 13, stiffness: 300, mass: 0.55 });
        scheduleOnRN(contact);
      });
    }
    return () => {
      live = false;
      clearTimeout(immediate);
      clearTimeout(second);
      clearTimeout(close);
      clearInterval(roll);
      [fall, wobble, glow, bounce, squash, ripple, burst, sheen, check, reveal].forEach(cancelAnimation);
    };
  }, [amount, bounce, burst, check, fall, glow, navigation, overBudget, reduced, reveal, ripple, sheen, squash, wobble]);

  return (
    <View accessibilityViewIsModal style={[styles.stage, { backgroundColor: colors.raised }]}>
      <View style={styles.slot} accessible={false}>
        <Animated.View style={[styles.glow, { backgroundColor: colors.champagne }, glowStyle]} />
        <Animated.View style={[styles.shadow, shadowStyle]} />
        <Animated.View style={[styles.ring, { borderColor: colors.champagne }, ringStyle]} />
        {!reduced && Array.from({ length: SPARKS }, (_, i) => (
          <Spark key={i} index={i} burst={burst} color={colors.champagne} />
        ))}
        <Animated.View style={coinStyle}>
          <MintedCoin />
          {!reduced && <Animated.View style={[StyleSheet.absoluteFill, glyphStyle]}>
            <Svg width={80} height={80} viewBox="0 0 80 80">
              <Path d="M28 24H52 M28 32H52 M35 24C51 24 51 42 35 42H29L45 58" stroke="#50350D" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </Svg>
          </Animated.View>}
          {!reduced && <View style={styles.clip} pointerEvents="none">
            <Animated.View style={[styles.sheen, sheenStyle]} />
          </View>}
          <Animated.View style={[StyleSheet.absoluteFill, checkStyle]}>
            <Svg width={80} height={80} viewBox="0 0 80 80">
              <Path d="M23 40L35 52L58 28" stroke="#342205" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </Svg>
          </Animated.View>
        </Animated.View>
      </View>
      <Animated.View style={[styles.reveal, revealStyle]}>
        <Text style={[type.amount, styles.amount, { color: colors.ink }]}>{shown}</Text>
        <Text style={[type.body, { color: colors.secondary }]}>{offline ? 'Saved offline' : 'Saved'}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center',
    borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
    overflow: 'hidden', paddingHorizontal: 16, paddingTop: 32,
  },
  slot: { width: 80, height: 84, marginBottom: 32, alignItems: 'center', justifyContent: 'center' },
  shadow: { position: 'absolute', bottom: -5, left: 8, width: 64, height: 8, borderRadius: 32, backgroundColor: '#000' },
  glow: { position: 'absolute', width: 150, height: 150, borderRadius: 75 },
  ring: { position: 'absolute', width: 80, height: 80, borderRadius: 40, borderWidth: 2 },
  spark: { position: 'absolute', width: 6, height: 6, borderRadius: 3 },
  clip: { position: 'absolute', width: 80, height: 80, borderRadius: 40, overflow: 'hidden' },
  sheen: { position: 'absolute', top: -20, width: 18, height: 120, backgroundColor: 'rgba(255,246,208,0.7)' },
  reveal: { alignItems: 'center' },
  amount: { textAlign: 'center', fontVariant: ['tabular-nums'], marginBottom: 4 },
});
