import { memo, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedProps,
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
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import {
  type BillItem,
  type BillsSummary,
  type BillUrgency,
  type StarterBillTemplate,
} from '../services/billsGoals';
import {
  getJarThemePalette,
  type LiquidJarItem,
  type LiquidJarsSummary,
} from '../services/liquidJars';
import { money } from '../services/summary';
import { palettes, radius, type, useColors } from '../theme/tokens';
import { LiquidJarCapsule3D } from './LiquidJars3D';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const EASE_OUT = Easing.out(Easing.cubic);
const SPRING_CRISP = { damping: 22, stiffness: 360, mass: 0.65 };

export type BillsGoalsMode = 'bills' | 'goals';

function urgencyColors(urgency: BillUrgency, isDark: boolean) {
  switch (urgency) {
    case 'overdue':
      return {
        primary: isDark ? '#FF958C' : '#AB302A',
        bright: '#FFC7C2',
        deep: '#7E241E',
      };
    case 'due_today':
    case 'due_soon':
      return {
        primary: isDark ? '#FFC56A' : '#844800',
        bright: '#FFE2B3',
        deep: '#7C4B10',
      };
    case 'paid':
      return {
        primary: isDark ? '#5FD8A8' : '#197954',
        bright: '#B8F6DC',
        deep: '#13573D',
      };
    case 'upcoming':
      return {
        primary: isDark ? '#E8C574' : '#765510',
        bright: '#FFF0C2',
        deep: '#664B14',
      };
  }
}

/**
 * Fast, crisp GPU entrance wrapper (<=180ms, max 90ms stagger) so screens feel instant.
 */
export const StaggeredEntrance = memo(function StaggeredEntrance({
  index,
  children,
}: {
  index: number;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    const delay = Math.min(index * 22, 90);
    progress.value = withDelay(delay, withTiming(1, { duration: 180, easing: EASE_OUT }));
  }, [index, progress, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 8 }],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
});

/**
 * Minimalist 2-way switcher with a smooth UI-thread sliding pill indicator.
 */
export const MinimalModeSwitcher = memo(function MinimalModeSwitcher({
  mode,
  billCount,
  goalCount,
  onChange,
}: {
  mode: BillsGoalsMode;
  billCount: number;
  goalCount: number;
  onChange: (next: BillsGoalsMode) => void;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);

  const slide = useSharedValue(mode === 'bills' ? 0 : 1);
  useEffect(() => {
    const target = mode === 'bills' ? 0 : 1;
    slide.value = reduced ? target : withSpring(target, SPRING_CRISP);
  }, [mode, reduced, slide]);

  const pillWidth = trackWidth > 8 ? (trackWidth - 8) / 2 : 0;
  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: slide.value * pillWidth }],
  }));

  const tabs: { id: BillsGoalsMode; label: string }[] = [
    { id: 'bills', label: billCount > 0 ? `Bills · ${billCount}` : 'Bills' },
    { id: 'goals', label: goalCount > 0 ? `Goals · ${goalCount}` : 'Goals' },
  ];

  return (
    <View
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (Math.abs(w - trackWidth) > 1) setTrackWidth(w);
      }}
      style={[
        styles.switcherTrack,
        {
          backgroundColor: c.canvas,
          borderColor: isDark ? 'rgba(132, 145, 162, 0.25)' : 'rgba(104, 112, 123, 0.20)',
        },
      ]}
    >
      {pillWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.switcherIndicator,
            {
              width: pillWidth,
              backgroundColor: c.metal,
              borderColor: isDark ? 'rgba(232, 197, 116, 0.45)' : 'rgba(118, 85, 16, 0.35)',
            },
            pillStyle,
          ]}
        />
      )}
      {tabs.map((tab) => {
        const selected = mode === tab.id;
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => {
              if (selected) return;
              void Haptics.selectionAsync().catch(() => {});
              onChange(tab.id);
            }}
            style={styles.switcherTab}
          >
            <Text
              style={[
                type.hint,
                {
                  color: selected ? c.champagne : c.secondary,
                  fontWeight: selected ? '700' : '500',
                },
              ]}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

/**
 * Hardware-rasterized 3D Brushed Gold Desk Calendar Vault for locked 60/120fps.
 */
export const BillsVaultCalendar3D = memo(function BillsVaultCalendar3D({
  completionRatio,
  overdueCount,
  dueSoonCount,
  allPaid,
  size = 116,
}: {
  completionRatio: number;
  overdueCount: number;
  dueSoonCount: number;
  allPaid: boolean;
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();

  const clamped = Math.max(0, Math.min(1, completionRatio));
  const ringR = 38;
  const circumference = 2 * Math.PI * ringR;

  const progress = useSharedValue(clamped);
  const sway = useSharedValue(0);
  const float = useSharedValue(0);

  useEffect(() => {
    progress.value = reduced ? clamped : withTiming(clamped, { duration: 260, easing: EASE_OUT });
  }, [clamped, progress, reduced]);

  useEffect(() => {
    if (reduced) {
      sway.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(6, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
        withTiming(-6, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
        withTiming(2, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(sway);
      cancelAnimation(float);
    };
  }, [float, reduced, sway]);

  const stageStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 700 },
      { translateY: float.value },
      { rotateY: `${sway.value}deg` },
      { rotateX: '5deg' },
    ],
  }));

  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  const ringStart =
    overdueCount > 0
      ? '#FFC7C2'
      : allPaid
        ? '#B8F6DC'
        : dueSoonCount > 0
          ? '#FFE2B3'
          : '#FFF0C2';
  const ringEnd =
    overdueCount > 0
      ? '#E85E55'
      : allPaid
        ? '#32B888'
        : dueSoonCount > 0
          ? '#F0A43B'
          : '#B88D33';

  const goldId = `bgGold_${uid}`;
  const faceId = `bgFace_${uid}`;
  const ringId = `bgRing_${uid}`;
  const plateId = `bgPlate_${uid}`;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={[{ width: size, height: size }, stageStyle]}
      accessible={false}
    >
      <Svg width={size} height={size} viewBox="0 0 116 116">
        <Defs>
          <LinearGradient id={goldId} x1="10%" y1="0%" x2="90%" y2="100%">
            <Stop offset="0%" stopColor="#FFF2C6" />
            <Stop offset="45%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#664B15" />
          </LinearGradient>
          <LinearGradient id={faceId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#263042" />
            <Stop offset="100%" stopColor="#0D1119" />
          </LinearGradient>
          <LinearGradient id={ringId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={ringStart} />
            <Stop offset="100%" stopColor={ringEnd} />
          </LinearGradient>
          <LinearGradient id={plateId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#313C4E" />
            <Stop offset="100%" stopColor="#141923" />
          </LinearGradient>
        </Defs>

        <Ellipse cx={58} cy={106} rx={36} ry={6} fill="#000000" fillOpacity={0.32} />
        <Circle cx={58} cy={59} r={47} fill="#3A2B0E" />
        <Circle cx={58} cy={56} r={47} fill={`url(#${goldId})`} />
        <Circle cx={58} cy={56} r={42} fill={`url(#${faceId})`} />

        <Circle cx={58} cy={56} r={ringR} stroke="#2E3746" strokeWidth={4} fill="none" />
        <G rotation={-90} origin="58, 56">
          <AnimatedCircle
            cx={58}
            cy={56}
            r={ringR}
            stroke={`url(#${ringId})`}
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray={circumference}
            animatedProps={arcProps}
            fill="none"
          />
        </G>

        <Rect x={37} y={38} width={42} height={38} rx={8} fill="#0A0E14" opacity={0.75} />
        <Rect
          x={37}
          y={36}
          width={42}
          height={37}
          rx={8}
          fill={`url(#${plateId})`}
          stroke={`url(#${goldId})`}
          strokeWidth={1.6}
        />
        <Path
          d="M38 44 C38 39.5 40.5 37 45 37 L71 37 C75.5 37 78 39.5 78 44 L78 47 L38 47 Z"
          fill={`url(#${goldId})`}
        />
        <Rect x={46} y={31.5} width={4.5} height={9.5} rx={2.2} fill="#FFF0C2" />
        <Rect x={65.5} y={31.5} width={4.5} height={9.5} rx={2.2} fill="#FFF0C2" />

        {allPaid ? (
          <Path
            d="M49 59 L55.5 65 L68 52.5"
            stroke="#5FD8A8"
            strokeWidth={3.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : (
          <SvgText x={58} y={64} textAnchor="middle" fontSize={18} fontWeight="700" fill="#FFF0C2">
            ₹
          </SvgText>
        )}

        <Path
          d="M28 28 Q58 14 88 28"
          stroke="#FFFFFF"
          strokeOpacity={0.26}
          strokeWidth={1.6}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
});

/**
 * Hardware-rasterized 3D Brushed Gold Savings Pedestal for Goals Hero Stage.
 */
const GoalsVaultPedestal3D = memo(function GoalsVaultPedestal3D({
  fillRatio,
  size = 116,
}: {
  fillRatio: number;
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, fillRatio));
  const sway = useSharedValue(0);
  const float = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      sway.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(6, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
        withTiming(-6, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 2300, easing: Easing.inOut(Easing.sin) }),
        withTiming(2, { duration: 2300, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(sway);
      cancelAnimation(float);
    };
  }, [float, reduced, sway]);

  const stageStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 700 },
      { translateY: float.value },
      { rotateY: `${sway.value}deg` },
      { rotateX: '5deg' },
    ],
  }));

  const capId = `gPedCap_${uid}`;
  const glassId = `gPedGlass_${uid}`;
  const liqId = `gPedLiq_${uid}`;

  const liquidHeight = Math.max(8, Math.round(52 * clamped));
  const liquidY = 82 - liquidHeight;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={[{ width: size, height: size }, stageStyle]}
      accessible={false}
    >
      <Svg width={size} height={size} viewBox="0 0 116 116">
        <Defs>
          <LinearGradient id={capId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#FFF0C2" />
            <Stop offset="50%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#6E5117" />
          </LinearGradient>
          <LinearGradient id={glassId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#324055" stopOpacity={0.85} />
            <Stop offset="100%" stopColor="#121822" stopOpacity={0.96} />
          </LinearGradient>
          <LinearGradient id={liqId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#F6DF9F" />
            <Stop offset="55%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#8F6D22" />
          </LinearGradient>
        </Defs>

        <Ellipse cx={58} cy={104} rx={34} ry={6} fill="#000000" fillOpacity={0.34} />
        <Ellipse cx={58} cy={92} rx={30} ry={7} fill={`url(#${capId})`} />
        <Ellipse cx={58} cy={90} rx={26} ry={5} fill="#18202C" />

        <Rect x={40} y={14} width={36} height={10} rx={5} fill={`url(#${capId})`} />
        <Rect
          x={30}
          y={25}
          width={56}
          height={64}
          rx={20}
          fill={`url(#${glassId})`}
          stroke={`url(#${capId})`}
          strokeWidth={2}
        />
        <Rect
          x={34}
          y={liquidY}
          width={48}
          height={liquidHeight}
          rx={14}
          fill={`url(#${liqId})`}
          opacity={0.9}
        />
        <Ellipse cx={58} cy={liquidY + 3} rx={21} ry={3.5} fill="#FFF2C6" opacity={0.75} />
        <Line
          x1={38}
          y1={34}
          x2={38}
          y2={78}
          stroke="#FFFFFF"
          strokeOpacity={0.32}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
});

/**
 * Memoized Minimalist Centered 4-Element Hero Stage.
 */
export const MinimalHeroStage3D = memo(function MinimalHeroStage3D({
  mode,
  bills,
  jars,
  capsuleX,
  capsuleY,
}: {
  mode: BillsGoalsMode;
  bills: BillsSummary;
  jars: LiquidJarsSummary;
  capsuleX: SharedValue<number>;
  capsuleY: SharedValue<number>;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();

  const tiltStyle = useAnimatedStyle(() => {
    if (reduced || mode !== 'goals') return {};
    return {
      transform: [
        { perspective: 900 },
        { rotateX: `${-capsuleY.value * 0.65}deg` },
        { rotateY: `${capsuleX.value * 0.65}deg` },
      ],
    };
  });

  const isBills = mode === 'bills';
  const eyebrow = isBills ? 'LEFT TO PAY' : 'SAVINGS JARS';
  const heroValue = isBills ? money(bills.unpaidPaise) : money(jars.totalSavedPaise);
  const subline = isBills
    ? bills.items.length === 0
      ? 'No bills due this month'
      : bills.unpaidCount === 0
        ? `All ${bills.items.length} bills paid`
        : `${bills.paidCount} of ${bills.items.length} paid · ${bills.headlineStatus}`
    : jars.totalCount === 0
      ? 'Set a target to start filling'
      : `${jars.overallPercent}% of ${money(jars.totalTargetPaise)}`;

  const accentColor = isBills
    ? bills.overdueCount > 0
      ? c.coral
      : bills.items.length > 0 && bills.unpaidCount === 0
        ? isDark
          ? '#5FD8A8'
          : '#197954'
        : c.secondary
    : c.champagne;

  return (
    <Animated.View style={[styles.heroStage, tiltStyle]}>
      <Text style={[type.tab, { color: c.secondary, letterSpacing: 1.4 }]}>{eyebrow}</Text>

      {isBills ? (
        <BillsVaultCalendar3D
          completionRatio={bills.completionRatio}
          overdueCount={bills.overdueCount}
          dueSoonCount={bills.dueSoonCount}
          allPaid={bills.items.length > 0 && bills.unpaidCount === 0}
          size={116}
        />
      ) : (
        <GoalsVaultPedestal3D fillRatio={jars.overallFillRatio} size={116} />
      )}

      <Text style={[type.amount, type.numeric, { color: c.ink, textAlign: 'center' }]}>
        {heroValue}
      </Text>
      <Text style={[type.hint, { color: accentColor, textAlign: 'center' }]}>{subline}</Text>
    </Animated.View>
  );
});

/**
 * Hardware-rasterized 3D Metallic Bill Seal Coin that spins 360° when marked paid.
 */
const BillSeal3D = memo(function BillSeal3D({
  dayOfMonth,
  urgency,
  flipTrigger,
}: {
  dayOfMonth: number;
  urgency: BillUrgency;
  flipTrigger: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const pal = urgencyColors(urgency, isDark);

  const spinY = useSharedValue(0);
  const pulse = useSharedValue(1);
  const prevTrigger = useRef(flipTrigger);

  useEffect(() => {
    if (flipTrigger === prevTrigger.current) return;
    prevTrigger.current = flipTrigger;
    if (reduced) return;
    spinY.value = 0;
    spinY.value = withTiming(360, { duration: 420, easing: EASE_OUT });
    pulse.value = withSequence(
      withSpring(1.14, { damping: 12, stiffness: 360 }),
      withSpring(1, SPRING_CRISP),
    );
  }, [flipTrigger, pulse, reduced, spinY]);

  const coinStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 480 }, { rotateY: `${spinY.value}deg` }, { scale: pulse.value }],
  }));

  const rimId = `sealRim_${uid}`;
  const coreId = `sealCore_${uid}`;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={[{ width: 46, height: 46 }, coinStyle]}
      accessible={false}
    >
      <Svg width={46} height={46} viewBox="0 0 56 56">
        <Defs>
          <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={pal.bright} />
            <Stop offset="50%" stopColor={pal.primary} />
            <Stop offset="100%" stopColor={pal.deep} />
          </LinearGradient>
          <LinearGradient id={coreId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#263042" />
            <Stop offset="100%" stopColor="#10151F" />
          </LinearGradient>
        </Defs>
        <Circle cx={28} cy={30} r={24} fill={pal.deep} />
        <Circle cx={28} cy={27} r={24} fill={`url(#${rimId})`} />
        <Circle cx={28} cy={27} r={20} fill={`url(#${coreId})`} />
        {urgency === 'paid' ? (
          <Path
            d="M20.5 27.5 L25.5 32.5 L36 22"
            stroke="#5FD8A8"
            strokeWidth={3.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : (
          <SvgText x={28} y={32} textAnchor="middle" fontSize={16} fontWeight="700" fill="#FFFFFF">
            {dayOfMonth}
          </SvgText>
        )}
      </Svg>
    </Animated.View>
  );
});

/**
 * Smooth GPU-animated disclosure tray for progressive-disclosure row actions.
 */
function AnimatedDisclosureTray({
  borderColor,
  children,
}: {
  borderColor: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const open = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    open.value = reduced ? 1 : withTiming(1, { duration: 170, easing: EASE_OUT });
  }, [open, reduced]);

  const trayStyle = useAnimatedStyle(() => ({
    opacity: open.value,
    transform: [{ translateY: (1 - open.value) * -6 }],
  }));

  return (
    <Animated.View style={[styles.disclosureTray, { borderTopColor: borderColor }, trayStyle]}>
      {children}
    </Animated.View>
  );
}

/**
 * Memoized Minimalist Bill Row — One obvious action ("Pay").
 */
export const MinimalBillRow = memo(function MinimalBillRow({
  item,
  canPay,
  updatingReminder,
  onMarkPaid,
  onToggleReminder,
  onEdit,
}: {
  item: BillItem;
  canPay: boolean;
  updatingReminder: boolean;
  onMarkPaid: (item: BillItem) => void;
  onToggleReminder: (item: BillItem) => void;
  onEdit: (id: string) => void;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const pal = urgencyColors(item.urgency, isDark);
  const [flipCount, setFlipCount] = useState(0);
  const [expanded, setExpanded] = useState(false);

  return (
    <View
      style={[
        styles.minimalRowCard,
        {
          backgroundColor: c.metal,
          borderColor: isDark ? 'rgba(132, 145, 162, 0.22)' : 'rgba(104, 112, 123, 0.16)',
        },
      ]}
    >
      <View style={styles.minimalRowMain}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.title} details`}
          onPress={() => {
            void Haptics.selectionAsync().catch(() => {});
            setExpanded((prev) => !prev);
          }}
          style={styles.minimalRowInfoTap}
        >
          <BillSeal3D
            dayOfMonth={item.dayOfMonth}
            urgency={item.urgency}
            flipTrigger={flipCount}
          />
          <View style={styles.minimalRowText}>
            <Text style={[type.body, { color: c.ink, fontWeight: '600' }]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text
              style={[
                type.hint,
                { color: item.urgency === 'overdue' ? pal.primary : c.secondary },
              ]}
              numberOfLines={1}
            >
              {item.dueLabel} · {money(item.amountPaise)}
            </Text>
          </View>
        </Pressable>

        {item.isPaid ? (
          <View style={styles.paidLabelWrap}>
            <Text style={[type.hint, { color: pal.primary, fontWeight: '700' }]}>Paid ✓</Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Mark ${item.title} paid`}
            disabled={!canPay}
            onPress={() => {
              setFlipCount((n) => n + 1);
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
                () => {},
              );
              onMarkPaid(item);
            }}
            style={({ pressed }) => [
              styles.singleActionPill,
              {
                backgroundColor: c.champagne,
                opacity: !canPay ? 0.45 : 1,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Text
              style={[
                type.hint,
                { fontWeight: '700', color: isDark ? '#14110B' : '#FFFFFF' },
              ]}
            >
              Pay
            </Text>
          </Pressable>
        )}
      </View>

      {expanded && (
        <AnimatedDisclosureTray
          borderColor={isDark ? 'rgba(132, 145, 162, 0.16)' : 'rgba(104, 112, 123, 0.14)'}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              item.hasReminder ? `Stop reminder for ${item.title}` : `Remind me for ${item.title}`
            }
            disabled={updatingReminder}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onToggleReminder(item);
            }}
            style={styles.quietActionBtn}
          >
            <Text
              style={[
                type.hint,
                { color: item.hasReminder ? c.champagne : c.secondary, fontWeight: '600' },
              ]}
            >
              {item.hasReminder ? 'Reminder on' : 'Set reminder'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Edit ${item.title}`}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onEdit(item.id);
            }}
            style={styles.quietActionBtn}
          >
            <Text style={[type.hint, { color: c.ink, fontWeight: '600' }]}>Edit bill</Text>
          </Pressable>
        </AnimatedDisclosureTray>
      )}
    </View>
  );
});

/**
 * Memoized Minimalist Goal Row — Live 3D liquid jar + hair-thin fill bar + ONE quick-pour pill.
 */
export const MinimalGoalRow = memo(function MinimalGoalRow({
  jar,
  liquidTiltDeg,
  capsuleX,
  capsuleY,
  onQuickPour,
  onEdit,
  onOpenStage,
}: {
  jar: LiquidJarItem;
  liquidTiltDeg: SharedValue<number>;
  capsuleX: SharedValue<number>;
  capsuleY: SharedValue<number>;
  onQuickPour: (jar: LiquidJarItem, deltaPaise: number) => void;
  onEdit: (id: string) => void;
  onOpenStage: () => void;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const theme = getJarThemePalette(jar.theme);
  const liquidColors = isDark ? theme.dark : theme.light;
  const [expanded, setExpanded] = useState(false);

  const barProgress = useSharedValue(jar.fillRatio);
  useEffect(() => {
    barProgress.value = reduced
      ? jar.fillRatio
      : withTiming(jar.fillRatio, { duration: 240, easing: EASE_OUT });
  }, [barProgress, jar.fillRatio, reduced]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.round(barProgress.value * 100)}%` as `${number}%`,
  }));

  const primaryPour = jar.quickTopUpPaise[0] ?? 50_000;

  return (
    <View
      style={[
        styles.minimalRowCard,
        {
          backgroundColor: c.metal,
          borderColor: isDark ? 'rgba(132, 145, 162, 0.22)' : 'rgba(104, 112, 123, 0.16)',
        },
      ]}
    >
      <View style={styles.minimalRowMain}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${jar.title} details`}
          onPress={() => {
            void Haptics.selectionAsync().catch(() => {});
            setExpanded((prev) => !prev);
          }}
          style={styles.minimalRowInfoTap}
        >
          <LiquidJarCapsule3D
            size="compact"
            item={jar}
            liquidTiltDeg={liquidTiltDeg}
            capsuleX={capsuleX}
            capsuleY={capsuleY}
          />
          <View style={styles.minimalRowText}>
            <Text style={[type.body, { color: c.ink, fontWeight: '600' }]} numberOfLines={1}>
              {jar.title}
            </Text>
            <View style={[styles.hairlineTrack, { backgroundColor: c.canvas }]}>
              <Animated.View
                style={[styles.hairlineFill, { backgroundColor: liquidColors.body }, barStyle]}
              />
            </View>
            <Text style={[type.hint, { color: c.secondary }]} numberOfLines={1}>
              {money(jar.savedPaise)} / {money(jar.targetPaise)} · {jar.percent}%
              {jar.linkedAccountName ? ` · ${jar.linkedAccountName}` : ''}
            </Text>
          </View>
        </Pressable>

        {jar.status === 'funded' ? (
          <View style={styles.paidLabelWrap}>
            <Text
              style={[
                type.hint,
                { color: isDark ? '#5FD8A8' : '#197954', fontWeight: '700' },
              ]}
            >
              Met ✓
            </Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add ${money(primaryPour)} to ${jar.title}`}
            onPress={() => onQuickPour(jar, primaryPour)}
            style={({ pressed }) => [
              styles.singleActionPill,
              {
                backgroundColor: isDark
                  ? 'rgba(232, 197, 116, 0.16)'
                  : 'rgba(118, 85, 16, 0.12)',
                borderColor: c.champagne,
                borderWidth: 1,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Text style={[type.hint, type.numeric, { color: c.champagne, fontWeight: '700' }]}>
              +{money(primaryPour)}
            </Text>
          </Pressable>
        )}
      </View>

      {expanded && (
        <AnimatedDisclosureTray
          borderColor={isDark ? 'rgba(132, 145, 162, 0.16)' : 'rgba(104, 112, 123, 0.14)'}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Inspect ${jar.title} in 3D`}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onOpenStage();
            }}
            style={styles.quietActionBtn}
          >
            <Text style={[type.hint, { color: c.champagne, fontWeight: '600' }]}>
              Open 3D jar →
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Edit ${jar.title}`}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onEdit(jar.id);
            }}
            style={styles.quietActionBtn}
          >
            <Text style={[type.hint, { color: c.ink, fontWeight: '600' }]}>Edit jar</Text>
          </Pressable>
        </AnimatedDisclosureTray>
      )}
    </View>
  );
});

/**
 * Hardware-rasterized Minimalist Empty Bills State.
 */
export const BillsEmptyMinimal3D = memo(function BillsEmptyMinimal3D({
  onStarter,
  onCustom,
}: {
  onStarter: (template: StarterBillTemplate) => void;
  onCustom: () => void;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const float = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      float.value = 0;
      return;
    }
    float.value = withRepeat(
      withSequence(
        withTiming(-3.5, { duration: 2200, easing: Easing.inOut(Easing.sin) }),
        withTiming(2, { duration: 2200, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    return () => cancelAnimation(float);
  }, [float, reduced]);

  const modelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: float.value }],
  }));

  const envId = `envGold_${uid}`;
  const bodyId = `envBody_${uid}`;

  return (
    <View style={styles.emptyStage}>
      <Animated.View
        renderToHardwareTextureAndroid
        shouldRasterizeIOS
        style={modelStyle}
        accessible={false}
      >
        <Svg width={104} height={88} viewBox="0 0 96 80">
          <Defs>
            <LinearGradient id={envId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FFF0C2" />
              <Stop offset="50%" stopColor="#E8C574" />
              <Stop offset="100%" stopColor="#705218" />
            </LinearGradient>
            <LinearGradient id={bodyId} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#2A3446" />
              <Stop offset="100%" stopColor="#141923" />
            </LinearGradient>
          </Defs>
          <Ellipse cx={48} cy={72} rx={30} ry={5} fill="#000" fillOpacity={0.3} />
          <Rect x={14} y={20} width={68} height={44} rx={10} fill="#0A0E14" />
          <Rect
            x={14}
            y={17}
            width={68}
            height={44}
            rx={10}
            fill={`url(#${bodyId})`}
            stroke={`url(#${envId})`}
            strokeWidth={1.8}
          />
          <Polygon
            points="16,20 48,43 80,20"
            fill="#1F2736"
            stroke={`url(#${envId})`}
            strokeWidth={1.4}
          />
          <Circle cx={48} cy={42} r={10} fill={`url(#${envId})`} />
          <SvgText x={48} y={46} textAnchor="middle" fontSize={11} fontWeight="700" fill="#1C1508">
            ₹
          </SvgText>
        </Svg>
      </Animated.View>

      <Text accessibilityRole="header" style={[type.section, { color: c.ink, textAlign: 'center' }]}>
        No recurring bills yet
      </Text>
      <Text style={[type.hint, { color: c.secondary, textAlign: 'center', maxWidth: 260 }]}>
        Track rent, Wi-Fi, or subscriptions in one calm place.
      </Text>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          onStarter('rent');
        }}
        style={({ pressed }) => [
          styles.primaryStageCta,
          {
            backgroundColor: c.champagne,
            transform: [{ scale: pressed ? 0.97 : 1 }],
          },
        ]}
      >
        <Text
          style={[
            type.body,
            { fontWeight: '700', color: isDark ? '#14110B' : '#FFFFFF' },
          ]}
        >
          Add House Rent
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          onCustom();
        }}
        style={styles.quietLink}
      >
        <Text style={[type.hint, { color: c.champagne, fontWeight: '600' }]}>Custom bill →</Text>
      </Pressable>
    </View>
  );
});

/**
 * Hardware-rasterized Minimalist Empty Goals State.
 */
export const GoalsEmptyMinimal3D = memo(function GoalsEmptyMinimal3D({
  onStarter,
  onCustom,
}: {
  onStarter: (template: 'emergency' | 'gadget') => void;
  onCustom: () => void;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;

  return (
    <View style={styles.emptyStage}>
      <GoalsVaultPedestal3D fillRatio={0.35} size={112} />

      <Text accessibilityRole="header" style={[type.section, { color: c.ink, textAlign: 'center' }]}>
        No savings jars yet
      </Text>
      <Text style={[type.hint, { color: c.secondary, textAlign: 'center', maxWidth: 260 }]}>
        Start with an emergency fund and pour in whenever you save.
      </Text>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          onStarter('emergency');
        }}
        style={({ pressed }) => [
          styles.primaryStageCta,
          {
            backgroundColor: c.champagne,
            transform: [{ scale: pressed ? 0.97 : 1 }],
          },
        ]}
      >
        <Text
          style={[
            type.body,
            { fontWeight: '700', color: isDark ? '#14110B' : '#FFFFFF' },
          ]}
        >
          Start Emergency Fund
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          onCustom();
        }}
        style={styles.quietLink}
      >
        <Text style={[type.hint, { color: c.champagne, fontWeight: '600' }]}>Custom jar →</Text>
      </Pressable>
    </View>
  );
});

/**
 * Crisp animated confirmation toast banner.
 */
export const ActionToastBanner = memo(function ActionToastBanner({
  message,
}: {
  message: string;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!message) {
      progress.value = 0;
      return;
    }
    progress.value = reduced ? 1 : withTiming(1, { duration: 160, easing: EASE_OUT });
  }, [message, progress, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 6 }],
  }));

  if (!message) return null;

  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.toastBanner,
        {
          backgroundColor: isDark ? 'rgba(232, 197, 116, 0.14)' : 'rgba(118, 85, 16, 0.10)',
          borderColor: c.champagne,
        },
        animStyle,
      ]}
    >
      <Text style={[type.hint, { color: c.champagne, fontWeight: '600', textAlign: 'center' }]}>
        {message}
      </Text>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  switcherTrack: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    position: 'relative',
  },
  switcherIndicator: {
    position: 'absolute',
    top: 4,
    left: 4,
    bottom: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  switcherTab: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  heroStage: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  minimalRowCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  minimalRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    gap: 12,
  },
  minimalRowInfoTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  minimalRowText: {
    flex: 1,
    gap: 4,
  },
  hairlineTrack: {
    height: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  hairlineFill: {
    height: '100%',
    borderRadius: 999,
  },
  singleActionPill: {
    minHeight: 48,
    minWidth: 68,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paidLabelWrap: {
    minHeight: 48,
    minWidth: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  disclosureTray: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingHorizontal: 14,
  },
  quietActionBtn: {
    minHeight: 48,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  emptyStage: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 12,
  },
  primaryStageCta: {
    minHeight: 50,
    minWidth: 210,
    paddingHorizontal: 24,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  quietLink: {
    minHeight: 48,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastBanner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
});
