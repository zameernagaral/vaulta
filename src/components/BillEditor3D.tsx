import { memo, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import {
  BILL_QUICK_TEMPLATES,
  describeNextDueDate,
  formatOrdinalDay,
  type BillEmblemId,
  type BillQuickTemplate,
} from '../services/billsGoals';
import { palettes, type, useColors } from '../theme/tokens';

const EASE_OUT = Easing.out(Easing.quad);
const SPRING_SNAP = { damping: 24, stiffness: 440, mass: 0.55 };
const SPRING_TACTILE = { damping: 16, stiffness: 360, mass: 0.6 };

// Hick's Law: strictly 3 starter choices & 4 quick due days visible by default
const MINIMAL_STARTER_IDS = new Set(['rent', 'wifi', 'mobile']);
const MINIMAL_STARTERS = BILL_QUICK_TEMPLATES.filter((t) => MINIMAL_STARTER_IDS.has(t.id));
const QUICK_DAYS = [1, 5, 10, 15] as const;
const ALL_MONTH_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/**
 * Subtle, fast GPU entrance wrapper (<=180ms).
 */
export const MinimalFadeIn = memo(function MinimalFadeIn({
  index = 0,
  children,
}: {
  index?: number;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(
      Math.min(index * 16, 48),
      withTiming(1, { duration: 120, easing: EASE_OUT }),
    );
  }, [index, progress, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: 0.92 + progress.value * 0.08,
    transform: [{ translateY: (1 - progress.value) * 5 }],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
});

/**
 * Vector glyph for each bill emblem inside a centered 24x24 viewBox.
 */
function BillEmblemGlyph({ emblem, stroke }: { emblem: BillEmblemId; stroke: string }) {
  switch (emblem) {
    case 'home':
      return (
        <G stroke={stroke} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Path d="M-9 1 L0 -8 L9 1" />
          <Path d="M-6 -1.5 L-6 8 L6 8 L6 -1.5" />
          <Rect x={-2} y={2.5} width={4} height={5.5} rx={0.8} />
        </G>
      );
    case 'wifi':
      return (
        <G stroke={stroke} strokeWidth={2} strokeLinecap="round" fill="none">
          <Path d="M-9 -2 A13 13 0 0 1 9 -2" />
          <Path d="M-6 2 A8.5 8.5 0 0 1 6 2" />
          <Path d="M-3 5.5 A4.5 4.5 0 0 1 3 5.5" />
          <Circle cx={0} cy={8.5} r={1.3} fill={stroke} stroke="none" />
        </G>
      );
    case 'bolt':
      return (
        <Polygon
          points="1,-9 -7,1 -1,1 -2,9 7,-1 1,-1"
          fill={stroke}
          stroke={stroke}
          strokeWidth={1}
          strokeLinejoin="round"
        />
      );
    case 'phone':
      return (
        <G stroke={stroke} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Rect x={-5.5} y={-9} width={11} height={18} rx={2.5} />
          <Line x1={-2} y1={-6} x2={2} y2={-6} />
          <Circle cx={0} cy={6} r={1} fill={stroke} stroke="none" />
        </G>
      );
    case 'play':
      return (
        <G>
          <Circle cx={0} cy={0} r={9} stroke={stroke} strokeWidth={1.8} fill="none" />
          <Polygon points="-2.5,-4.5 5,0 -2.5,4.5" fill={stroke} />
        </G>
      );
    case 'dumbbell':
      return (
        <G stroke={stroke} strokeWidth={2} strokeLinecap="round" fill="none">
          <Line x1={-6} y1={0} x2={6} y2={0} />
          <Rect x={-9} y={-5} width={3} height={10} rx={1.2} fill={stroke} />
          <Rect x={6} y={-5} width={3} height={10} rx={1.2} fill={stroke} />
        </G>
      );
    case 'card':
      return (
        <G stroke={stroke} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Rect x={-9} y={-6.5} width={18} height={13} rx={2.5} />
          <Line x1={-9} y1={-1.5} x2={9} y2={-1.5} />
          <Line x1={-5.5} y1={3} x2={-1} y2={3} />
        </G>
      );
    case 'receipt':
    default:
      return (
        <G stroke={stroke} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Path d="M-6.5 -8.5 L6.5 -8.5 L6.5 8.5 L4 6.5 L1.5 8.5 L0 6.5 L-1.5 8.5 L-4 6.5 L-6.5 8.5 Z" />
          <Line x1={-3.5} y1={-3.5} x2={3.5} y2={-3.5} />
          <Line x1={-3.5} y1={0.5} x2={3.5} y2={0.5} />
          <Line x1={-3.5} y1={4} x2={1} y2={4} />
        </G>
      );
  }
}

/**
 * 3D Isometric Desk Calendar Block SVG that spring-flips whenever the due day changes.
 */
const CalendarCube3D = memo(function CalendarCube3D({
  day,
  urgent,
  size = 76,
}: {
  day: number;
  urgent: boolean;
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const prevDay = useRef(day);
  const flip = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(() => {
    if (prevDay.current === day) return;
    prevDay.current = day;
    if (reduced) return;
    flip.value = withSequence(
      withTiming(-20, { duration: 65, easing: EASE_OUT }),
      withSpring(0, SPRING_TACTILE),
    );
    pop.value = withSequence(
      withTiming(1.08, { duration: 65, easing: EASE_OUT }),
      withSpring(1, SPRING_TACTILE),
    );
  }, [day, flip, pop, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 600 },
      { rotateX: `${flip.value}deg` },
      { scale: pop.value },
    ],
  }));

  const safeDay = Math.max(1, Math.min(31, Math.trunc(Number.isFinite(day) ? day : 1)));
  const dayText = String(safeDay).padStart(2, '0');
  const headerTop = urgent ? '#FF958C' : '#F6DC97';
  const headerBot = urgent ? '#B83C34' : '#B98C32';

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={animStyle}
    >
      <Svg width={size} height={size} viewBox="0 0 96 96">
        <Defs>
          <LinearGradient id={`calFace_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#262E3D" />
            <Stop offset="1" stopColor="#121721" />
          </LinearGradient>
          <LinearGradient id={`calSide_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#3B4557" />
            <Stop offset="1" stopColor="#0D1118" />
          </LinearGradient>
          <LinearGradient id={`calBottom_${uid}`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#8E6C27" />
            <Stop offset="0.5" stopColor="#E8C574" />
            <Stop offset="1" stopColor="#5C4415" />
          </LinearGradient>
          <LinearGradient id={`calHeader_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={headerTop} />
            <Stop offset="1" stopColor={headerBot} />
          </LinearGradient>
          <LinearGradient id={`calRing_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFF5D6" />
            <Stop offset="1" stopColor="#9B772C" />
          </LinearGradient>
        </Defs>

        <Ellipse cx={50} cy={87} rx={30} ry={6} fill="#000000" opacity={0.3} />
        <Polygon points="76,22 85,29 85,78 76,72" fill={`url(#calSide_${uid})`} />
        <Polygon points="15,72 76,72 85,78 24,78" fill={`url(#calBottom_${uid})`} />
        <Rect
          x={15}
          y={20}
          width={61}
          height={54}
          rx={10}
          fill={`url(#calFace_${uid})`}
          stroke="#E8C574"
          strokeOpacity={0.4}
          strokeWidth={1.2}
        />
        <Path
          d="M15 30 Q15 20 25 20 L66 20 Q76 20 76 30 L76 37 L15 37 Z"
          fill={`url(#calHeader_${uid})`}
        />
        <Line
          x1={22}
          y1={23}
          x2={69}
          y2={23}
          stroke="#FFFFFF"
          strokeOpacity={0.45}
          strokeWidth={1.4}
          strokeLinecap="round"
        />
        <Rect x={28} y={11} width={6} height={15} rx={3} fill={`url(#calRing_${uid})`} />
        <Rect x={57} y={11} width={6} height={15} rx={3} fill={`url(#calRing_${uid})`} />
        <SvgText
          x={45.5}
          y={33.5}
          fill="#181B21"
          fontSize={7.5}
          fontWeight="800"
          letterSpacing={1.1}
          textAnchor="middle"
        >
          DUE
        </SvgText>
        <SvgText
          x={45.5}
          y={63}
          fill="#F7F8FA"
          fontSize={27}
          fontWeight="800"
          textAnchor="middle"
        >
          {dayText}
        </SvgText>
      </Svg>
    </Animated.View>
  );
});

/**
 * 3D Beveled Bill Emblem Medallion + Subtle Dynamic Coin Stack.
 */
const BillMedallion3D = memo(function BillMedallion3D({
  emblem,
  coinTier,
  size = 76,
}: {
  emblem: BillEmblemId;
  coinTier: 1 | 2 | 3;
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <View renderToHardwareTextureAndroid shouldRasterizeIOS>
      <Svg width={size} height={size} viewBox="0 0 84 84">
      <Defs>
        <LinearGradient id={`medRim_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFF2C6" />
          <Stop offset="0.5" stopColor="#E8C574" />
          <Stop offset="1" stopColor="#7C5A18" />
        </LinearGradient>
        <LinearGradient id={`medCore_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#2A3343" />
          <Stop offset="1" stopColor="#121620" />
        </LinearGradient>
        <LinearGradient id={`coinTop_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFF4CC" />
          <Stop offset="1" stopColor="#D7AD4F" />
        </LinearGradient>
        <LinearGradient id={`coinEdge_${uid}`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#86621C" />
          <Stop offset="0.5" stopColor="#F0CF82" />
          <Stop offset="1" stopColor="#6D4F15" />
        </LinearGradient>
      </Defs>

      <Ellipse cx={38} cy={74} rx={24} ry={5} fill="#000000" opacity={0.28} />
      <Circle cx={40} cy={43} r={27} fill="#6B4F16" />
      <Circle cx={38} cy={40} r={27} fill={`url(#medRim_${uid})`} />
      <Circle cx={38} cy={40} r={23} fill={`url(#medCore_${uid})`} />
      <Circle
        cx={38}
        cy={40}
        r={19}
        stroke="#E8C574"
        strokeOpacity={0.26}
        strokeWidth={1}
        strokeDasharray="3 3"
        fill="none"
      />
      <G transform="translate(38, 40)">
        <BillEmblemGlyph emblem={emblem} stroke="#F6DC97" />
      </G>

      {Array.from({ length: coinTier }, (_, idx) => {
        const cy = 66 - idx * 6.5;
        return (
          <G key={idx}>
            <Path
              d={`M54 ${cy} L54 ${cy + 4.5} A11 4.2 0 0 0 76 ${cy + 4.5} L76 ${cy} Z`}
              fill={`url(#coinEdge_${uid})`}
            />
            <Ellipse cx={65} cy={cy} rx={11} ry={4.2} fill={`url(#coinTop_${uid})`} />
          </G>
        );
      })}
      </Svg>
    </View>
  );
});

/**
 * Serene, borderless 3D Hero Stage + Centered Hero Amount Composer.
 * Keeps the user's eye on ONE sculpted 3D moment and ONE clean number.
 */
export const BillHeroStage3D = memo(function BillHeroStage3D({
  emblem,
  amountText,
  amountPaise,
  dayOfMonth,
  pulseKey,
  onChangeAmount,
}: {
  emblem: BillEmblemId;
  amountText: string;
  amountPaise: number;
  dayOfMonth: number;
  pulseKey: number;
  onChangeAmount: (value: string) => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();

  const sway = useSharedValue(0);
  const floatY = useSharedValue(0);
  const tapTiltX = useSharedValue(0);
  const tapTiltY = useSharedValue(0);
  const pulse = useSharedValue(1);

  const due = describeNextDueDate(dayOfMonth);
  const isUrgent = due.daysAway <= 3;
  const coinTier: 1 | 2 | 3 = amountPaise >= 500_000 ? 3 : amountPaise >= 100_000 ? 2 : 1;

  useEffect(() => {
    if (reduced) {
      sway.value = 0;
      floatY.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(5, { duration: 3000, easing: Easing.inOut(Easing.sin) }),
        withTiming(-5, { duration: 3000, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    floatY.value = withRepeat(
      withSequence(
        withTiming(-3.5, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
        withTiming(2.5, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(sway);
      cancelAnimation(floatY);
    };
  }, [floatY, reduced, sway]);

  const prevPulse = useRef(pulseKey);
  useEffect(() => {
    if (prevPulse.current === pulseKey) return;
    prevPulse.current = pulseKey;
    if (reduced) return;
    pulse.value = withSequence(
      withTiming(1.05, { duration: 75, easing: EASE_OUT }),
      withSpring(1, SPRING_SNAP),
    );
  }, [pulse, pulseKey, reduced]);

  const stageStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 850 },
      { translateY: floatY.value },
      { rotateY: `${sway.value + tapTiltY.value}deg` },
      { rotateX: `${tapTiltX.value}deg` },
      { scale: pulse.value },
    ],
  }));

  const handleTapStage = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (reduced) return;
    tapTiltX.value = withSequence(
      withTiming(-7, { duration: 70 }),
      withSpring(0, SPRING_TACTILE),
    );
    tapTiltY.value = withSequence(
      withTiming(8, { duration: 75 }),
      withSpring(0, SPRING_TACTILE),
    );
  };

  return (
    <View style={styles.heroWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="3D bill preview"
        onPress={handleTapStage}
      >
        <Animated.View
          renderToHardwareTextureAndroid
          shouldRasterizeIOS
          style={[styles.totemRow, stageStyle]}
        >
          <BillMedallion3D emblem={emblem} coinTier={coinTier} size={76} />
          <CalendarCube3D day={due.day} urgent={isUrgent} size={76} />
        </Animated.View>
      </Pressable>

      {/* Centered Minimal Hero Amount Input */}
      <View style={styles.amountInputRow}>
        <Text style={[styles.rupeePrefix, { color: c.champagne }]}>₹</Text>
        <TextInput
          accessibilityLabel="Monthly amount (₹)"
          placeholder="0"
          placeholderTextColor={c.edge}
          value={amountText}
          keyboardType="decimal-pad"
          onChangeText={onChangeAmount}
          style={[styles.heroAmountInput, { color: c.ink }]}
        />
      </View>

      <Text style={[type.tab, { color: c.secondary }]}>
        {`Every ${due.ordinal} · ${due.shortLabel}`}
      </Text>
    </View>
  );
});

/**
 * Hick's Law: Strictly 3 calm 1-tap starter pills (Rent, Wi-Fi, Mobile).
 */
export const MinimalQuickStarters = memo(function MinimalQuickStarters({
  selectedId,
  onSelect,
}: {
  selectedId: string | null;
  onSelect: (template: BillQuickTemplate) => void;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;

  return (
    <View style={styles.starterRow}>
      {MINIMAL_STARTERS.map((tpl) => {
        const active = selectedId === tpl.id;
        return (
          <Pressable
            key={tpl.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`Template ${tpl.title}`}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onSelect(tpl);
            }}
            style={[
              styles.starterPill,
              {
                backgroundColor: active ? c.metal : 'transparent',
                borderColor: active
                  ? c.champagne
                  : isDark
                    ? 'rgba(132, 145, 162, 0.28)'
                    : 'rgba(104, 112, 123, 0.22)',
              },
            ]}
          >
            <Svg width={16} height={16} viewBox="-12 -12 24 24">
              <BillEmblemGlyph
                emblem={tpl.emblem}
                stroke={active ? c.champagne : c.secondary}
              />
            </Svg>
            <Text
              style={[
                type.hint,
                { color: active ? c.champagne : c.ink, fontWeight: active ? '700' : '500' },
              ]}
            >
              {tpl.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

/**
 * Hick's Law Due Day Picker: 4 quick choices (1st, 5th, 10th, 15th) + 1 "Any" button
 * that smoothly reveals the full 1-31 grid only when needed.
 */
export const MinimalDueDayPicker = memo(function MinimalDueDayPicker({
  day,
  onChangeDay,
}: {
  day: number;
  onChangeDay: (nextDay: number) => void;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const [calendarOpen, setCalendarOpen] = useState(false);

  const safeDay = Math.max(1, Math.min(31, Math.trunc(Number.isFinite(day) ? day : 1)));
  const isCustomDay = !(QUICK_DAYS as readonly number[]).includes(safeDay);

  const drawerProgress = useSharedValue(0);
  useEffect(() => {
    const target = calendarOpen ? 1 : 0;
    drawerProgress.value = reduced
      ? target
      : withTiming(target, { duration: 120, easing: EASE_OUT });
  }, [calendarOpen, drawerProgress, reduced]);

  const drawerStyle = useAnimatedStyle(() => ({
    opacity: 0.88 + drawerProgress.value * 0.12,
    transform: [
      { translateY: (1 - drawerProgress.value) * -6 },
      { scale: 0.98 + drawerProgress.value * 0.02 },
    ],
  }));

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.rowHeader}>
        <Text style={[type.tab, { color: c.secondary, letterSpacing: 0.4 }]}>DUE DAY</Text>
        <Text style={[type.tab, { color: c.champagne }]}>
          {`Every ${formatOrdinalDay(safeDay)}`}
        </Text>
      </View>

      <View style={styles.dueRow}>
        {QUICK_DAYS.map((d) => {
          const active = safeDay === d;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Due on ${formatOrdinalDay(d)}`}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                onChangeDay(d);
                setCalendarOpen(false);
              }}
              style={[
                styles.duePill,
                {
                  backgroundColor: active ? c.champagne : c.metal,
                  borderColor: active
                    ? c.champagne
                    : isDark
                      ? 'rgba(132, 145, 162, 0.24)'
                      : 'rgba(104, 112, 123, 0.20)',
                },
              ]}
            >
              <Text
                style={[
                  type.hint,
                  { color: active ? c.canvas : c.ink, fontWeight: active ? '700' : '500' },
                ]}
              >
                {formatOrdinalDay(d)}
              </Text>
            </Pressable>
          );
        })}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: calendarOpen, selected: isCustomDay }}
          accessibilityLabel={calendarOpen ? 'Hide day calendar' : 'Pick any day'}
          onPress={() => {
            void Haptics.selectionAsync().catch(() => {});
            setCalendarOpen((prev) => !prev);
          }}
          style={[
            styles.duePill,
            {
              backgroundColor: isCustomDay || calendarOpen ? c.metal : 'transparent',
              borderColor:
                isCustomDay || calendarOpen
                  ? c.champagne
                  : isDark
                    ? 'rgba(132, 145, 162, 0.24)'
                    : 'rgba(104, 112, 123, 0.20)',
            },
          ]}
        >
          <Text
            style={[
              type.hint,
              {
                color: isCustomDay || calendarOpen ? c.champagne : c.secondary,
                fontWeight: '600',
              },
            ]}
          >
            {isCustomDay ? formatOrdinalDay(safeDay) : 'Any'}
          </Text>
        </Pressable>
      </View>

      {calendarOpen && (
        <Animated.View style={[styles.calendarGrid, drawerStyle]}>
          {ALL_MONTH_DAYS.map((d) => {
            const active = safeDay === d;
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Day ${d}`}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  onChangeDay(d);
                  setCalendarOpen(false);
                }}
                style={[
                  styles.calendarCell,
                  {
                    backgroundColor: active ? c.champagne : c.metal,
                    borderColor: active
                      ? c.champagne
                      : isDark
                        ? 'rgba(132, 145, 162, 0.18)'
                        : 'rgba(104, 112, 123, 0.16)',
                  },
                ]}
              >
                <Text
                  style={[
                    type.hint,
                    {
                      color: active ? c.canvas : c.ink,
                      fontWeight: active ? '700' : '500',
                      fontVariant: ['tabular-nums'],
                    },
                  ]}
                >
                  {d}
                </Text>
              </Pressable>
            );
          })}
        </Animated.View>
      )}
    </View>
  );
});

/**
 * Progressive Disclosure Details Drawer:
 * Shows a calm 1-line summary (`Account · Category · Alert`) by default.
 * Tapping smoothly reveals Reminder toggle (with 3D ringing bell), Account, and Category.
 */
export const MinimalDetailsDrawer = memo(function MinimalDetailsDrawer({
  accountName,
  categoryName,
  ordinalDay,
  reminderEnabled,
  onToggleReminder,
  accounts,
  selectedAccountId,
  onSelectAccount,
  categories,
  selectedCategoryId,
  onSelectCategory,
}: {
  accountName: string;
  categoryName: string;
  ordinalDay: string;
  reminderEnabled: boolean;
  onToggleReminder: (next: boolean) => void;
  accounts: readonly { id: string; name: string }[];
  selectedAccountId: string;
  onSelectAccount: (id: string) => void;
  categories: readonly { id: string; name: string }[];
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [open, setOpen] = useState(false);

  const thumbX = useSharedValue(reminderEnabled ? 20 : 0);
  const bellSwing = useSharedValue(0);
  const expand = useSharedValue(0);

  useEffect(() => {
    expand.value = reduced
      ? open
        ? 1
        : 0
      : withTiming(open ? 1 : 0, { duration: 120, easing: EASE_OUT });
  }, [expand, open, reduced]);

  useEffect(() => {
    thumbX.value = reduced
      ? reminderEnabled
        ? 20
        : 0
      : withSpring(reminderEnabled ? 20 : 0, SPRING_SNAP);
    if (reminderEnabled && !reduced) {
      bellSwing.value = withSequence(
        withTiming(15, { duration: 55 }),
        withTiming(-12, { duration: 60 }),
        withTiming(7, { duration: 55 }),
        withSpring(0, SPRING_SNAP),
      );
    }
  }, [bellSwing, reminderEnabled, reduced, thumbX]);

  const drawerStyle = useAnimatedStyle(() => ({
    opacity: 0.9 + expand.value * 0.1,
    transform: [{ translateY: (1 - expand.value) * -6 }],
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbX.value }],
  }));

  const bellStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${bellSwing.value}deg` }],
  }));

  const summary = [
    accountName || 'Account',
    categoryName || 'Category',
    reminderEnabled ? 'Alert on' : 'Alert off',
  ].join(' · ');

  return (
    <View style={{ gap: 10 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Bill details and alert options"
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          setOpen((prev) => !prev);
        }}
        style={[
          styles.summaryRow,
          {
            backgroundColor: c.metal,
            borderColor: open
              ? c.champagne
              : isDark
                ? 'rgba(132, 145, 162, 0.22)'
                : 'rgba(104, 112, 123, 0.18)',
          },
        ]}
      >
        <Text numberOfLines={1} style={[type.hint, { color: c.ink, flex: 1 }]}>
          {summary}
        </Text>
        <Text style={[type.tab, { color: c.champagne }]}>{open ? 'Done' : 'Edit'}</Text>
      </Pressable>

      {open && (
        <Animated.View
          style={[
            styles.detailsPanel,
            {
              backgroundColor: c.metal,
              borderColor: isDark ? 'rgba(132, 145, 162, 0.20)' : 'rgba(104, 112, 123, 0.16)',
            },
            drawerStyle,
          ]}
        >
          {/* Minimal 3D Bell Reminder Row */}
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: reminderEnabled }}
            accessibilityLabel="Due-day reminder"
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              onToggleReminder(!reminderEnabled);
            }}
            style={styles.bellRow}
          >
            <Animated.View style={bellStyle}>
              <Svg width={28} height={28} viewBox="0 0 36 36">
                <Defs>
                  <LinearGradient id={`bellG_${uid}`} x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0" stopColor={reminderEnabled ? '#FFF0BE' : '#9AA4B2'} />
                    <Stop offset="1" stopColor={reminderEnabled ? '#C39434' : '#586272'} />
                  </LinearGradient>
                </Defs>
                <Path
                  d="M18 8 C14 8 11.5 11 11.5 15 L11.5 21 L9.5 23.5 L26.5 23.5 L24.5 21 L24.5 15 C24.5 11 22 8 18 8 Z"
                  fill={`url(#bellG_${uid})`}
                />
                <Circle cx={18} cy={26.5} r={2.2} fill={reminderEnabled ? '#E8C574' : '#68707B'} />
              </Svg>
            </Animated.View>
            <View style={{ flex: 1 }}>
              <Text style={[type.hint, { color: c.ink, fontWeight: '600' }]}>
                Due-day reminder
              </Text>
              <Text style={[type.tab, { color: c.secondary }]}>
                {reminderEnabled ? `9:00 AM on the ${ordinalDay}` : 'Off'}
              </Text>
            </View>
            <View
              style={[
                styles.switchTrack,
                {
                  backgroundColor: reminderEnabled
                    ? c.champagne
                    : isDark
                      ? 'rgba(132, 145, 162, 0.30)'
                      : 'rgba(104, 112, 123, 0.25)',
                },
              ]}
            >
              <Animated.View
                style={[
                  styles.switchThumb,
                  { backgroundColor: reminderEnabled ? c.canvas : c.ink },
                  thumbStyle,
                ]}
              />
            </View>
          </Pressable>

          {/* Horizontal Account Pills */}
          <View style={{ gap: 6 }}>
            <Text style={[type.tab, { color: c.secondary, letterSpacing: 0.4 }]}>ACCOUNT</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {accounts.map((acc) => {
                const active = selectedAccountId === acc.id;
                return (
                  <Pressable
                    key={acc.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Account ${acc.name}`}
                    onPress={() => {
                      void Haptics.selectionAsync().catch(() => {});
                      onSelectAccount(acc.id);
                    }}
                    style={[
                      styles.optionPill,
                      {
                        backgroundColor: active ? c.raised : c.canvas,
                        borderColor: active ? c.champagne : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        type.hint,
                        { color: active ? c.champagne : c.ink, fontWeight: active ? '700' : '500' },
                      ]}
                    >
                      {acc.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Horizontal Category Pills */}
          <View style={{ gap: 6 }}>
            <Text style={[type.tab, { color: c.secondary, letterSpacing: 0.4 }]}>CATEGORY</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {categories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Category ${cat.name}`}
                    onPress={() => {
                      void Haptics.selectionAsync().catch(() => {});
                      onSelectCategory(cat.id);
                    }}
                    style={[
                      styles.optionPill,
                      {
                        backgroundColor: active ? c.raised : c.canvas,
                        borderColor: active ? c.champagne : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        type.hint,
                        { color: active ? c.champagne : c.ink, fontWeight: active ? '700' : '500' },
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Animated.View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  heroWrap: {
    alignItems: 'center',
    paddingVertical: 6,
    gap: 8,
  },
  totemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 52,
  },
  rupeePrefix: {
    fontSize: 30,
    fontWeight: '700',
  },
  heroAmountInput: {
    fontSize: 38,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    minWidth: 64,
    textAlign: 'center',
    paddingVertical: 4,
  },
  starterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  starterPill: {
    flex: 1,
    minHeight: 48,
    borderRadius: 99,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dueRow: {
    flexDirection: 'row',
    gap: 8,
  },
  duePill: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 4,
  },
  calendarCell: {
    width: '13%',
    minWidth: 38,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryRow: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  detailsPanel: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 14,
  },
  bellRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  switchTrack: {
    width: 46,
    height: 26,
    borderRadius: 13,
    padding: 3,
    justifyContent: 'center',
  },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  optionPill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
