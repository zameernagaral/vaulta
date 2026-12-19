import { type ReactNode, useEffect, useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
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
  Rect,
  Stop,
} from 'react-native-svg';
import { getAccountTheme, type AccountTypeId } from '../services/accounts';
import { type as typography, useColors } from '../theme/tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type ModelProps = {
  type: AccountTypeId;
  size?: number;
  animate?: boolean;
  shielded?: boolean;
};

/**
 * Extruded 3D metallic model tailored to each account type:
 * - bank: Classical vault temple / gold bullion pillars
 * - cash: Stacked banknotes & minted coin bundle
 * - wallet: Contactless metallic smart-card with wave arcs
 * - emergency: Faceted sovereign vault shield with lock core
 * - investment: Ascending 3D bullion prism bars with apex crystal
 */
export function AccountTypeModel3D({
  type,
  size = 52,
  animate = true,
  shielded = false,
}: ModelProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const theme = getAccountTheme(type);

  const sway = useSharedValue(0);
  const float = useSharedValue(0);

  useEffect(() => {
    if (reduced || !animate) {
      sway.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(9, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
        withTiming(-9, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
        withTiming(1.5, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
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
      { perspective: 520 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: '6deg' },
    ],
  }));

  const edgeId = `acctEdge_${uid}`;
  const faceId = `acctFace_${uid}`;
  const darkId = `acctDark_${uid}`;

  return (
    <Animated.View style={[{ width: size, height: size }, animStyle]} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 80 80">
        <Defs>
          <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
            {theme.edgeStops.map(([offset, color]) => (
              <Stop key={offset} offset={offset} stopColor={color} />
            ))}
          </LinearGradient>
          <LinearGradient id={faceId} x1="10%" y1="0%" x2="90%" y2="100%">
            {theme.faceStops.map(([offset, color]) => (
              <Stop key={offset} offset={offset} stopColor={color} />
            ))}
          </LinearGradient>
          <LinearGradient id={darkId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#1B2230" />
            <Stop offset="100%" stopColor="#0C1017" />
          </LinearGradient>
        </Defs>

        {/* Ground shadow pedestal */}
        <Ellipse cx={40} cy={71} rx={24} ry={5} fill="#000000" fillOpacity={0.28} />

        {/* 3D extruded octagonal medallion base */}
        <Polygon
          points="24,14 56,14 70,28 70,54 56,68 24,68 10,54 10,28"
          fill={`url(#${edgeId})`}
        />
        <Polygon
          points="24,9 56,9 70,23 70,49 56,63 24,63 10,49 10,23"
          fill={`url(#${faceId})`}
          stroke={shielded ? '#FFF1BB' : theme.rimStroke}
          strokeWidth={1.5}
        />

        {/* Recessed dark obsidian well */}
        <Polygon
          points="26,15 54,15 64,25 64,47 54,57 26,57 16,47 16,25"
          fill={`url(#${darkId})`}
          stroke={theme.rimStroke}
          strokeOpacity={0.35}
          strokeWidth={1}
        />

        {/* Specular diagonal sheen */}
        <Path
          d="M52 13L22 57"
          stroke="#FFFFFF"
          strokeOpacity={0.22}
          strokeWidth={2.2}
          strokeLinecap="round"
        />

        {/* Type-specific 3D embossed figure */}
        {type === 'bank' && (
          <G>
            {/* Pediment roof */}
            <Polygon points="40,21 57,30 23,30" fill={`url(#${faceId})`} />
            <Rect x={23} y={30} width={34} height={3} rx={1} fill={`url(#${edgeId})`} />
            {/* 3 Fluted metallic columns */}
            <Rect x={27} y={34} width={4.5} height={13} rx={1.2} fill={`url(#${faceId})`} />
            <Rect x={37.75} y={34} width={4.5} height={13} rx={1.2} fill={`url(#${faceId})`} />
            <Rect x={48.5} y={34} width={4.5} height={13} rx={1.2} fill={`url(#${faceId})`} />
            {/* Stepped vault plinth */}
            <Rect x={22} y={48} width={36} height={3.5} rx={1.2} fill={`url(#${faceId})`} />
            <Rect x={20} y={51.5} width={40} height={2.5} rx={1} fill={`url(#${edgeId})`} />
          </G>
        )}

        {type === 'cash' && (
          <G>
            {/* Bottom stacked banknote */}
            <Rect x={22} y={32} width={36} height={20} rx={3.5} fill={`url(#${edgeId})`} />
            {/* Top banknote face */}
            <Rect
              x={20}
              y={26}
              width={36}
              height={20}
              rx={3.5}
              fill={`url(#${faceId})`}
              stroke="#FFF2BE"
              strokeWidth={1}
            />
            {/* Engraved inner frame */}
            <Rect
              x={23.5}
              y={29.5}
              width={29}
              height={13}
              rx={2}
              fill="none"
              stroke="#4A300A"
              strokeOpacity={0.55}
              strokeWidth={1.1}
            />
            {/* Minted coin emblem in center */}
            <Circle cx={38} cy={36} r={5} fill="#4A300A" />
            <Circle cx={38} cy={36} r={2.4} fill="#FFF2BE" />
          </G>
        )}

        {type === 'wallet' && (
          <G>
            {/* Extruded card thickness */}
            <Rect x={21} y={29} width={38} height={23} rx={4} fill={`url(#${edgeId})`} />
            {/* Metallic smart card face */}
            <Rect
              x={21}
              y={25}
              width={38}
              height={23}
              rx={4}
              fill={`url(#${faceId})`}
              stroke="#D7FAF4"
              strokeWidth={1}
            />
            {/* Mini EMV chip */}
            <Rect x={26} y={32} width={9} height={7} rx={1.5} fill="#143A35" />
            <Line x1={26} y1={35.5} x2={35} y2={35.5} stroke="#9BECE0" strokeWidth={0.9} />
            {/* Contactless waves */}
            <Path
              d="M46 33C48 34.5 48 37.5 46 39"
              fill="none"
              stroke="#143A35"
              strokeWidth={1.8}
              strokeLinecap="round"
            />
            <Path
              d="M50 30.5C53 33.2 53 38.8 50 41.5"
              fill="none"
              stroke="#143A35"
              strokeWidth={1.8}
              strokeLinecap="round"
            />
          </G>
        )}

        {type === 'emergency' && (
          <G>
            {/* Extruded shield shadow */}
            <Path
              d="M40 21L55 26.5V39C55 47.5 48.5 53 40 56.5C31.5 53 25 47.5 25 39V26.5L40 21Z"
              fill={`url(#${edgeId})`}
            />
            {/* Shield face */}
            <Path
              d="M40 19L55 24.5V37C55 45.5 48.5 51 40 54.5C31.5 51 25 45.5 25 37V24.5L40 19Z"
              fill={`url(#${faceId})`}
              stroke="#FFF2BE"
              strokeWidth={1}
            />
            {/* Lock icon */}
            <Path
              d="M36 36V33C36 30.8 37.8 29 40 29C42.2 29 44 30.8 44 33V36"
              fill="none"
              stroke="#4A300A"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Rect x={34} y={35.5} width={12} height={9.5} rx={2} fill="#4A300A" />
            <Circle cx={40} cy={40.2} r={1.6} fill="#FFF2BE" />
          </G>
        )}

        {type === 'investment' && (
          <G>
            {/* Ascending 3D bullion bars */}
            <Rect x={23} y={40} width={8} height={12} rx={1.5} fill={`url(#${edgeId})`} />
            <Rect x={23} y={38} width={8} height={12} rx={1.5} fill={`url(#${faceId})`} />

            <Rect x={36} y={33} width={8} height={19} rx={1.5} fill={`url(#${edgeId})`} />
            <Rect x={36} y={31} width={8} height={19} rx={1.5} fill={`url(#${faceId})`} />

            <Rect x={49} y={24} width={8} height={28} rx={1.5} fill={`url(#${edgeId})`} />
            <Rect x={49} y={22} width={8} height={28} rx={1.5} fill={`url(#${faceId})`} />

            {/* Rising trend arrow spark */}
            <Path
              d="M24 33L36 25L47 19"
              fill="none"
              stroke="#FFF2BE"
              strokeWidth={2}
              strokeLinecap="round"
            />
            <Polygon points="50,17 44,18 48,22" fill="#FFF2BE" />
          </G>
        )}
      </Svg>
    </Animated.View>
  );
}

/** Tactile metallic 3D EMV smart-card chip with subtle specular lines. */
export function CardEmvChip3D({ shielded = false }: { shielded?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `chip_${uid}`;

  return (
    <Svg width={34} height={24} viewBox="0 0 34 24" accessible={false}>
      <Defs>
        <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor={shielded ? '#FFF2BE' : '#DCE3EE'} />
          <Stop offset="50%" stopColor={shielded ? '#E8C574' : '#9AA6B8'} />
          <Stop offset="100%" stopColor={shielded ? '#9D6D1F' : '#586475'} />
        </LinearGradient>
      </Defs>
      <Rect
        x={1}
        y={1}
        width={32}
        height={22}
        rx={5}
        fill={`url(#${gradId})`}
        stroke={shielded ? '#FFF1BB' : '#C8D1DF'}
        strokeOpacity={0.65}
        strokeWidth={1}
      />
      <Line x1={12} y1={1} x2={12} y2={23} stroke="#1B2230" strokeOpacity={0.45} strokeWidth={1} />
      <Line x1={22} y1={1} x2={22} y2={23} stroke="#1B2230" strokeOpacity={0.45} strokeWidth={1} />
      <Line x1={1} y1={8.5} x2={12} y2={8.5} stroke="#1B2230" strokeOpacity={0.45} strokeWidth={1} />
      <Line x1={22} y1={8.5} x2={33} y2={8.5} stroke="#1B2230" strokeOpacity={0.45} strokeWidth={1} />
      <Line x1={1} y1={15.5} x2={12} y2={15.5} stroke="#1B2230" strokeOpacity={0.45} strokeWidth={1} />
      <Line x1={22} y1={15.5} x2={33} y2={15.5} stroke="#1B2230" strokeOpacity={0.45} strokeWidth={1} />
    </Svg>
  );
}

/**
 * 3D beveled metallic allocation ring showing Spendable vs. Protected share.
 * Renders a smoothly sweeping gold arc over an extruded titanium bezel.
 */
export function VaultAllocationRing3D({
  spendableRatio,
  size = 66,
}: {
  spendableRatio: number;
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, spendableRatio));
  const pct = Math.round(clamped * 100);

  const r = 24;
  const circumference = 2 * Math.PI * r;
  const progress = useSharedValue(reduced ? clamped : 0);

  useEffect(() => {
    progress.value = reduced
      ? clamped
      : withTiming(clamped, { duration: 540, easing: Easing.out(Easing.cubic) });
    return () => cancelAnimation(progress);
  }, [clamped, progress, reduced]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  const goldId = `ringGold_${uid}`;
  const bezelId = `ringBezel_${uid}`;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 66 66">
        <Defs>
          <LinearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF2BE" />
            <Stop offset="50%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#B88028" />
          </LinearGradient>
          <LinearGradient id={bezelId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#384252" />
            <Stop offset="100%" stopColor="#171C25" />
          </LinearGradient>
        </Defs>
        {/* 3D extruded ring shadow */}
        <Circle cx={33} cy={35.5} r={r} fill="none" stroke="#000000" strokeOpacity={0.35} strokeWidth={7} />
        {/* Beveled titanium track */}
        <Circle cx={33} cy={33} r={r} fill="none" stroke={`url(#${bezelId})`} strokeWidth={6.5} />
        {/* Animated brushed gold spendable arc */}
        <G rotation={-90} origin="33, 33">
          <AnimatedCircle
            cx={33}
            cy={33}
            r={r}
            fill="none"
            stroke={`url(#${goldId})`}
            strokeWidth={6.5}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            animatedProps={animatedProps}
          />
        </G>
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={[typography.tab, { color: c.ink, fontVariant: ['tabular-nums'] }]}>
            {`${pct}%`}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** Smooth spring + fade transition wrapper when switching account filters or sort modes. */
export function AccountSectionTransition({
  transitionKey,
  children,
}: {
  transitionKey: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);
  const translateY = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = 0;
    translateY.value = 10;
    opacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
    translateY.value = withSpring(0, { damping: 18, stiffness: 250 });
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
    };
  }, [opacity, reduced, transitionKey, translateY]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Spring-animated feedback banner for shield/account status updates. */
export function AccountToastBanner({
  children,
  borderColor,
  backgroundColor,
}: {
  children: ReactNode;
  borderColor: string;
  backgroundColor: string;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(reduced ? 1 : 0.94);
  const opacity = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      scale.value = 1;
      opacity.value = 1;
      return;
    }
    scale.value = 0.94;
    opacity.value = 0;
    scale.value = withSpring(1, { damping: 15, stiffness: 260 });
    opacity.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
    return () => {
      cancelAnimation(scale);
      cancelAnimation(opacity);
    };
  }, [opacity, reduced, scale]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        {
          borderRadius: 14,
          padding: 12,
          backgroundColor,
          borderWidth: 1,
          borderColor,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}
