import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router, useIsFocused } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Gyroscope } from 'expo-sensors';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  buildBudgetInsights,
  computeBudgetOverview,
  computeQuickAdjustLimit,
  filterAndSortBudgets,
  suggestBudgetPresets,
  type BudgetHealth,
  type BudgetInsight,
  type BudgetOverview,
} from '../services/budgets';
import { useLedger } from '../services/navigation';
import { money, shift, type budgetView } from '../services/summary';
import { type as typography, useColors } from '../theme/tokens';
import {
  AnimatedBudgetMeter,
  BudgetEmptyVault3D,
  BudgetEnvelope3D,
  BudgetMiniBadge3D,
  BudgetToastBanner,
  BudgetVaultDial3D,
} from './BudgetModels3D';
import { formatRunwayLabel } from '../services/burnRate';
import { PaceBar, PaceGaugeEmblem3D, paceTone } from './BurnRatePace3D';
import { AppButton } from './kit';
import { Amount, Label, Problem, editor } from './ui';

const SNAPPY_SPRING = { damping: 20, stiffness: 320, mass: 0.7 };

function healthColor(health: BudgetHealth, c: ReturnType<typeof useColors>) {
  switch (health) {
    case 'over':
      return c.coral;
    case 'near':
      return c.amber;
    case 'healthy':
      return c.champagne;
    case 'unset':
      return c.secondary;
  }
}

/**
 * Single centered 3D Stage (Hick's Law):
 * Morphs cleanly between Monthly Vault Dial and Focused Category Envelope.
 */
const BudgetSingleStage3D = memo(function BudgetSingleStage3D({
  s,
  overview,
  selected,
  tiltX,
  tiltY,
  busy,
  onClearSelected,
  onCopy,
  onSetLimit,
}: {
  s: ReturnType<typeof budgetView>;
  overview: BudgetOverview;
  selected: BudgetInsight | null;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
  busy: boolean;
  onClearSelected: () => void;
  onCopy: () => void;
  onSetLimit: (item: BudgetInsight, nextLimitPaise: number) => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const [showActivity, setShowActivity] = useState(false);

  const pop = useSharedValue(1);
  const sheen = useSharedValue(0);

  const stageKey = selected ? `${selected.id}:${selected.limitPaise}` : `overview:${s.limit}`;

  useEffect(() => {
    setShowActivity(false);
  }, [selected?.id]);

  useEffect(() => {
    if (reduced) {
      pop.value = 1;
      return;
    }
    pop.value = withSequence(
      withTiming(0.98, { duration: 55 }),
      withSpring(1, SNAPPY_SPRING),
    );
    sheen.value = 0;
    sheen.value = withTiming(1, { duration: 300, easing: Easing.out(Easing.quad) });
    return () => {
      cancelAnimation(pop);
      cancelAnimation(sheen);
    };
  }, [pop, reduced, sheen, stageKey]);

  const stageStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
      { scale: pop.value },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 24 }],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    opacity: sheen.value > 0 && sheen.value < 1 ? 0.2 : 0,
    transform: [{ translateX: -140 + sheen.value * 420 }, { rotateZ: '20deg' }],
  }));

  const activeHealth: BudgetHealth = selected ? selected.health : overview.health;
  const accent = healthColor(activeHealth, c);
  const presets = useMemo(
    () => (selected ? suggestBudgetPresets(selected.spentPaise).slice(0, 2) : []),
    [selected],
  );

  // --- Mode B: Focused Category 3D Stage ---
  if (selected) {
    const isBudgeted = selected.limitPaise > 0;
    const isOver = selected.overPaise > 0;
    const caption = !isBudgeted
      ? selected.spentPaise > 0
        ? `${money(selected.spentPaise)} spent · Pick a limit below`
        : 'No limit yet · Pick a preset below'
      : isOver
        ? `${money(selected.spentPaise)} of ${money(selected.limitPaise)} (${selected.usedPct}%)`
        : `${money(selected.spentPaise)} of ${money(selected.limitPaise)} · Safe ${money(selected.dailySafePaise)}/day`;

    return (
      <Animated.View
        style={[
          styles.stage,
          { backgroundColor: c.metal, borderColor: isBudgeted ? accent : c.edge },
          stageStyle,
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.glint, { backgroundColor: accent }, glintStyle]}
        />
        {!reduced && (
          <Animated.View
            pointerEvents="none"
            style={[styles.sheen, { backgroundColor: accent }, sheenStyle]}
          />
        )}

        <View style={styles.stageTopBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to month overview"
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onClearSelected();
            }}
            style={styles.backChip}
          >
            <Label small>← Overview</Label>
          </Pressable>
          <Text
            style={[
              typography.tab,
              { color: accent, letterSpacing: 1.3, textTransform: 'uppercase' },
            ]}
          >
            {selected.healthLabel}
          </Text>
        </View>

        <BudgetEnvelope3D usedPct={selected.usedPct} health={selected.health} size={92} animate />

        <View style={styles.centerBlock}>
          <Text style={[typography.section, { color: c.ink, textAlign: 'center' }]}>
            {selected.name}
          </Text>
          <Amount
            hero
            align="center"
            value={
              !isBudgeted
                ? selected.spentPaise
                : isOver
                  ? selected.overPaise
                  : selected.remainingPaise
            }
          />
          <Text style={[typography.hint, { color: c.secondary, textAlign: 'center' }]}>
            {!isBudgeted
              ? caption
              : isOver
                ? `Over by ${money(selected.overPaise)} · ${caption}`
                : `Left · ${caption}`}
          </Text>
          {selected.cashbackSavedPaise > 0 && (
            <Label small tone="champagne">
              {`Net after ${money(selected.cashbackSavedPaise)} cashback`}
            </Label>
          )}
        </View>

        {isBudgeted && (
          <View style={styles.fullWidth}>
            <AnimatedBudgetMeter usedPct={selected.usedPct} health={selected.health} height={6} />
          </View>
        )}

        {isBudgeted ? (
          <View style={styles.keycapRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Decrease ${selected.name} limit by ₹500`}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                onSetLimit(selected, computeQuickAdjustLimit(selected.limitPaise, -50_000));
              }}
              style={({ pressed }) => [
                styles.keycap,
                { backgroundColor: pressed ? c.canvas : c.raised, borderColor: c.edge },
              ]}
            >
              <Text style={[typography.body, typography.numeric, { color: c.ink, fontWeight: '600' }]}>
                −₹500
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Increase ${selected.name} limit by ₹500`}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                onSetLimit(selected, computeQuickAdjustLimit(selected.limitPaise, 50_000));
              }}
              style={({ pressed }) => [
                styles.keycap,
                { backgroundColor: pressed ? c.canvas : c.raised, borderColor: c.champagne },
              ]}
            >
              <Text
                style={[
                  typography.body,
                  typography.numeric,
                  { color: c.champagne, fontWeight: '600' },
                ]}
              >
                +₹500
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit ${selected.name} budget`}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                editor('budgets', '', selected.id);
              }}
              style={({ pressed }) => [
                styles.keycap,
                { backgroundColor: pressed ? c.canvas : c.raised, borderColor: c.edge },
              ]}
            >
              <Text style={[typography.body, { color: c.ink, fontWeight: '600' }]}>Edit</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.keycapRow}>
            {presets.map((preset) => (
              <Pressable
                key={preset}
                accessibilityRole="button"
                accessibilityLabel={`Set ${selected.name} budget to ${money(preset)}`}
                onPress={() => {
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
                    () => {},
                  );
                  onSetLimit(selected, preset);
                }}
                style={({ pressed }) => [
                  styles.keycap,
                  { backgroundColor: pressed ? c.canvas : c.raised, borderColor: c.champagne },
                ]}
              >
                <Text
                  style={[
                    typography.hint,
                    typography.numeric,
                    { color: c.champagne, fontWeight: '700' },
                  ]}
                >
                  {money(preset)}
                </Text>
              </Pressable>
            ))}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Set custom budget for ${selected.name}`}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                editor('budgets', '', selected.id);
              }}
              style={({ pressed }) => [
                styles.keycap,
                { backgroundColor: pressed ? c.canvas : c.raised, borderColor: c.edge },
              ]}
            >
              <Text style={[typography.hint, { color: c.ink, fontWeight: '600' }]}>Custom</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.quietRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Log expense in ${selected.name}`}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              router.push({
                pathname: '/quick-add',
                params: { type: 'expense', upiCategory: selected.id },
              });
            }}
            style={styles.quietBtn}
          >
            <Label small tone="champagne">
              + Expense
            </Label>
          </Pressable>

          {selected.txCount > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Toggle recent activity for ${selected.name}`}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                setShowActivity((v) => !v);
              }}
              style={styles.quietBtn}
            >
              <Label small>{showActivity ? 'Hide ↑' : `Activity (${selected.txCount}) ↓`}</Label>
            </Pressable>
          )}
        </View>

        {showActivity && selected.recentTxs.length > 0 && (
          <View style={[styles.activityDrawer, { borderTopColor: c.raised }]}>
            {selected.recentTxs.map((tx) => (
              <Pressable
                key={tx.id}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${tx.title}`}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  router.push({ pathname: '/quick-add', params: { id: tx.id } });
                }}
                style={({ pressed }) => [
                  styles.activityRow,
                  { backgroundColor: pressed ? c.raised : 'transparent' },
                ]}
              >
                <Text numberOfLines={1} style={[typography.hint, { color: c.ink, flex: 1 }]}>
                  {tx.title}
                </Text>
                <Text
                  style={[
                    typography.hint,
                    typography.numeric,
                    { color: c.coral, fontWeight: '600' },
                  ]}
                >
                  {`−${money(tx.amountPaise)}`}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </Animated.View>
    );
  }

  // --- Mode A (Empty): Clean 3D Vault Pedestal ---
  if (!s.limit) {
    return (
      <Animated.View
        style={[styles.stage, { backgroundColor: c.metal, borderColor: c.edge }, stageStyle]}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.glint, { backgroundColor: c.champagne }, glintStyle]}
        />
        <BudgetEmptyVault3D size={100} />
        <View style={styles.centerBlock}>
          <Text style={[typography.section, { color: c.ink, textAlign: 'center' }]}>
            No budgets set
          </Text>
          <Text style={[typography.hint, { color: c.secondary, textAlign: 'center' }]}>
            Copy last month or tap a category below.
          </Text>
        </View>
        <View style={styles.fullWidth}>
          <AppButton label="Copy previous budgets" disabled={busy} onPress={onCopy} />
        </View>
      </Animated.View>
    );
  }

  // --- Mode A (Active): Minimalist Centered 3D Vault Dial ---
  const isOver = overview.overPaise > 0;

  return (
    <Animated.View
      style={[styles.stage, { backgroundColor: c.metal, borderColor: accent }, stageStyle]}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.glint, { backgroundColor: accent }, glintStyle]}
      />

      <Text
        style={[
          typography.tab,
          { color: accent, letterSpacing: 1.4, textTransform: 'uppercase' },
        ]}
      >
        {`Month budget · ${overview.healthLabel}`}
      </Text>

      <BudgetVaultDial3D usedPct={overview.usedPct} health={overview.health} size={114} animate />

      <View style={styles.centerBlock}>
        <Label small>{isOver ? 'Over budget' : 'Left to spend'}</Label>
        <Amount
          hero
          align="center"
          value={isOver ? overview.overPaise : overview.remainingPaise}
        />
        <Text
          style={[typography.hint, typography.numeric, { color: c.secondary, textAlign: 'center' }]}
        >
          {isOver
            ? `${money(overview.totalSpentPaise)} of ${money(overview.totalLimitPaise)} · ${overview.daysLeft}d left`
            : `${money(overview.totalSpentPaise)} of ${money(overview.totalLimitPaise)} · Safe ${money(overview.dailySafePaise)}/day`}
        </Text>
      </View>

      {s.burnRate.overall && (
        <View style={styles.paceBlock}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <PaceGaugeEmblem3D
              size={38}
              status={s.burnRate.overall.status}
              usedPct={s.burnRate.overall.usedPct}
              elapsedPct={s.burnRate.clock.elapsedPct}
              animate={false}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <Label small tone={paceTone(s.burnRate.overall.status)}>
                {s.burnRate.overall.headline}
              </Label>
              <Label small>{formatRunwayLabel(s.burnRate.overall, s.burnRate.clock)}</Label>
            </View>
          </View>
          <PaceBar item={s.burnRate.overall} clock={s.burnRate.clock} showLegend animate={false} />
        </View>
      )}

      <View style={styles.quietRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open burn-rate pace breakdown"
          onPress={() => {
            void Haptics.selectionAsync().catch(() => {});
            router.push('/burn-rate');
          }}
          style={styles.quietBtn}
        >
          <Label small tone="champagne">
            Pace details →
          </Label>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Copy previous budgets"
          disabled={busy}
          onPress={() => {
            void Haptics.selectionAsync().catch(() => {});
            onCopy();
          }}
          style={styles.quietBtn}
        >
          <Label small>{busy ? 'Copying…' : 'Copy last month'}</Label>
        </Pressable>
      </View>
    </Animated.View>
  );
});

/**
 * Ultra-fast memoized category row:
 * Zero Reanimated hooks per row, lightweight 3D badge, instant tactile press response.
 */
const MinimalBudgetRow = memo(function MinimalBudgetRow({
  item,
  selected,
  isLast,
  onSelect,
  onSetLimit,
}: {
  item: BudgetInsight;
  selected: boolean;
  isLast: boolean;
  onSelect: (id: string) => void;
  onSetLimit: (item: BudgetInsight, nextLimitPaise: number) => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const [showActivity, setShowActivity] = useState(false);
  const isBudgeted = item.limitPaise > 0;
  const barPct = Math.max(0, Math.min(100, item.usedPct));
  const barColor = healthColor(item.health, c);

  const trailingText = !isBudgeted
    ? item.spentPaise > 0
      ? money(item.spentPaise)
      : 'Set'
    : item.overPaise > 0
      ? `−${money(item.overPaise)}`
      : money(item.remainingPaise);

  const trailingColor = !isBudgeted
    ? c.secondary
    : item.health === 'over'
      ? c.coral
      : item.health === 'near'
        ? c.amber
        : c.ink;

  const subText = !isBudgeted
    ? item.spentPaise > 0
      ? 'No limit'
      : 'Tap to budget'
    : item.overPaise > 0
      ? `Over · ${item.usedPct}%`
      : `${item.usedPct}% of ${money(item.limitPaise)}`;

  return (
    <View
      style={{
        borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: c.raised,
        backgroundColor: selected ? c.raised : 'transparent',
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected, expanded: selected }}
        accessibilityLabel={`Select ${item.name} budget, ${trailingText}`}
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          onSelect(item.id);
        }}
        style={({ pressed }) => [
          styles.listRow,
          {
            backgroundColor: pressed ? c.raised : 'transparent',
          },
        ]}
      >
        <BudgetMiniBadge3D health={item.health} size={34} />

        <View style={styles.rowCenter}>
          <Text
            numberOfLines={1}
            style={[
              typography.body,
              {
                color: selected ? c.champagne : c.ink,
                fontWeight: selected ? '600' : '500',
              },
            ]}
          >
            {item.name}
          </Text>
          {isBudgeted ? (
            <View style={[styles.staticTrack, { backgroundColor: c.canvas }]}>
              <View
                style={[
                  styles.staticFill,
                  { width: `${barPct}%`, backgroundColor: barColor },
                ]}
              />
            </View>
          ) : (
            <Text numberOfLines={1} style={[typography.tab, { color: c.secondary }]}>
              {subText}
            </Text>
          )}
        </View>

        <View style={styles.rowRight}>
          <Text
            numberOfLines={1}
            style={[
              typography.body,
              typography.numeric,
              { color: trailingColor, fontWeight: '600' },
            ]}
          >
            {trailingText}
          </Text>
          {isBudgeted && (
            <Text numberOfLines={1} style={[typography.tab, typography.numeric, { color: c.secondary }]}>
              {item.overPaise > 0 ? 'over' : 'left'}
            </Text>
          )}
        </View>
      </Pressable>

      {selected && (
        <Animated.View
          entering={reduced ? undefined : FadeInDown.duration(160)}
          style={{
            paddingHorizontal: 14,
            paddingBottom: 14,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {isBudgeted ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Decrease ${item.name} limit by ₹500`}
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => {});
                    onSetLimit(item, Math.max(50000, item.limitPaise - 50000));
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 48,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderBottomWidth: 3,
                    borderColor: c.edge,
                    backgroundColor: c.metal,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <Text style={[typography.hint, typography.numeric, { color: c.ink, fontWeight: '700' }]}>
                    −₹500
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Increase ${item.name} limit by ₹500`}
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => {});
                    onSetLimit(item, item.limitPaise + 50000);
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 48,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderBottomWidth: 3,
                    borderColor: c.edge,
                    backgroundColor: c.metal,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <Text style={[typography.hint, typography.numeric, { color: c.ink, fontWeight: '700' }]}>
                    +₹500
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Set ${item.name} budget to ₹1,000`}
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => {});
                    onSetLimit(item, 100000);
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 48,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderBottomWidth: 3,
                    borderColor: c.edge,
                    backgroundColor: c.metal,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <Text style={[typography.hint, typography.numeric, { color: c.ink, fontWeight: '700' }]}>
                    ₹1,000
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Set ${item.name} budget to ₹5,000`}
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => {});
                    onSetLimit(item, 500000);
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 48,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderBottomWidth: 3,
                    borderColor: c.edge,
                    backgroundColor: c.metal,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <Text style={[typography.hint, typography.numeric, { color: c.ink, fontWeight: '700' }]}>
                    ₹5,000
                  </Text>
                </Pressable>
              </>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Set custom budget for ${item.name}`}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                router.push({ pathname: '/editor', params: { kind: 'budgets', target: item.id } });
              }}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 48,
                borderRadius: 12,
                borderWidth: 1,
                borderBottomWidth: 3,
                borderColor: c.champagne,
                backgroundColor: c.champagne,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.78 : 1,
              })}
            >
              <Text style={[typography.hint, { color: c.canvas, fontWeight: '700' }]}>
                Custom
              </Text>
            </Pressable>
          </View>
          {item.recentTxs.length > 0 && (
            <View style={{ gap: 6 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Toggle recent activity for ${item.name}`}
                accessibilityState={{ expanded: showActivity }}
                onPress={() => setShowActivity((v) => !v)}
                style={{ minHeight: 36, justifyContent: 'center' }}
              >
                <Text style={[typography.tab, { color: c.secondary, fontWeight: '600' }]}>
                  {showActivity
                    ? 'Hide recent activity ▴'
                    : `Recent activity (${item.recentTxs.length}) ▾`}
                </Text>
              </Pressable>
              {showActivity &&
                item.recentTxs.map((tx) => (
                  <View
                    key={tx.id}
                    style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}
                  >
                    <Text numberOfLines={1} style={[typography.tab, { color: c.secondary, flex: 1 }]}>
                      {tx.title || item.name}
                    </Text>
                    <Text style={[typography.tab, typography.numeric, { color: c.ink, fontWeight: '600' }]}>
                      {money(tx.amountPaise)}
                    </Text>
                  </View>
                ))}
            </View>
          )}
        </Animated.View>
      )}
    </View>
  );
});

const TOOL_LINKS = [
  { label: 'Bills and goals', sub: 'Due & paid', route: '/recurring-goals' },
  { label: 'Savings jars', sub: '3D liquid', route: '/liquid-jars' },
  { label: 'Burn rate', sub: 'Daily pace', route: '/burn-rate' },
  { label: 'Impulse vault', sub: '48h pause', route: '/impulse-vault' },
  { label: 'Rollover', sub: 'Sweep left', route: '/rollover' },
] as const;

/**
 * Pure Hick's Law Minimalist Budgets Experience — tuned for instant mount & 60/120fps scrolling.
 */
export function BudgetsHub({ s }: { s: ReturnType<typeof budgetView> }) {
  const c = useColors();
  const ledger = useLedger();
  const focused = useIsFocused();
  const reduced = useReducedMotion();

  const [alertsOnly, setAlertsOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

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
        const smooth = (v: number) =>
          withTiming(Math.min(4, Math.max(-4, v * 4.5)), {
            duration: 120,
            easing: Easing.out(Easing.quad),
          });
        sub = Gyroscope.addListener((event) => {
          if (Math.abs(event.x) < 0.04 && Math.abs(event.y) < 0.04) return;
          tiltX.value = smooth(event.x);
          tiltY.value = smooth(event.y);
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

  const showToast = useCallback((msg: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setFeedback(msg);
    timerRef.current = setTimeout(() => setFeedback(''), 2200);
  }, []);

  const copyPrevious = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const budgets = await ledger.previousBudgets(shift(s.period, -1));
      if (s.period !== ledger.cache.period) return;
      const limits = new Map<string, number>();
      for (const b of budgets) {
        const id = s.resolve(b.categoryId);
        if (!s.limits.has(id)) limits.set(id, (limits.get(id) ?? 0) + b.limitPaise);
      }
      if (!limits.size) {
        setError('No additional limits to copy.');
        return;
      }
      for (const [categoryId, limitPaise] of limits) {
        ledger.save(
          'budgets',
          { monthKey: s.period, categoryId, limitPaise },
          s.period + '_' + categoryId,
        );
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast(`Copied ${limits.size} budget${limits.size === 1 ? '' : 's'} from last month`);
    } catch {
      setError('Could not load previous limits. Reconnect and retry.');
    } finally {
      setBusy(false);
    }
  }, [ledger, s, showToast]);

  const handleQuickLimit = useCallback(
    (item: BudgetInsight, nextLimitPaise: number) => {
      setError('');
      try {
        const prior = ledger.cache
          .list('budgets')
          .filter((b) => s.resolve(b.data.categoryId) === item.id);
        ledger.save(
          'budgets',
          { monthKey: s.period, categoryId: item.id, limitPaise: nextLimitPaise },
          s.period + '_' + item.id,
        );
        for (const b of prior) {
          if (b.data.categoryId !== item.id) ledger.save('budgets', null, b.id);
        }
        showToast(`${item.name} set to ${money(nextLimitPaise)}`);
      } catch {
        setError('Could not update budget limit. Try again.');
      }
    },
    [ledger, s, showToast],
  );

  const handleClearSelected = useCallback(() => setSelectedId(null), []);
  const handleSelectRow = useCallback((id: string) => {
    setSelectedId((cur) => (cur === id ? null : id));
  }, []);

  const insights = useMemo(() => buildBudgetInsights(s), [s]);
  const overview = useMemo(() => computeBudgetOverview(s, insights), [s, insights]);
  const visible = useMemo(
    () => filterAndSortBudgets(insights, alertsOnly ? 'attention' : 'all'),
    [insights, alertsOnly],
  );
  const selected = useMemo(
    () => (selectedId ? visible.find((item) => item.id === selectedId) ?? null : null),
    [visible, selectedId],
  );

  return (
    <View style={styles.root}>
      {/* 1. Single Centered 3D Monthly Stage */}
      <BudgetSingleStage3D
        s={s}
        overview={overview}
        selected={null}
        tiltX={tiltX}
        tiltY={tiltY}
        busy={busy}
        onClearSelected={handleClearSelected}
        onCopy={copyPrevious}
        onSetLimit={handleQuickLimit}
      />

      {/* 2. Prominent Hick's Law 3D Dock: Bills, Savings Jars, Burn Rate + Rollover & Impulse */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 10, paddingVertical: 2 }}
      >
        {TOOL_LINKS.map((tool) => (
          <Pressable
            key={tool.route}
            accessibilityRole="button"
            accessibilityLabel={tool.label}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              router.push(tool.route);
            }}
            style={({ pressed }) => ({
              minWidth: 112,
              minHeight: 62,
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 16,
              borderWidth: 1,
              borderBottomWidth: 3,
              borderColor: c.raised,
              backgroundColor: c.metal,
              justifyContent: 'center',
              gap: 2,
              opacity: pressed ? 0.78 : 1,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            })}
          >
            <Text style={[typography.hint, { color: c.ink, fontWeight: '700' }]}>
              {tool.label}
            </Text>
            <Text style={[typography.tab, { color: c.secondary }]}>{tool.sub}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {!!feedback && (
        <BudgetToastBanner borderColor={c.champagne} backgroundColor={c.raised}>
          <BudgetMiniBadge3D health="healthy" size={22} />
          <Label small tone="champagne">
            {feedback}
          </Label>
        </BudgetToastBanner>
      )}

      <Problem text={error} />

      {/* 3. Minimalist Inline-Editable Category List */}
      <View>
        <View style={styles.listHeader}>
          <Text
            style={[
              typography.tab,
              { color: c.secondary, letterSpacing: 1.1, textTransform: 'uppercase' },
            ]}
          >
            {`Categories · ${overview.budgetedCount}/${overview.totalCount}`}
          </Text>
          {overview.attentionCount > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: alertsOnly }}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                setAlertsOnly((v) => !v);
                setSelectedId(null);
              }}
              style={[
                styles.alertChip,
                {
                  backgroundColor: alertsOnly ? c.raised : 'transparent',
                  borderColor: alertsOnly ? c.amber : c.edge,
                },
              ]}
            >
              <Text
                style={[
                  typography.tab,
                  { color: alertsOnly ? c.amber : c.secondary, fontWeight: '600' },
                ]}
              >
                {`Alerts (${overview.attentionCount})`}
              </Text>
            </Pressable>
          )}
        </View>

        <View style={[styles.listCard, { backgroundColor: c.metal, borderColor: c.edge }]}>
          {visible.map((item, idx) => (
            <MinimalBudgetRow
              key={item.id}
              item={item}
              selected={selected?.id === item.id}
              isLast={idx === visible.length - 1}
              onSelect={handleSelectRow}
              onSetLimit={handleQuickLimit}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 18,
  },
  stage: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 22,
    alignItems: 'center',
    gap: 14,
    overflow: 'hidden',
  },
  glint: {
    position: 'absolute',
    top: 0,
    left: '22%',
    width: '56%',
    height: 2,
    opacity: 0.72,
    borderRadius: 2,
  },
  sheen: {
    position: 'absolute',
    top: -40,
    bottom: -40,
    width: 64,
  },
  stageTopBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backChip: {
    minHeight: 48,
    justifyContent: 'center',
    paddingRight: 12,
  },
  centerBlock: {
    alignItems: 'center',
    gap: 4,
  },
  fullWidth: {
    width: '100%',
  },
  paceBlock: {
    width: '100%',
    gap: 6,
    paddingTop: 4,
  },
  keycapRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
    paddingTop: 2,
  },
  keycap: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  quietRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
  },
  quietBtn: {
    minHeight: 48,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityDrawer: {
    width: '100%',
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 4,
  },
  activityRow: {
    minHeight: 48,
    borderRadius: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  alertChip: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  listRow: {
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowCenter: {
    flex: 1,
    gap: 6,
  },
  staticTrack: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  staticFill: {
    height: 4,
    borderRadius: 2,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  toolsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  toolPill: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
