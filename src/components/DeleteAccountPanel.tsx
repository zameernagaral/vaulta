import { memo, useEffect, useId } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  FadeOutUp,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { AppButton, AppInput } from './kit';
import { space, useColors } from '../theme/tokens';

/** Floating 3D-tilted shield with a lock; pulses and shakes when `alarm` changes. */
const Shield3D = memo(function Shield3D({ size = 84, alarm }: { size?: number; alarm: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const float = useSharedValue(0);
  const sway = useSharedValue(0);
  const shake = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    float.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
        withTiming(3, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    sway.value = withRepeat(
      withSequence(
        withTiming(18, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
        withTiming(-18, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(float);
      cancelAnimation(sway);
    };
  }, [float, reduced, sway]);

  useEffect(() => {
    if (reduced || alarm === 0) return;
    shake.value = withSequence(
      withTiming(-8, { duration: 50 }),
      withTiming(8, { duration: 80 }),
      withTiming(-5, { duration: 80 }),
      withSpring(0, { damping: 6 }),
    );
  }, [alarm, reduced, shake]);

  const stage = useAnimatedStyle(() => ({
    transform: [
      { perspective: 600 },
      { translateX: shake.value },
      { translateY: float.value },
      { rotateY: `${sway.value}deg` },
      { rotateX: '8deg' },
    ],
  }));

  const body = `daBody_${uid}`;
  const face = `daFace_${uid}`;
  return (
    <View style={{ alignItems: 'center', paddingVertical: space.gap }}>
      <Animated.View style={stage} accessibilityElementsHidden importantForAccessibility="no">
        <View
          style={{
            position: 'absolute',
            bottom: -10,
            alignSelf: 'center',
            width: size * 0.65,
            height: 10,
            borderRadius: 10,
            backgroundColor: '#000',
            opacity: 0.25,
          }}
        />
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id={body} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#FF9B8A" />
              <Stop offset="55%" stopColor={c.coral} />
              <Stop offset="100%" stopColor="#7A2418" />
            </LinearGradient>
            <LinearGradient id={face} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#2A2F3A" />
              <Stop offset="100%" stopColor="#0B0E14" />
            </LinearGradient>
          </Defs>
          <Path d="M50 4 L88 18 V48 C88 72 72 88 50 97 C28 88 12 72 12 48 V18 Z" fill={`url(#${body})`} />
          <Path d="M50 12 L80 23 V48 C80 67 67 80 50 88 C33 80 20 67 20 48 V23 Z" fill={`url(#${face})`} />
          <Path d="M24 30 L50 18" stroke="#FFF" strokeOpacity={0.35} strokeWidth={2.5} strokeLinecap="round" />
          <Path d="M41 46 V40 A9 9 0 0 1 59 40 V46" stroke={c.champagne} strokeWidth={4} fill="none" strokeLinecap="round" />
          <Rect x={36} y={46} width={28} height={22} rx={5} fill={c.champagne} />
          <Circle cx={50} cy={56} r={3.5} fill="#0B0E14" />
        </Svg>
      </Animated.View>
    </View>
  );
});

type Props = {
  online: boolean;
  busy: boolean;
  password: string;
  onPassword: (value: string) => void;
  onCancel: () => void;
  onExport: () => void;
  onConfirm: () => void;
  errorTick: number;
};

/** Minimal one-screen delete flow: one sentence, one field, one action. */
export function DeleteAccountPanel({
  online,
  busy,
  password,
  onPassword,
  onCancel,
  onExport,
  onConfirm,
  errorTick,
}: Props) {
  const c = useColors();
  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      exiting={FadeOutUp.duration(160)}
      layout={LinearTransition.duration(180)}
      style={{ padding: space.gap, gap: space.gap, alignItems: 'stretch' }}
    >
      <Shield3D size={56} alarm={errorTick} />
      <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>
        Delete your account?
      </Text>
      <Text style={{ color: c.secondary, fontSize: 15, lineHeight: 21, textAlign: 'center' }}>
        Your ledger is erased from the cloud and this device. This can’t be undone.
      </Text>
      <AppInput label="Password" secureTextEntry value={password} onChangeText={onPassword} />
      {!online && (
        <Text style={{ color: c.secondary, textAlign: 'center' }}>Reconnect to continue.</Text>
      )}
      <AppButton
        label={busy ? 'Deleting…' : 'Delete'}
        disabled={busy || !online || !password}
        onPress={() => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
          onConfirm();
        }}
      />
      <Pressable accessibilityRole="button" onPress={onExport} disabled={busy} style={{ minHeight: 48, justifyContent: 'center' }}>
        <Text style={{ color: c.secondary, textAlign: 'center' }}>Export my data first</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onCancel} disabled={busy} style={{ minHeight: 48, justifyContent: 'center' }}>
        <Text style={{ color: c.ink, textAlign: 'center', fontWeight: '600' }}>Keep my account</Text>
      </Pressable>
    </Animated.View>
  );
}
