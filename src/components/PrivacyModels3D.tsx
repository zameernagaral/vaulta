import { memo, type ReactNode, useEffect, useId } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { space, type, useColors } from '../theme/tokens';

/** Floating, swaying gold shield with a padlock. Static with reduced motion. */
export const PrivacyShield3D = memo(function PrivacyShield3D({ size = 88 }: { size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const float = useSharedValue(0);
  const sway = useSharedValue(0);

  useEffect(() => {
    if (reduced || !focused) return;
    float.value = withRepeat(
      withSequence(
        withTiming(-6, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
        withTiming(3, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    sway.value = withRepeat(
      withSequence(
        withTiming(22, { duration: 2600, easing: Easing.inOut(Easing.quad) }),
        withTiming(-22, { duration: 2600, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(float);
      cancelAnimation(sway);
    };
  }, [float, focused, reduced, sway]);

  const stage = useAnimatedStyle(() => ({
    transform: [
      { perspective: 700 },
      { translateY: float.value },
      { rotateY: `${sway.value}deg` },
    ],
  }));

  const gold = `psGold_${uid}`;
  const dark = `psDark_${uid}`;

  return (
    <View
      style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: space.section }}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <View
        style={{
          position: 'absolute',
          bottom: 6,
          width: size * 0.6,
          height: 10,
          borderRadius: 10,
          backgroundColor: '#000',
          opacity: 0.22,
        }}
      />
      <Animated.View style={stage} renderToHardwareTextureAndroid shouldRasterizeIOS>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#F6DD9C" />
              <Stop offset="55%" stopColor={c.champagne} />
              <Stop offset="100%" stopColor="#8A6417" />
            </LinearGradient>
            <LinearGradient id={dark} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#2A3240" />
              <Stop offset="100%" stopColor="#0B0E14" />
            </LinearGradient>
          </Defs>
          <Path d="M50 4 L88 18 V46 C88 70 72 88 50 96 C28 88 12 70 12 46 V18 Z" fill={`url(#${gold})`} />
          <Path d="M50 11 L81 22 V46 C81 66 68 81 50 88 C32 81 19 66 19 46 V22 Z" fill={`url(#${dark})`} />
          <Path
            d="M26 30 L50 20"
            stroke="#FFF6DA"
            strokeOpacity={0.5}
            strokeWidth={2.5}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M41 47 V41 A9 9 0 0 1 59 41 V47"
            stroke={`url(#${gold})`}
            strokeWidth={4}
            fill="none"
            strokeLinecap="round"
          />
          <Rect x={36} y={47} width={28} height={22} rx={4} fill={`url(#${gold})`} />
          <Circle cx={50} cy={57} r={3.2} fill="#0B0E14" />
          <Rect x={48.6} y={58} width={2.8} height={6} rx={1.4} fill="#0B0E14" />
        </Svg>
      </Animated.View>
    </View>
  );
});

/** Minimal row: title + one-line summary. Parent controls which single row is open. */
export const PolicyRow = memo(function PolicyRow({
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const turn = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    turn.value = reduced ? (open ? 1 : 0) : withTiming(open ? 1 : 0, { duration: 140, easing: Easing.out(Easing.cubic) });
  }, [open, reduced, turn]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 90}deg` }] }));
  return (
    <Animated.View
      layout={reduced ? undefined : LinearTransition.duration(160)}
      style={{ borderBottomWidth: 1, borderColor: c.raised }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={open ? 'Collapse details' : 'Show details'}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          minHeight: 64,
          paddingVertical: 12,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <View style={{ flex: 1 }}>
          <Text style={[type.section, { color: c.ink }]}>{title}</Text>
          <Text style={[type.hint, { color: c.secondary }]}>{summary}</Text>
        </View>
        <Animated.Text style={[{ color: c.champagne, fontSize: 22 }, chevron]}>›</Animated.Text>
      </Pressable>
      {open && (
        <Animated.View
          entering={reduced ? undefined : FadeIn.duration(120)}
          style={{ paddingBottom: space.gutter, gap: 12 }}
        >
          {children}
        </Animated.View>
      )}
    </Animated.View>
  );
});

/** Plain-language paragraph used inside cards. */
export function PolicyText({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[type.body, { color: c.ink }]}>{children}</Text>;
}
