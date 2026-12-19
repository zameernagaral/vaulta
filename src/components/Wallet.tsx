import { useEffect, useMemo, useRef, useState } from 'react';
import { router, useIsFocused } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Gyroscope } from 'expo-sensors';
import { Alert, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  buildAccountInsights,
  filterAndSortAccounts,
  type AccountFilter,
  type AccountInsight,
} from '../services/accounts';
import { displayMoney, useDiscreet } from '../services/discreet';
import { useLedger } from '../services/navigation';
import { isAccountProtected, withProtectedFlag } from '../services/spendable';
import { money, type recordsView } from '../services/summary';
import { type as typography, useColors } from '../theme/tokens';
import {
  AccountSectionTransition,
  AccountToastBanner,
  AccountTypeModel3D,
} from './AccountModels3D';
import { SpendableVaultHero, VaultShield3D } from './SpendableVaultHero';
import { AppButton, EmptyState } from './kit';
import { Amount, Label, Problem, editor } from './ui';

const FILTER_ORDER: readonly AccountFilter[] = ['all', 'spendable', 'protected'];

/** Minimalist sliding 3-pill switch + single quiet "+" button. */
function MinimalAccountBar({
  filter,
  allCount,
  spendableCount,
  protectedCount,
  onChangeFilter,
  onAdd,
}: {
  filter: AccountFilter;
  allCount: number;
  spendableCount: number;
  protectedCount: number;
  onChangeFilter: (next: AccountFilter) => void;
  onAdd: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const [barWidth, setBarWidth] = useState(0);
  const idx = FILTER_ORDER.indexOf(filter);
  const progress = useSharedValue(idx);

  useEffect(() => {
    progress.value = reduced
      ? idx
      : withSpring(idx, { damping: 18, stiffness: 260 });
  }, [idx, progress, reduced]);

  const pillStyle = useAnimatedStyle(() => {
    const slot = barWidth > 6 ? (barWidth - 6) / 3 : 0;
    return {
      width: slot,
      transform: [{ translateX: progress.value * slot }],
    };
  });

  const labels: Record<AccountFilter, string> = {
    all: `All (${allCount})`,
    spendable: `Spendable (${spendableCount})`,
    protected: `Protected (${protectedCount})`,
  };

  return (
    <View style={styles.topBar}>
      <View
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
        style={[
          styles.segmented,
          { backgroundColor: c.metal, borderColor: c.edge },
        ]}
      >
        {barWidth > 6 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingPill,
              { backgroundColor: c.raised, borderColor: c.champagne },
              pillStyle,
            ]}
          />
        )}
        {FILTER_ORDER.map((item) => {
          const active = filter === item;
          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (active) return;
                void Haptics.selectionAsync().catch(() => {});
                onChangeFilter(item);
              }}
              style={styles.segmentBtn}
            >
              <Text
                numberOfLines={1}
                style={[
                  typography.tab,
                  { color: active ? c.champagne : c.secondary, fontWeight: active ? '700' : '600' },
                ]}
              >
                {labels[item]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <AppButton
        label="Add account"
        onPress={onAdd}
        icon={<SymbolView name={{ android: 'add' }} tintColor={c.ink} />}
      />
    </View>
  );
}

/**
 * Centered minimalist 3D Spotlight Stage for the selected account.
 * Pure Hick's Law: 1 3D model, 1 balance, 1 primary action, quiet links underneath.
 */
function AccountSpotlightStage({
  selected,
  tiltX,
  tiltY,
}: {
  selected: AccountInsight;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const [showActivity, setShowActivity] = useState(false);

  const a = selected.row.data;
  const showShield = selected.shielded && !a.isArchived;

  const pop = useSharedValue(1);
  const sheen = useSharedValue(0);

  useEffect(() => {
    setShowActivity(false);
  }, [selected.id]);

  useEffect(() => {
    if (reduced) {
      pop.value = 1;
      return;
    }
    pop.value = withSequence(
      withTiming(0.95, { duration: 75 }),
      withSpring(1, { damping: 14, stiffness: 240 }),
    );
    sheen.value = 0;
    sheen.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.quad) });
    return () => {
      cancelAnimation(pop);
      cancelAnimation(sheen);
    };
  }, [pop, reduced, selected.id, selected.shielded, sheen]);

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
    opacity: sheen.value > 0 && sheen.value < 1 ? 0.28 : 0,
    transform: [{ translateX: -140 + sheen.value * 420 }, { rotateZ: '20deg' }],
  }));

  const subtitle = a.isArchived
    ? 'Archived account'
    : selected.monthNetPaise > 0
      ? `+${money(selected.monthNetPaise)} this month`
      : selected.monthNetPaise < 0
        ? `-${money(Math.abs(selected.monthNetPaise))} this month`
        : selected.shielded
          ? 'Excluded from spendable cash'
          : 'Included in spendable cash';

  return (
    <Animated.View
      style={[
        styles.stage,
        {
          backgroundColor: c.metal,
          borderColor: showShield ? c.champagne : c.edge,
        },
        stageStyle,
      ]}
    >
      {/* Moving specular rim glint */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.stageGlint,
          { backgroundColor: showShield ? c.champagne : selected.theme.accent },
          glintStyle,
        ]}
      />
      {!reduced && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.stageSheen,
            { backgroundColor: showShield ? c.champagne : selected.theme.accent },
            sheenStyle,
          ]}
        />
      )}

      {/* 1. Uppercase eyebrow */}
      <Text
        style={[
          typography.tab,
          { color: showShield ? c.champagne : c.secondary, letterSpacing: 1.4, textTransform: 'uppercase' },
        ]}
      >
        {a.isArchived
          ? `${a.name} · Archived`
          : `${a.name} · ${showShield ? 'Protected' : selected.theme.label}`}
      </Text>

      {/* 2. Centered floating 3D Account Model */}
      <AccountTypeModel3D
        type={selected.type}
        size={84}
        animate={!a.isArchived}
        shielded={showShield}
      />

      {/* 3. Hero Balance + 1 quiet subtitle */}
      <View style={styles.stageCenterText}>
        <Amount hero align="center" value={a.balance} />
        <Label small>{subtitle}</Label>
      </View>

      {/* 4. Single Primary CTA + quiet inline text links */}
      {!a.isArchived && (
        <View style={styles.stageActions}>
          <View style={styles.fullWidth}>
            <AppButton
              label={`Transfer from ${a.name}`}
              onPress={() => router.push({ pathname: '/quick-add', params: { from: selected.id } })}
            />
          </View>

          <View style={styles.quietLinks}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Log expense from ${a.name}`}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                router.push({
                  pathname: '/quick-add',
                  params: { type: 'expense', upiAccount: selected.id },
                });
              }}
              style={styles.quietLinkBtn}
            >
              <Label small tone="champagne">+ Expense</Label>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit ${a.name}`}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                editor('accounts', selected.id);
              }}
              style={styles.quietLinkBtn}
            >
              <Label small>Edit →</Label>
            </Pressable>

            {selected.txCount > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Toggle recent activity for ${a.name}`}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  setShowActivity((v) => !v);
                }}
                style={styles.quietLinkBtn}
              >
                <Label small>{showActivity ? 'Hide ↑' : `Activity (${selected.txCount}) ↓`}</Label>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {a.isArchived && (
        <View style={styles.fullWidth}>
          <AppButton label="Edit" onPress={() => editor('accounts', selected.id)} />
        </View>
      )}

      {/* Optional Progressive-Disclosure Recent Activity (collapsed by default) */}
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
                  { color: tx.deltaPaise >= 0 ? c.champagne : c.coral, fontWeight: '600' },
                ]}
              >
                {`${tx.deltaPaise >= 0 ? '+' : '-'}${money(Math.abs(tx.deltaPaise))}`}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </Animated.View>
  );
}

/** Clean 2-column minimalist 3D account tile with whisper-quiet 1-tap shield corner icon. */
function MinimalAccountTile({
  insight,
  index,
  selected,
  onSelect,
  onLongPress,
  onToggleShield,
}: {
  insight: AccountInsight;
  index: number;
  selected: boolean;
  onSelect: () => void;
  onLongPress: () => void;
  onToggleShield: () => void;
}) {
  const c = useColors();
  const discreet = useDiscreet();
  const reduced = useReducedMotion();
  const a = insight.row.data;
  const showShield = insight.shielded && !a.isArchived;

  const enter = useSharedValue(reduced ? 1 : 0);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reduced) {
      enter.value = 1;
      return;
    }
    const delay = Math.min(index, 6) * 35;
    enter.value = withDelay(delay, withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }));
    return () => cancelAnimation(enter);
  }, [enter, index, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.tileWrap, animStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`Select ${a.name}, ${money(a.balance)}`}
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
        onLongPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          onLongPress();
        }}
        style={[
          styles.tileCard,
          {
            backgroundColor: selected ? c.raised : c.metal,
            borderColor: selected ? c.champagne : showShield ? c.champagne : c.edge,
          },
        ]}
      >
        <AccountTypeModel3D
          type={insight.type}
          size={46}
          animate={false}
          shielded={showShield}
        />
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
          {a.name}
        </Text>
        <Text
          numberOfLines={1}
          style={[typography.hint, typography.numeric, { color: c.secondary, textAlign: 'center' }]}
        >
          {displayMoney(a.balance, discreet)}
        </Text>
      </Pressable>

      {/* Whisper-quiet 1-tap shield icon in the top-right corner */}
      {!a.isArchived && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            insight.shielded
              ? `Remove shield from ${a.name}`
              : `Protect ${a.name} from spendable cash`
          }
          onPress={() => {
            void Haptics.selectionAsync().catch(() => {});
            onToggleShield();
          }}
          hitSlop={8}
          style={styles.cornerShieldBtn}
        >
          <VaultShield3D size={20} active={showShield} animate={false} />
        </Pressable>
      )}
    </Animated.View>
  );
}

/** Minimalist Hick's Law Accounts experience: 1 3D Stage + 3-choice switch + clean 2-col grid. */
export function Wallet({ s }: { s: ReturnType<typeof recordsView> }) {
  const c = useColors();
  const ledger = useLedger();
  const [filter, setFilter] = useState<AccountFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const focused = useIsFocused();
  const reduce = useReducedMotion();
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!focused || reduce) return;
    let live = true;
    let sub: ReturnType<typeof Gyroscope.addListener> | undefined;
    const stop = () => {
      sub?.remove();
      sub = undefined;
      x.value = 0;
      y.value = 0;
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
        const tilt = (v: number) =>
          withSpring(Math.min(4, Math.max(-4, v * 5)), { overshootClamping: true });
        sub = Gyroscope.addListener((event) => {
          if (Math.abs(event.x) < 0.04 && Math.abs(event.y) < 0.04) return;
          x.value = tilt(event.x);
          y.value = tilt(event.y);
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
  }, [focused, reduce, x, y]);

  function toggleShield(item: ReturnType<typeof recordsView>['accounts'][number]) {
    setError('');
    if (timerRef.current) clearTimeout(timerRef.current);
    try {
      const next = !isAccountProtected(item.data);
      ledger.save('accounts', withProtectedFlag(item.data, next), item.id);
      setFeedback(
        next
          ? `${item.data.name} shielded · Excluded from spendable cash`
          : `${item.data.name} unshielded · Included in spendable cash`,
      );
      timerRef.current = setTimeout(() => setFeedback(''), 2400);
    } catch {
      setFeedback('');
      setError('Could not update account shield. Try again.');
    }
  }

  const insights = useMemo(() => buildAccountInsights(s), [s]);
  const visible = useMemo(
    () => filterAndSortAccounts(insights, filter, '', 'order'),
    [insights, filter],
  );

  const selected = useMemo(
    () => visible.find((item) => item.id === selectedId) ?? visible[0] ?? null,
    [visible, selectedId],
  );

  return (
    <View style={styles.root}>
      <MinimalAccountBar
        filter={filter}
        allCount={s.accounts.length}
        spendableCount={s.spendable.spendableCount}
        protectedCount={s.spendable.protectedCount}
        onChangeFilter={(next) => {
          setFilter(next);
          setSelectedId(null);
        }}
        onAdd={() => editor('accounts')}
      />

      <SpendableVaultHero
        spendableBalancePaise={s.spendable.spendableBalancePaise}
        protectedBalancePaise={s.spendable.protectedBalancePaise}
        netWorthPaise={s.spendable.netWorthPaise}
        spendableCount={s.spendable.spendableCount}
        protectedCount={s.spendable.protectedCount}
        expense={s.expense}
        income={s.income}
        tiltX={x}
        tiltY={y}
      />

      {!!feedback && (
        <AccountToastBanner borderColor={c.champagne} backgroundColor={c.raised}>
          <VaultShield3D size={22} active={feedback.includes('shielded ·')} animate={false} />
          <Label small tone="champagne">
            {feedback}
          </Label>
        </AccountToastBanner>
      )}

      <Problem text={error} />

      <AccountSectionTransition transitionKey={filter}>
        {visible.length === 0 ? (
          <EmptyState
            title={
              filter === 'protected'
                ? 'No protected accounts'
                : filter === 'spendable'
                  ? 'No spendable accounts'
                  : 'No accounts'
            }
            message={
              filter === 'protected'
                ? 'Tap a shield icon on any account to keep it out of spendable cash.'
                : filter === 'spendable'
                  ? 'Unshield an account or add a new wallet.'
                  : 'Add an account to start tracking balances.'
            }
            action={filter !== 'all' ? { label: 'View all', onPress: () => setFilter('all') } : undefined}
          />
        ) : (
          <View style={styles.contentStack}>
            <View style={styles.grid}>
              {visible.map((insight, index) => (
                <MinimalAccountTile
                  key={insight.id}
                  insight={insight}
                  index={index}
                  selected={false}
                  onSelect={() =>
                    router.push({ pathname: '/account-ledger', params: { id: insight.id } })
                  }
                  onLongPress={() =>
                    Alert.alert(insight.row.data.name, 'Account options', [
                      {
                        text: 'Edit account',
                        onPress: () => editor('accounts', insight.id),
                      },
                      {
                        text: insight.shielded ? 'Remove shield' : 'Protect from spendable',
                        onPress: () => toggleShield(insight.row),
                      },
                      { text: 'Cancel', style: 'cancel' },
                    ])
                  }
                  onToggleShield={() => toggleShield(insight.row)}
                />
              ))}
            </View>
          </View>
        )}
      </AccountSectionTransition>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 16,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  segmented: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 3,
    position: 'relative',
  },
  slidingPill: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 3,
    borderRadius: 11,
    borderWidth: 1,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  contentStack: {
    gap: 16,
  },
  stage: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingVertical: 22,
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
  },
  stageGlint: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    width: '42%',
    height: 2,
  },
  stageSheen: {
    position: 'absolute',
    top: -30,
    width: 30,
    height: 300,
  },
  stageCenterText: {
    alignItems: 'center',
    gap: 4,
  },
  stageActions: {
    width: '100%',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  fullWidth: {
    width: '100%',
  },
  quietLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  quietLinkBtn: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 6,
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
    justifyContent: 'space-between',
    gap: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  tileWrap: {
    width: '48.2%',
    position: 'relative',
  },
  tileCard: {
    minHeight: 124,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  cornerShieldBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
