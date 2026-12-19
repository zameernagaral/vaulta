import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Gyroscope } from 'expo-sensors';
import { SymbolView } from 'expo-symbols';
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
  type SharedValue,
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
import {
  filterAndSortCategories,
  getCategoryTheme,
  summarizeCategories,
  type CategoryIconId,
  type CategoryInsight,
  type CategoryThemeId,
  type CategoryThemeSpec,
} from '../services/categories';
import { money, type entryView } from '../services/summary';
import { palettes, radius, space, type as typography, useColors } from '../theme/tokens';
import { AppButton, AppInput, EmptyState } from './kit';
import { Amount, Label, editor } from './ui';

function CategoryGlyph({ icon, color }: { icon: CategoryIconId; color: string }) {
  switch (icon) {
    case 'food':
      return (
        <G stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Line x1="25" y1="21" x2="25" y2="43" />
          <Path d="M21 21V28C21 30 23 31 25 31C27 31 29 30 29 28V21" />
          <Path d="M39 21V43" />
          <Path d="M39 21C35 23 35 30 39 32" />
        </G>
      );
    case 'coffee':
      return (
        <G stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Path d="M21 27H39V36C39 40 36 42 30 42C24 42 21 40 21 36V27Z" />
          <Path d="M39 29H42C44 29 45 30.5 45 32.5C45 34.5 44 36 42 36H39" />
          <Line x1="26" y1="20" x2="26" y2="23" />
          <Line x1="33" y1="19" x2="33" y2="23" />
        </G>
      );
    case 'groceries':
      return (
        <G stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Path d="M20 29H44L41 42H23L20 29Z" />
          <Path d="M25 29L29 21" />
          <Path d="M39 29L35 21" />
          <Line x1="28" y1="34" x2="28" y2="38" />
          <Line x1="36" y1="34" x2="36" y2="38" />
        </G>
      );
    case 'transport':
      return (
        <G stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Path d="M20 35L23 25H41L44 35V40H20V35Z" />
          <Circle cx="25.5" cy="37" r="2.2" fill={color} />
          <Circle cx="38.5" cy="37" r="2.2" fill={color} />
          <Line x1="23" y1="31" x2="41" y2="31" />
        </G>
      );
    case 'bills':
      return (
        <Path
          d="M34 19L23 34H32L30 45L41 30H32L34 19Z"
          fill={color}
          stroke={color}
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
      );
    case 'shopping':
      return (
        <G stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Path d="M22 27H42L40 43H24L22 27Z" />
          <Path d="M27 27V24C27 21 29.2 19 32 19C34.8 19 37 21 37 24V27" />
        </G>
      );
    case 'health':
      return (
        <G fill={color}>
          <Rect x="29" y="21" width="6" height="22" rx="2" />
          <Rect x="21" y="29" width="22" height="6" rx="2" />
        </G>
      );
    case 'entertainment':
      return (
        <Polygon
          points="26,21 43,32 26,43"
          fill={color}
          stroke={color}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      );
    case 'subscriptions':
      return (
        <G stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Path d="M41 28C39.5 23.5 35.8 21 31.5 21C26 21 22 25.2 22 30.5" />
          <Path d="M23 36C24.5 40.5 28.2 43 32.5 43C38 43 42 38.8 42 33.5" />
          <Path d="M38 28H42V24" />
          <Path d="M26 36H22V40" />
        </G>
      );
    case 'travel':
      return (
        <G stroke={color} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Circle cx="32" cy="32" r="11" />
          <Polygon points="32,24 35,32 32,40 29,32" fill={color} />
        </G>
      );
    case 'gifts':
      return (
        <G stroke={color} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Rect x="21" y="28" width="22" height="14" rx="2" />
          <Line x1="32" y1="28" x2="32" y2="42" />
          <Line x1="21" y1="33" x2="43" y2="33" />
          <Path d="M32 28C28 28 26 25 28 23C30 21.5 32 25 32 28Z" />
          <Path d="M32 28C36 28 38 25 36 23C34 21.5 32 25 32 28Z" />
        </G>
      );
    case 'salary':
      return (
        <G stroke={color} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Rect x="20" y="24" width="24" height="16" rx="3" />
          <Circle cx="32" cy="32" r="3.6" />
          <Line x1="24" y1="28" x2="24" y2="36" />
          <Line x1="40" y1="28" x2="40" y2="36" />
        </G>
      );
    case 'cashback':
      return (
        <G stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Path d="M32 19L35 28L44 31L35 34L32 43L29 34L20 31L29 28L32 19Z" fill={color} />
        </G>
      );
    default:
      return (
        <G stroke={color} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Path d="M22 22H32L43 33L33 43L22 32V22Z" />
          <Circle cx="27.5" cy="27.5" r="2" fill={color} />
        </G>
      );
  }
}

type Token3DProps = {
  icon: CategoryIconId;
  theme?: CategoryThemeSpec | CategoryThemeId;
  size?: number;
  animate?: boolean;
  selected?: boolean;
  pedestal?: boolean;
};

/** 3D extruded metallic medallion token with beveled rim, specular gleam & UI-thread sway. */
export function CategoryToken3D({
  icon,
  theme = 'gold',
  size = 48,
  animate = false,
  selected = false,
  pedestal = false,
}: Token3DProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const spec = typeof theme === 'string' ? getCategoryTheme(theme) : theme;
  const reduced = useReducedMotion();
  const sway = useSharedValue(0);
  const float = useSharedValue(0);
  const pop = useSharedValue(1);
  const prevKey = useRef(`${icon}:${spec.id}:${selected}`);

  useEffect(() => {
    const nextKey = `${icon}:${spec.id}:${selected}`;
    if (prevKey.current !== nextKey) {
      prevKey.current = nextKey;
      if (!reduced) {
        pop.value = 0.84;
        pop.value = withSpring(1, { damping: 11, stiffness: 260 });
      }
    }
  }, [icon, pop, reduced, selected, spec.id]);

  useEffect(() => {
    if (reduced || !animate) {
      sway.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(11, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
        withTiming(-11, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-3, { duration: 1650, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1650, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(sway);
      cancelAnimation(float);
      cancelAnimation(pop);
    };
  }, [animate, float, pop, reduced, sway]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 560 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: selected ? '10deg' : '6deg' },
      { scale: pop.value },
    ],
  }));

  const rimId = `catRim_${uid}`;
  const faceId = `catFace_${uid}`;
  const pedId = `catPed_${uid}`;
  const height = pedestal ? Math.round(size * 1.18) : size;

  return (
    <View style={{ width: size, height, alignItems: 'center', justifyContent: 'center' }} accessible={false}>
      <Animated.View style={animStyle}>
        <Svg width={size} height={size} viewBox="0 0 64 68">
          <Defs>
            <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor={spec.rimStops[0]} />
              <Stop offset="34%" stopColor={spec.rimStops[1]} />
              <Stop offset="68%" stopColor={spec.rimStops[2]} />
              <Stop offset="100%" stopColor={spec.rimStops[3]} />
            </LinearGradient>
            <LinearGradient id={faceId} x1="12%" y1="0%" x2="88%" y2="100%">
              <Stop offset="0%" stopColor={spec.faceStops[0]} />
              <Stop offset="42%" stopColor={spec.faceStops[1]} />
              <Stop offset="64%" stopColor={spec.faceStops[2]} />
              <Stop offset="100%" stopColor={spec.faceStops[3]} />
            </LinearGradient>
          </Defs>
          <Ellipse cx="32" cy="63" rx="20" ry="3.5" fill="#000000" fillOpacity={0.28} />
          <Circle cx="32" cy="36" r="26" fill={`url(#${rimId})`} />
          <Circle
            cx="32"
            cy="31"
            r="26"
            fill={`url(#${faceId})`}
            stroke={spec.rimStops[0]}
            strokeOpacity={0.65}
            strokeWidth={1.25}
          />
          <Circle
            cx="32"
            cy="31"
            r="21.5"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity={0.48}
            strokeWidth={1.1}
          />
          <Path
            d="M18 18L44 44"
            stroke="#FFFFFF"
            strokeOpacity={0.26}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          <G transform="translate(0, -1)">
            <CategoryGlyph icon={icon} color={spec.glyphColor} />
          </G>
        </Svg>
      </Animated.View>
      {pedestal && (
        <Svg
          width={size * 0.92}
          height={Math.round(size * 0.22)}
          viewBox="0 0 80 20"
          style={{ marginTop: -6 }}
        >
          <Defs>
            <LinearGradient id={pedId} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#1E2530" />
              <Stop offset="50%" stopColor="#6D7A8E" />
              <Stop offset="100%" stopColor="#1E2530" />
            </LinearGradient>
          </Defs>
          <Ellipse cx="40" cy="13" rx="34" ry="6" fill="#000000" fillOpacity={0.32} />
          <Ellipse cx="40" cy="10" rx="28" ry="4.8" fill={`url(#${pedId})`} />
          <Ellipse
            cx="40"
            cy="9"
            rx="22"
            ry="3"
            fill="none"
            stroke={spec.accentDark}
            strokeOpacity={0.6}
            strokeWidth={1}
          />
        </Svg>
      )}
    </View>
  );
}

/** Minimalist centered 3D Spotlight Stage — Hick's Law: 1 focal model, 1 metric, 1 primary CTA. */
function CategorySpotlightStage({
  selected,
  kind,
  totalPaise,
  tiltX,
  tiltY,
}: {
  selected: CategoryInsight | null;
  kind: 'expense' | 'income';
  totalPaise: number;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
}) {
  const c = useColors();
  const isDark = c === palettes.dark;

  const frameStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 24 }],
  }));

  const accent = selected
    ? isDark
      ? selected.theme.accentDark
      : selected.theme.accentLight
    : c.champagne;

  return (
    <Animated.View
      style={[
        {
          borderRadius: 24,
          paddingHorizontal: 22,
          paddingVertical: 22,
          alignItems: 'center',
          gap: 12,
          backgroundColor: c.metal,
          borderWidth: 1,
          borderColor: c.edge,
          overflow: 'hidden',
        },
        frameStyle,
      ]}
    >
      {/* Subtle moving specular rim glint */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: 0,
            alignSelf: 'center',
            width: '42%',
            height: 2,
            backgroundColor: accent,
          },
          glintStyle,
        ]}
      />

      <Text
        style={[
          typography.tab,
          { color: c.champagne, letterSpacing: 1.4, textTransform: 'uppercase' },
        ]}
      >
        {selected ? selected.data.name : kind === 'expense' ? 'Expense' : 'Income'}
      </Text>

      <CategoryToken3D
        icon={selected?.icon ?? (kind === 'income' ? 'salary' : 'tag')}
        theme={selected?.theme ?? 'gold'}
        size={84}
        animate
        selected
        pedestal
      />

      <View style={{ alignItems: 'center', gap: 4 }}>
        <Amount hero align="center" value={selected ? selected.monthTotalPaise : totalPaise} />
        <Label small>
          {selected
            ? selected.budgetPct !== null
              ? `${selected.budgetPct}% of monthly limit`
              : selected.monthCount > 0
                ? `${selected.monthCount} ${selected.monthCount === 1 ? 'entry' : 'entries'} this month`
                : 'No entries this month'
            : 'Select a category below'}
        </Label>
      </View>

      {selected && (
        <View style={{ width: '100%', gap: 8, marginTop: 4, alignItems: 'center' }}>
          <View style={{ width: '100%' }}>
            <AppButton
              label={`Log ${selected.data.name}`}
              onPress={() =>
                router.push({
                  pathname: '/quick-add',
                  params: { type: selected.data.kind, category: selected.id },
                })
              }
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
            {selected.data.kind === 'expense' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Budget ${selected.data.name}`}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  editor('budgets', '', selected.id);
                }}
                style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }}
              >
                <Label small tone="champagne">
                  {selected.budgetLimitPaise > 0 ? 'Edit limit →' : 'Set limit →'}
                </Label>
              </Pressable>
            )}
            {!selected.data.isSystem && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit ${selected.data.name}`}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  editor('categories', selected.id, selected.data.kind);
                }}
                style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }}
              >
                <Label small tone="secondary">
                  Edit →
                </Label>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </Animated.View>
  );
}

/** Clean 2-choice Expense / Income pill switch + quiet search & add icons. */
function MinimalCategoryBar({
  kind,
  searchOpen,
  onChangeKind,
  onToggleSearch,
  onAdd,
}: {
  kind: 'expense' | 'income';
  searchOpen: boolean;
  onChangeKind: (next: 'expense' | 'income') => void;
  onToggleSearch: () => void;
  onAdd: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(kind === 'income' ? 1 : 0);

  useEffect(() => {
    progress.value = reduced
      ? kind === 'income'
        ? 1
        : 0
      : withSpring(kind === 'income' ? 1 : 0, { damping: 18, stiffness: 260 });
  }, [kind, progress, reduced]);

  const pillStyle = useAnimatedStyle(() => {
    const half = width > 6 ? (width - 6) / 2 : 0;
    return {
      width: half,
      transform: [{ translateX: progress.value * half }],
    };
  });

  function select(next: 'expense' | 'income') {
    if (next === kind) return;
    void Haptics.selectionAsync().catch(() => {});
    onChangeKind(next);
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{
          flex: 1,
          flexDirection: 'row',
          backgroundColor: c.metal,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: c.edge,
          padding: 3,
          position: 'relative',
        }}
      >
        {width > 6 && (
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                top: 3,
                bottom: 3,
                left: 3,
                borderRadius: 11,
                backgroundColor: c.raised,
                borderWidth: 1,
                borderColor: c.champagne,
              },
              pillStyle,
            ]}
          />
        )}
        {(
          [
            ['expense', 'Expense'],
            ['income', 'Income'],
          ] as const
        ).map(([id, label]) => {
          const active = kind === id;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => select(id)}
              style={{
                flex: 1,
                minHeight: 48,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 11,
              }}
            >
              <Text
                style={[
                  typography.body,
                  {
                    color: active ? c.champagne : c.secondary,
                    fontWeight: active ? '600' : '500',
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <AppButton
        label="Search categories"
        onPress={onToggleSearch}
        icon={
          <SymbolView
            name={{ android: searchOpen ? 'close' : 'search' }}
            tintColor={searchOpen ? c.champagne : c.ink}
          />
        }
      />
      <AppButton
        label="Add category"
        onPress={onAdd}
        icon={<SymbolView name={{ android: 'add' }} tintColor={c.champagne} />}
      />
    </View>
  );
}

/** Calm minimalist 3D Category Tile — only 3 elements: 3D token, name, quiet amount. */
function MinimalCategoryTile({
  item,
  index,
  selected,
  onSelect,
}: {
  item: CategoryInsight;
  index: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const enter = useSharedValue(reduced ? 1 : 0);
  const slide = useSharedValue(reduced ? 0 : 12);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reduced) {
      enter.value = 1;
      slide.value = 0;
      return;
    }
    const delay = Math.min(index, 5) * 35;
    enter.value = withDelay(delay, withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) }));
    slide.value = withDelay(delay, withSpring(0, { damping: 16, stiffness: 230 }));
    return () => {
      cancelAnimation(enter);
      cancelAnimation(slide);
    };
  }, [enter, index, reduced, slide]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: slide.value }, { scale: scale.value }],
  }));

  return (
    <Animated.View style={[{ width: '48.2%' }, animStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`${item.data.name}${item.monthTotalPaise > 0 ? `, ${money(item.monthTotalPaise)}` : ''}`}
        onPressIn={() => {
          if (!reduced) scale.value = withTiming(0.96, { duration: 80 });
        }}
        onPressOut={() => {
          if (!reduced) scale.value = withSpring(1, { damping: 14, stiffness: 260 });
        }}
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          onSelect();
        }}
        style={{
          minHeight: 118,
          paddingVertical: 14,
          paddingHorizontal: 10,
          borderRadius: 18,
          backgroundColor: selected ? c.raised : c.metal,
          borderWidth: 1,
          borderColor: selected ? c.champagne : c.edge,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        }}
      >
        <CategoryToken3D icon={item.icon} theme={item.theme} size={46} selected={selected} />
        <Text
          numberOfLines={1}
          style={[
            typography.body,
            {
              color: selected ? c.champagne : c.ink,
              fontWeight: selected ? '600' : '500',
              textAlign: 'center',
            },
          ]}
        >
          {item.data.name}
        </Text>
        <Text style={[typography.hint, { color: c.secondary }]}>
          {item.monthTotalPaise > 0 ? money(item.monthTotalPaise) : '—'}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/** Smooth transition wrapper when switching between Expense and Income. */
function CategoryFadeSlide({
  transitionKey,
  children,
}: {
  transitionKey: string;
  children: React.ReactNode;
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
    translateY.value = withSpring(0, { damping: 18, stiffness: 240 });
  }, [opacity, reduced, transitionKey, translateY]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

const INITIAL_VISIBLE_COUNT = 6;

/** Minimalist Hick's Law Categories experience: 1 3D Stage + 2-choice switch + clean 2-col grid. */
export function CategoriesHub({ s }: { s: ReturnType<typeof entryView> }) {
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  useEffect(() => {
    if (!focused || reduced) return;
    let live = true;
    let sub: ReturnType<typeof Gyroscope.addListener> | undefined;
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
        const clamp = (v: number) =>
          withSpring(Math.min(4, Math.max(-4, v * 5)), { overshootClamping: true });
        sub = Gyroscope.addListener((event) => {
          if (Math.abs(event.x) < 0.04 && Math.abs(event.y) < 0.04) return;
          tiltX.value = clamp(event.x);
          tiltY.value = clamp(event.y);
        });
      } catch {
        stop();
      }
    }
    void start();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void start();
      else stop();
    });
    return () => {
      live = false;
      listener.remove();
      stop();
    };
  }, [focused, reduced, tiltX, tiltY]);

  const hub = useMemo(() => summarizeCategories(s, kind), [s, kind]);
  const filtered = useMemo(
    () => filterAndSortCategories(hub.items, searchOpen ? query : '', 'usage'),
    [hub.items, query, searchOpen],
  );

  const selected = useMemo(
    () => filtered.find((i) => i.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  const displayed =
    showAll || (searchOpen && query.trim().length > 0)
      ? filtered
      : filtered.slice(0, INITIAL_VISIBLE_COUNT);
  const hiddenCount = Math.max(0, filtered.length - displayed.length);

  return (
    <View style={{ gap: 18 }}>
      <MinimalCategoryBar
        kind={kind}
        searchOpen={searchOpen}
        onChangeKind={(next) => {
          setKind(next);
          setSelectedId(null);
          setShowAll(false);
        }}
        onToggleSearch={() => {
          setSearchOpen((open) => {
            if (open) setQuery('');
            return !open;
          });
        }}
        onAdd={() => editor('categories', '', kind)}
      />

      {searchOpen && (
        <AppInput
          label="Find category"
          placeholder={`Search ${kind}…`}
          value={query}
          onChangeText={setQuery}
          autoFocus
          returnKeyType="search"
        />
      )}

      <CategorySpotlightStage
        selected={selected}
        kind={kind}
        totalPaise={hub.monthTotalPaise}
        tiltX={tiltX}
        tiltY={tiltY}
      />

      <CategoryFadeSlide transitionKey={kind}>
        {displayed.length === 0 ? (
          <EmptyState
            title="No match"
            message={`Nothing matches “${query.trim()}”.`}
            action={{
              label: 'Clear',
              onPress: () => {
                setQuery('');
                setSearchOpen(false);
              },
            }}
          />
        ) : (
          <View style={{ gap: 14 }}>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                rowGap: 12,
              }}
            >
              {displayed.map((item, index) => (
                <MinimalCategoryTile
                  key={item.id}
                  item={item}
                  index={index}
                  selected={selected?.id === item.id}
                  onSelect={() => setSelectedId(item.id)}
                />
              ))}
            </View>

            {hiddenCount > 0 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  setShowAll(true);
                }}
                style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <Label small tone="champagne">{`Show ${hiddenCount} more ↓`}</Label>
              </Pressable>
            )}
            {showAll && filtered.length > INITIAL_VISIBLE_COUNT && !query.trim() && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  setShowAll(false);
                }}
                style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <Label small>Show less ↑</Label>
              </Pressable>
            )}
          </View>
        )}
      </CategoryFadeSlide>
    </View>
  );
}

export const categoryStyles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.gap,
  },
});
