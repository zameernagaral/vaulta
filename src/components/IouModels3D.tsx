import { memo, type ReactNode, useEffect, useId, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { space, type as typography, useColors } from '../theme/tokens';

const CRISP_SPRING = { damping: 26, stiffness: 440, mass: 0.45 } as const;

/**
 * Centered 3D Brushed Gold & Obsidian sculptural centerpiece for Who Owes Me.
 * Morphs between a floating stacked gold coin vault (when pending > 0) and a
 * calm hexagonal check medallion on a pedestal (when all square).
 */
export const IouScaleVault3D = memo(function IouScaleVault3D({
  pendingCount,
  size = 104,
  animate = true,
}: {
  pendingCount: number;
  size?: number;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  const pop = useSharedValue(1);
  const hasPending = pendingCount > 0;

  useEffect(() => {
    if (reduced) {
      pop.value = 1;
      return;
    }
    pop.value = withSequence(
      withTiming(0.92, { duration: 55, easing: Easing.out(Easing.quad) }),
      withSpring(1, CRISP_SPRING),
    );
  }, [hasPending, pop, reduced]);

  useEffect(() => {
    if (reduced || !animate || !hasPending) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withTiming(Math.PI * 2, { duration: 4800, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(phase);
  }, [animate, hasPending, phase, reduced]);

  const stageStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 680 },
      { translateY: Math.sin(phase.value) * -3 },
      { rotateY: Math.cos(phase.value) * 8 + 'deg' },
      { rotateX: '6deg' },
      { scale: pop.value },
    ],
  }));

  const goldId = `iouGold_${uid}`;
  const edgeId = `iouEdge_${uid}`;
  const darkId = `iouDark_${uid}`;
  const glowId = `iouGlow_${uid}`;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[{ width: size, height: size }, stageStyle]}
      accessible={false}
    >
      <Svg width={size} height={size} viewBox="0 0 112 112">
        <Defs>
          <LinearGradient id={goldId} x1="10%" y1="0%" x2="90%" y2="100%">
            <Stop offset="0%" stopColor="#FFF4CC" />
            <Stop offset="48%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#7C5A1A" />
          </LinearGradient>
          <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#6D4B14" />
            <Stop offset="45%" stopColor="#F7DC91" />
            <Stop offset="100%" stopColor="#895F1B" />
          </LinearGradient>
          <LinearGradient id={darkId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#2F394C" />
            <Stop offset="100%" stopColor="#0E131D" />
          </LinearGradient>
          <RadialGradient id={glowId} cx="50%" cy="48%" r="50%">
            <Stop offset="0%" stopColor="#E8C574" stopOpacity={hasPending ? 0.32 : 0.2} />
            <Stop offset="100%" stopColor="#E8C574" stopOpacity={0} />
          </RadialGradient>
        </Defs>

        <Ellipse cx={56} cy={97} rx={34} ry={8} fill="#000000" opacity={0.32} />
        <Ellipse
          cx={56}
          cy={93}
          rx={29}
          ry={6.5}
          fill={`url(#${darkId})`}
          stroke="#E8C574"
          strokeOpacity={0.3}
          strokeWidth={1}
        />
        <Circle cx={56} cy={52} r={40} fill={`url(#${glowId})`} />

        {hasPending ? (
          <G>
            <Ellipse
              cx={56}
              cy={56}
              rx={41}
              ry={13}
              fill="none"
              stroke="#E8C574"
              strokeOpacity={0.38}
              strokeWidth={1.3}
              strokeDasharray="6 4"
              transform="rotate(-15 56 56)"
            />
            <Circle cx={93} cy={47} r={3} fill="#FFF4CC" />

            {[74, 64, 54].map((cy, idx) => (
              <G key={cy}>
                <Ellipse cx={56} cy={cy + 5} rx={23 - idx * 1.2} ry={9} fill={`url(#${edgeId})`} />
                <Ellipse
                  cx={56}
                  cy={cy}
                  rx={23 - idx * 1.2}
                  ry={9}
                  fill={`url(#${goldId})`}
                  stroke="#FFF4CC"
                  strokeOpacity={0.5}
                  strokeWidth={0.8}
                />
              </G>
            ))}

            <Circle cx={56} cy={35} r={18.5} fill={`url(#${edgeId})`} />
            <Circle
              cx={56}
              cy={32}
              r={18.5}
              fill={`url(#${goldId})`}
              stroke="#FFF4CC"
              strokeWidth={1}
            />
            <Circle
              cx={56}
              cy={32}
              r={14}
              fill="none"
              stroke="#6B4A14"
              strokeDasharray="2 3"
              strokeWidth={1.2}
            />
            <SvgText
              x={56}
              y={38.5}
              textAnchor="middle"
              fill="#3D2808"
              fontSize="18"
              fontWeight="800"
            >
              ₹
            </SvgText>
          </G>
        ) : (
          <G>
            <Polygon points="56,22 86,38 86,70 56,86 26,70 26,38" fill={`url(#${edgeId})`} />
            <Polygon
              points="56,18 86,34 86,66 56,82 26,66 26,34"
              fill={`url(#${darkId})`}
              stroke={`url(#${goldId})`}
              strokeWidth={2.4}
            />
            <Path
              d="M44 50.5 L52.5 59 L69 41.5"
              stroke={`url(#${goldId})`}
              strokeWidth={5}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </G>
        )}
      </Svg>
    </Animated.View>
  );
});

/**
 * 3D extruded metallic avatar token coin for each person on an IOU row.
 */
export const IouAvatarCoin3D = memo(function IouAvatarCoin3D({
  initial,
  settled = false,
  size = 40,
}: {
  initial: string;
  settled?: boolean;
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const faceId = `avFace_${uid}`;
  const edgeId = `avEdge_${uid}`;

  return (
    <View renderToHardwareTextureAndroid style={{ width: size, height: size + 2 }} accessible={false}>
      <Svg width={size} height={size + 2} viewBox="0 0 44 46" accessible={false}>
      <Defs>
        <LinearGradient id={faceId} x1="12%" y1="0%" x2="88%" y2="100%">
          <Stop offset="0%" stopColor={settled ? '#DCE4EE' : '#FFF4CC'} />
          <Stop offset="52%" stopColor={settled ? '#8F9DB2' : '#E8C574'} />
          <Stop offset="100%" stopColor={settled ? '#465265' : '#9C7122'} />
        </LinearGradient>
        <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor={settled ? '#2D3645' : '#6A4913'} />
          <Stop offset="50%" stopColor={settled ? '#B5C2D4' : '#F4D582'} />
          <Stop offset="100%" stopColor={settled ? '#2D3645' : '#7A5416'} />
        </LinearGradient>
      </Defs>
      <Circle cx={22} cy={25} r={20} fill={`url(#${edgeId})`} />
      <Circle
        cx={22}
        cy={21.5}
        r={20}
        fill={`url(#${faceId})`}
        stroke={settled ? '#DCE4EE' : '#FFF4CC'}
        strokeOpacity={0.65}
        strokeWidth={1}
      />
      {settled ? (
        <Path
          d="M15.5 21.8 L20 26.3 L29 17.2"
          stroke="#141923"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ) : (
        <SvgText
          x={22}
          y={27}
          textAnchor="middle"
          fill="#261905"
          fontSize="16"
          fontWeight="800"
        >
          {initial}
        </SvgText>
      )}
      </Svg>
    </View>
  );
});

/**
 * Minimalist borderless 3D sculptural empty state (centered model + title + 1 quiet line).
 */
export const IouEmptyVault3D = memo(function IouEmptyVault3D({
  variant,
  title,
  message,
}: {
  variant: 'pending' | 'settled';
  title: string;
  message: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withTiming(Math.PI * 2, { duration: 4200, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(phase);
  }, [phase, reduced]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 640 },
      { translateY: Math.sin(phase.value) * -3.5 },
      { rotateY: Math.cos(phase.value) * 7 + 'deg' },
    ],
  }));

  const goldId = `empGold_${uid}`;
  const darkId = `empDark_${uid}`;
  const glowId = `empGlow_${uid}`;

  return (
    <View style={styles.emptyStage}>
      <Animated.View
        renderToHardwareTextureAndroid
        style={[{ width: 112, height: 112 }, floatStyle]}
        accessible={false}
      >
        <Svg width={112} height={112} viewBox="0 0 112 112">
          <Defs>
            <LinearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FFF4CC" />
              <Stop offset="50%" stopColor="#E8C574" />
              <Stop offset="100%" stopColor="#725317" />
            </LinearGradient>
            <LinearGradient id={darkId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#2B3445" />
              <Stop offset="100%" stopColor="#0E131D" />
            </LinearGradient>
            <RadialGradient id={glowId} cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#E8C574" stopOpacity={0.26} />
              <Stop offset="100%" stopColor="#E8C574" stopOpacity={0} />
            </RadialGradient>
          </Defs>

          <Ellipse cx={56} cy={96} rx={32} ry={7} fill="#000000" opacity={0.3} />
          <Circle cx={56} cy={52} r={38} fill={`url(#${glowId})`} />

          {variant === 'pending' ? (
            <G>
              <Rect x={53} y={30} width={6} height={54} rx={3} fill={`url(#${goldId})`} />
              <Ellipse
                cx={56}
                cy={85}
                rx={20}
                ry={6}
                fill={`url(#${darkId})`}
                stroke="#E8C574"
                strokeWidth={1.1}
              />
              <Rect x={22} y={35} width={68} height={5} rx={2.5} fill={`url(#${goldId})`} />
              <Circle
                cx={56}
                cy={37.5}
                r={6.5}
                fill={`url(#${goldId})`}
                stroke="#141923"
                strokeWidth={1.6}
              />
              <Line x1={28} y1={40} x2={21} y2={60} stroke="#E8C574" strokeWidth={1.2} />
              <Line x1={28} y1={40} x2={35} y2={60} stroke="#E8C574" strokeWidth={1.2} />
              <Ellipse
                cx={28}
                cy={62}
                rx={13}
                ry={5}
                fill={`url(#${darkId})`}
                stroke="#E8C574"
                strokeWidth={1.1}
              />
              <Circle cx={28} cy={56} r={5} fill={`url(#${goldId})`} />
              <Line x1={84} y1={40} x2={77} y2={60} stroke="#E8C574" strokeWidth={1.2} />
              <Line x1={84} y1={40} x2={91} y2={60} stroke="#E8C574" strokeWidth={1.2} />
              <Ellipse
                cx={84}
                cy={62}
                rx={13}
                ry={5}
                fill={`url(#${darkId})`}
                stroke="#E8C574"
                strokeWidth={1.1}
              />
              <Circle cx={84} cy={56} r={5} fill={`url(#${goldId})`} />
            </G>
          ) : (
            <G>
              <Polygon points="56,22 86,38 56,54 26,38" fill={`url(#${goldId})`} />
              <Polygon
                points="26,38 56,54 56,84 26,68"
                fill={`url(#${darkId})`}
                stroke="#E8C574"
                strokeOpacity={0.35}
                strokeWidth={0.9}
              />
              <Polygon
                points="56,54 86,38 86,68 56,84"
                fill="#18202D"
                stroke="#E8C574"
                strokeOpacity={0.25}
                strokeWidth={0.9}
              />
              <Path
                d="M45 38 L53 43 L68 33"
                stroke="#2D1E06"
                strokeWidth={3.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </G>
          )}
        </Svg>
      </Animated.View>

      <View style={styles.emptyCopy}>
        <Text
          accessibilityRole="header"
          style={[typography.section, { color: c.ink, textAlign: 'center' }]}
        >
          {title}
        </Text>
        <Text style={[typography.hint, { color: c.secondary, textAlign: 'center' }]}>
          {message}
        </Text>
      </View>
    </View>
  );
});

/**
 * Whisper-clean sliding underline segmented tabs for Pending / Settled.
 */
export const IouSegmentedTabs = memo(function IouSegmentedTabs({
  pendingCount,
  settledCount,
  value,
  onChange,
}: {
  pendingCount: number;
  settledCount: number;
  value: 'pending' | 'settled';
  onChange: (next: 'pending' | 'settled') => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const index = useSharedValue(value === 'pending' ? 0 : 1);

  useEffect(() => {
    const target = value === 'pending' ? 0 : 1;
    index.value = reduced ? target : withSpring(target, CRISP_SPRING);
  }, [index, reduced, value]);

  const halfWidth = trackWidth / 2;
  const barStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: index.value * halfWidth }],
  }));

  const tabs = [
    { id: 'pending' as const, label: `Pending (${pendingCount})` },
    { id: 'settled' as const, label: `Settled (${settledCount})` },
  ];

  return (
    <View
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      style={[styles.tabTrack, { borderBottomColor: c.edge }]}
    >
      {tabs.map((t) => {
        const selected = value === t.id;
        return (
          <Pressable
            key={t.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) {
                void Haptics.selectionAsync().catch(() => {});
                onChange(t.id);
              }
            }}
            style={styles.tabBtn}
          >
            <Text
              style={[
                typography.body,
                {
                  color: selected ? c.champagne : c.secondary,
                  fontWeight: selected ? '700' : '500',
                  textAlign: 'center',
                },
              ]}
            >
              {t.label}
            </Text>
          </Pressable>
        );
      })}
      {halfWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.tabUnderline,
            { width: halfWidth, backgroundColor: c.champagne },
            barStyle,
          ]}
        />
      )}
    </View>
  );
});

/**
 * Crisp 150ms fade + 6px rise section transition.
 */
export const IouSectionTransition = memo(function IouSectionTransition({
  transitionKey,
  delay = 0,
  children,
}: {
  transitionKey: string;
  delay?: number;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(
      delay,
      withTiming(1, { duration: 110, easing: Easing.out(Easing.quad) }),
    );
    return () => cancelAnimation(progress);
  }, [delay, progress, reduced, transitionKey]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 4 }],
  }));

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[{ gap: space.gap }, animStyle]}
    >
      {children}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  emptyStage: {
    paddingVertical: 20,
    paddingHorizontal: space.gutter,
    alignItems: 'center',
    gap: 14,
  },
  emptyCopy: {
    gap: 6,
    alignItems: 'center',
    maxWidth: 260,
  },
  tabTrack: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    position: 'relative',
  },
  tabBtn: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  tabUnderline: {
    position: 'absolute',
    bottom: -1,
    left: 0,
    height: 2,
    borderRadius: 1,
  },
});
