import { type PropsWithChildren, useEffect, useId } from 'react';
import { AppState, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from 'expo-router';
import { Gyroscope } from 'expo-sensors';
import * as Haptics from 'expo-haptics';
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
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { Entry } from '../services/model';
import {
  APP_SHORTCUTS,
  getShortcutBannerCopy,
  type ShortcutReadiness,
} from '../services/shortcuts';
import { radius, space, type as typography, useColors } from '../theme/tokens';
import { AppButton, AppCard } from './kit';
import { Label, Row } from './ui';

/** Staggered UI-thread entrance transition for Home Shortcuts sections. */
export function ShortcutSectionTransition({
  index = 0,
  children,
}: PropsWithChildren<{ index?: number }>) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : 14);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    const delay = index * 70;
    opacity.value = withDelay(delay, withTiming(1, { duration: 240, easing: Easing.out(Easing.quad) }));
    translateY.value = withDelay(delay, withSpring(0, { damping: 16, stiffness: 210 }));
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
    };
  }, [index, opacity, reduced, translateY]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

/** 3D-extruded Brushed Gold & Obsidian squircle Android launcher icon with press compression & ripple. */
export function VaultaAppIcon3D({
  size = 76,
  active = false,
  onPress,
  onLongPress,
}: {
  size?: number;
  active?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();

  const float = useSharedValue(0);
  const sway = useSharedValue(0);
  const pressScale = useSharedValue(1);
  const pressTilt = useSharedValue(0);
  const rippleScale = useSharedValue(0.85);
  const rippleOpacity = useSharedValue(0);

  const rimId = `vaRim_${uid}`;
  const bodyId = `vaBody_${uid}`;
  const goldId = `vaGold_${uid}`;

  useEffect(() => {
    if (reduced) {
      float.value = 0;
      sway.value = 0;
      return;
    }
    float.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
        withTiming(1.5, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    sway.value = withRepeat(
      withSequence(
        withTiming(7, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
        withTiming(-7, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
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
    if (!active || reduced) {
      rippleOpacity.value = 0;
      return;
    }
    rippleScale.value = 0.88;
    rippleOpacity.value = 0.72;
    rippleScale.value = withTiming(1.38, { duration: 460, easing: Easing.out(Easing.quad) });
    rippleOpacity.value = withTiming(0, { duration: 460, easing: Easing.out(Easing.quad) });
  }, [active, reduced, rippleOpacity, rippleScale]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 560 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: pressTilt.value + 'deg' },
      { scale: pressScale.value },
    ],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: rippleOpacity.value,
    transform: [{ scale: rippleScale.value }],
  }));

  const triggerActivation = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (!reduced) {
      pressScale.value = withSequence(
        withTiming(0.92, { duration: 80 }),
        withSpring(1, { damping: 12, stiffness: 250 }),
      );
      pressTilt.value = withSequence(
        withTiming(10, { duration: 80 }),
        withSpring(0, { damping: 12, stiffness: 240 }),
      );
    }
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Vaulta home icon preview"
      accessibilityHint="Tap or long-press to highlight shortcut actions"
      onPress={triggerActivation}
      onLongPress={() => {
        triggerActivation();
        onLongPress?.();
      }}
      delayLongPress={240}
      style={({ pressed }) => [styles.iconHitTarget, { opacity: pressed ? 0.94 : 1 }]}
    >
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.iconRipple,
            {
              width: size + 8,
              height: size + 8,
              borderRadius: Math.round((size + 8) * 0.28),
              borderColor: c.champagne,
            },
            ringStyle,
          ]}
        />
        <Animated.View style={iconStyle}>
          <Svg width={size} height={size} viewBox="0 0 72 72">
            <Defs>
              <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#FFF2BE" />
                <Stop offset="45%" stopColor="#E8C574" />
                <Stop offset="100%" stopColor="#855814" />
              </LinearGradient>
              <LinearGradient id={bodyId} x1="15%" y1="0%" x2="85%" y2="100%">
                <Stop offset="0%" stopColor="#232A38" />
                <Stop offset="55%" stopColor="#0E121A" />
                <Stop offset="100%" stopColor="#07090E" />
              </LinearGradient>
              <LinearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#FFF5CC" />
                <Stop offset="48%" stopColor="#E8C574" />
                <Stop offset="100%" stopColor="#B88226" />
              </LinearGradient>
            </Defs>
            <Rect x={6} y={9} width={60} height={60} rx={16} fill={`url(#${rimId})`} />
            <Rect
              x={6}
              y={5}
              width={60}
              height={60}
              rx={16}
              fill={`url(#${bodyId})`}
              stroke={`url(#${rimId})`}
              strokeWidth={1.6}
            />
            <Line x1={14} y1={18} x2={58} y2={18} stroke="#8491A2" strokeOpacity={0.14} strokeWidth={1} />
            <Line x1={12} y1={52} x2={60} y2={52} stroke="#8491A2" strokeOpacity={0.1} strokeWidth={1} />
            <Path
              d="M18 8 H54"
              stroke="#FFF4C8"
              strokeOpacity={0.75}
              strokeWidth={1.4}
              strokeLinecap="round"
            />
            <Rect
              x={11}
              y={10}
              width={50}
              height={50}
              rx={12}
              fill="none"
              stroke="#E8C574"
              strokeOpacity={0.28}
              strokeWidth={1}
            />
            <Path
              d="M22 22 L36 50 L50 22 H43.5 L36 37.5 L28.5 22 Z"
              fill="#6B4610"
              transform="translate(0, 2)"
            />
            <Path
              d="M22 22 L36 50 L50 22 H43.5 L36 37.5 L28.5 22 Z"
              fill={`url(#${goldId})`}
            />
          </Svg>
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** 3D-extruded Brushed Gold medallion matching the native Android launcher shortcut icons. */
export function ShortcutGlyph3D({
  type,
  size = 36,
  animate = false,
}: {
  type: Entry['type'];
  size?: number;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const sway = useSharedValue(0);
  const float = useSharedValue(0);
  const edgeId = `scEdge_${uid}`;
  const faceId = `scFace_${uid}`;

  useEffect(() => {
    if (reduced || !animate) {
      sway.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(10, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
        withTiming(-10, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-2, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
        withTiming(1.5, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(sway);
      cancelAnimation(float);
    };
  }, [animate, float, reduced, sway]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 480 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
    ],
  }));

  return (
    <Animated.View style={[{ width: size, height: size }, animStyle]} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Defs>
          <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#8E5F1A" />
            <Stop offset="50%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#6B4610" />
          </LinearGradient>
          <LinearGradient id={faceId} x1="10%" y1="0%" x2="90%" y2="100%">
            <Stop offset="0%" stopColor="#232A35" />
            <Stop offset="55%" stopColor="#0B0E14" />
            <Stop offset="100%" stopColor="#07090D" />
          </LinearGradient>
        </Defs>
        <Circle cx={24} cy={26} r={21} fill={`url(#${edgeId})`} />
        <Circle
          cx={24}
          cy={23}
          r={20.5}
          fill={`url(#${faceId})`}
          stroke="#E8C574"
          strokeWidth={1.6}
        />
        <Circle
          cx={24}
          cy={23}
          r={16.5}
          fill="none"
          stroke="#E8C574"
          strokeOpacity={0.28}
          strokeWidth={1}
        />
        <Path
          d="M12 11.5 A16 16 0 0 1 36 11.5"
          fill="none"
          stroke="#FFF2BE"
          strokeOpacity={0.68}
          strokeWidth={1.2}
          strokeLinecap="round"
        />
        {type === 'expense' && (
          <Path
            d="M24 14 L24 32 M17 25 L24 32 L31 25"
            fill="none"
            stroke="#E8C574"
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {type === 'income' && (
          <Path
            d="M24 32 L24 14 M17 21 L24 14 L31 21"
            fill="none"
            stroke="#E8C574"
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {type === 'transfer' && (
          <Path
            d="M14 19 L34 19 M28 14 L34 19 L28 24 M34 27 L14 27 M20 22 L14 27 L20 32"
            fill="none"
            stroke="#E8C574"
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </Svg>
    </Animated.View>
  );
}

/** Minimalist centered Brushed Gold hero featuring the interactive 3D Vaulta launcher icon. */
export function ShortcutLauncherPreview3D({
  readiness,
  highlighted,
  onToggleHighlight,
}: {
  readiness: ShortcutReadiness;
  highlighted: boolean;
  onToggleHighlight: () => void;
}) {
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();

  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  useEffect(() => {
    if (reduced || !focused) {
      tiltX.value = 0;
      tiltY.value = 0;
      return;
    }
    let live = true;
    let sub: { remove: () => void } | undefined;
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
        )
          return;
        Gyroscope.setUpdateInterval(64);
        const clampTilt = (v: number) =>
          withSpring(Math.min(4, Math.max(-4, v * 4)), { overshootClamping: true });
        sub = Gyroscope.addListener((event) => {
          if (Math.abs(event.x) < 0.04 && Math.abs(event.y) < 0.04) return;
          tiltX.value = clampTilt(event.x);
          tiltY.value = clampTilt(event.y);
        });
      } catch {
        stop();
      }
    }
    void start();
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void start();
      else stop();
    });
    return () => {
      live = false;
      appSub.remove();
      stop();
    };
  }, [focused, reduced, tiltX, tiltY]);

  const frameStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 800 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 22 }],
  }));

  return (
    <View style={styles.heroWrap}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.metallicFrame,
          { backgroundColor: c.metal, borderColor: highlighted ? c.champagne : c.edge },
          frameStyle,
        ]}
      >
        <Animated.View style={[styles.topGlint, { backgroundColor: c.champagne }, glintStyle]} />
        <View style={styles.grainWrap}>
          {Array.from({ length: 14 }, (_, i) => (
            <View key={i} style={[styles.grainLine, { backgroundColor: c.edge }]} />
          ))}
        </View>
      </Animated.View>

      <VaultaAppIcon3D size={76} active={highlighted} onPress={onToggleHighlight} />

      <View style={styles.heroCopy}>
        <Text style={[typography.section, { color: c.ink, textAlign: 'center' }]}>
          {highlighted ? 'Tap any action' : 'Long-press Vaulta icon'}
        </Text>
        {readiness.defaultAccountName && (
          <Text style={[typography.hint, { color: c.secondary, textAlign: 'center' }]}>
            {`Starts in ${readiness.defaultAccountName}`}
          </Text>
        )}
        {!readiness.canTransfer && (
          <Text style={[typography.hint, { color: c.amber, textAlign: 'center' }]}>
            Needs 2+ wallets for Transfer
          </Text>
        )}
      </View>
    </View>
  );
}

/** Three crisp beveled 3D keycaps — Hick's Law minimalist action selector. */
export function ShortcutActionKeycaps({
  readiness,
  highlighted,
  onSelect,
}: {
  readiness: ShortcutReadiness;
  highlighted: boolean;
  onSelect: (type: Entry['type']) => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 340;

  return (
    <View style={[styles.keycapsGrid, { flexDirection: stacked ? 'column' : 'row' }]}>
      {APP_SHORTCUTS.map((item, idx) => (
        <ShortcutKeycap
          key={item.id}
          index={idx}
          item={item}
          highlighted={highlighted}
          warning={item.type === 'transfer' && !readiness.canTransfer}
          onPress={() => {
            void Haptics.selectionAsync().catch(() => {});
            onSelect(item.type);
          }}
        />
      ))}
    </View>
  );
}

function ShortcutKeycap({
  index,
  item,
  highlighted,
  warning,
  onPress,
}: {
  index: number;
  item: (typeof APP_SHORTCUTS)[number];
  highlighted: boolean;
  warning: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : 12);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    const delay = 90 + index * 55;
    opacity.value = withDelay(delay, withTiming(1, { duration: 220 }));
    translateY.value = withDelay(delay, withSpring(0, { damping: 16, stiffness: 220 }));
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
    };
  }, [index, opacity, reduced, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={[styles.keycapSlot, animStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.shortLabel} shortcut`}
        accessibilityHint={item.subtitle}
        onPress={onPress}
        style={({ pressed }) => [
          styles.keycap,
          {
            backgroundColor: pressed ? c.canvas : c.metal,
            borderColor: pressed || highlighted ? c.champagne : warning ? c.amber : c.edge,
            transform: [{ scale: pressed ? 0.96 : 1 }],
          },
        ]}
      >
        <ShortcutGlyph3D type={item.type} size={36} animate={highlighted} />
        <Text
          style={[
            typography.hint,
            {
              color: highlighted ? c.champagne : c.ink,
              fontWeight: '600',
              textAlign: 'center',
            },
          ]}
        >
          {item.shortLabel}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/** Compact Reanimated entrance banner displayed in Quick Entry when opened via home shortcut. */
export function ShortcutBadgeBanner({
  type,
  onDismiss,
}: {
  type: Entry['type'];
  onDismiss: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : 10);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) });
    translateY.value = withSpring(0, { damping: 15, stiffness: 220 });
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
    };
  }, [opacity, reduced, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const copy = getShortcutBannerCopy(type);

  return (
    <Animated.View style={animStyle}>
      <AppCard>
        <View style={[styles.bannerGlint, { backgroundColor: c.champagne }]} />
        <Row>
          <View style={styles.bannerLeft}>
            <ShortcutGlyph3D type={type} size={38} animate />
            <View style={styles.bannerCopy}>
              <Label tone="champagne">{copy.title}</Label>
              <Label small>{copy.subtitle}</Label>
            </View>
          </View>
          <AppButton label="Dismiss" onPress={onDismiss} />
        </Row>
      </AppCard>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  heroWrap: {
    paddingHorizontal: space.gutter,
    paddingVertical: 24,
    alignItems: 'center',
    gap: 14,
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
    width: '48%',
    alignSelf: 'center',
    opacity: 0.78,
  },
  grainWrap: {
    position: 'absolute',
    right: -24,
    top: 0,
    transform: [{ rotate: '-32deg' }],
  },
  grainLine: {
    width: 190,
    height: 1,
    marginTop: 6,
    opacity: 0.14,
  },
  iconHitTarget: {
    minWidth: 76,
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconRipple: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  heroCopy: {
    alignItems: 'center',
    gap: 4,
  },
  keycapsGrid: {
    gap: 10,
  },
  keycapSlot: {
    flex: 1,
  },
  keycap: {
    minHeight: 88,
    minWidth: 48,
    paddingHorizontal: 10,
    paddingVertical: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderTopWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bannerGlint: {
    height: 1,
    width: '42%',
    alignSelf: 'center',
    opacity: 0.65,
    marginTop: -6,
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  bannerCopy: {
    gap: 2,
    flexShrink: 1,
  },
});
