import { memo, type ReactNode, useEffect, useId } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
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
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { space, useColors } from '../theme/tokens';

/** Floating, slowly swaying brushed-gold gear with a vault dial. Static when reduced motion is on. */
export const SettingsGear3D = memo(function SettingsGear3D({ size = 96 }: { size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const float = useSharedValue(0);
  const sway = useSharedValue(0);
  const spin = useSharedValue(0);

  useEffect(() => {
    if (reduced || !focused) return;
    float.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
        withTiming(3, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    sway.value = withRepeat(
      withSequence(
        withTiming(14, { duration: 2400, easing: Easing.inOut(Easing.quad) }),
        withTiming(-14, { duration: 2400, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    spin.value = withRepeat(withTiming(360, { duration: 30000, easing: Easing.linear }), -1);
    return () => {
      cancelAnimation(float);
      cancelAnimation(sway);
      cancelAnimation(spin);
    };
  }, [float, focused, reduced, spin, sway]);

  const stage = useAnimatedStyle(() => ({
    transform: [
      { perspective: 600 },
      { translateY: float.value },
      { rotateY: `${sway.value}deg` },
      { rotateX: '8deg' },
    ],
  }));
  const gear = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  const gold = `sgGold_${uid}`;
  const dark = `sgDark_${uid}`;
  const teeth = Array.from({ length: 12 }, (_, i) => i * 30);

  return (
    <View style={{ alignItems: 'center', paddingVertical: space.gap }}>
      <Animated.View style={stage} accessibilityElementsHidden importantForAccessibility="no">
        {/* Soft ground shadow for depth. */}
        <View
          style={{
            position: 'absolute',
            bottom: -10,
            alignSelf: 'center',
            width: size * 0.7,
            height: 10,
            borderRadius: 10,
            backgroundColor: '#000',
            opacity: 0.25,
          }}
        />
        <Animated.View style={gear}>
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <Defs>
              <LinearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#F6DD9C" />
                <Stop offset="55%" stopColor={c.champagne} />
                <Stop offset="100%" stopColor="#8A6417" />
              </LinearGradient>
              <LinearGradient id={dark} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#232A35" />
                <Stop offset="100%" stopColor="#0B0E14" />
              </LinearGradient>
            </Defs>
            {teeth.map((deg) => (
              <Rect
                key={deg}
                x={43}
                y={3}
                width={14}
                height={18}
                rx={3}
                fill={`url(#${gold})`}
                transform={`rotate(${deg} 50 50)`}
              />
            ))}
            <Circle cx={50} cy={50} r={36} fill={`url(#${gold})`} />
            <Circle cx={50} cy={50} r={24} fill={`url(#${dark})`} />
            <Circle cx={50} cy={50} r={9} fill={`url(#${gold})`} />
            <Path
              d="M20 40 A32 32 0 0 1 60 18"
              stroke="#FFF6DA"
              strokeOpacity={0.6}
              strokeWidth={2.5}
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
});

/** Minimal list row: label left, value/control right, hairline divider. Staggered fade-in. */
export const SettingsRow = memo(SettingsRowBase);
function SettingsRowBase({
  index = 0,
  label,
  value,
  onPress,
  disabled,
  danger,
  right,
  hint,
}: {
  index?: number;
  label: string;
  value?: string;
  onPress?: () => void;
  disabled?: boolean;
  danger?: boolean;
  right?: ReactNode;
  hint?: string;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const lift = useSharedValue(reduced ? 0 : 10);
  useEffect(() => {
    if (reduced) return;
    const delay = Math.min(index, 4) * 20;
    opacity.value = withDelay(delay, withTiming(1, { duration: 140 }));
    lift.value = withDelay(delay, withSpring(0, { damping: 20, stiffness: 320 }));
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(lift);
    };
  }, [index, lift, opacity, reduced]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: lift.value }],
  }));
  return (
    <Animated.View style={style}>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={label}
        accessibilityHint={hint}
        disabled={disabled || !onPress}
        onPress={onPress}
        style={({ pressed }) => ({
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: space.gap,
          borderBottomWidth: 1,
          borderColor: c.raised,
          opacity: pressed ? 0.6 : disabled ? 0.5 : 1,
        })}
      >
        <Text style={{ color: danger ? c.coral : c.ink, fontSize: 17 }}>{label}</Text>
        {right ?? (
          <Text style={{ color: c.secondary, fontSize: 15 }}>
            {value ? `${value}  ›` : onPress ? '›' : ''}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}
