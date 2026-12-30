import { memo, startTransition, useCallback, useEffect, useDeferredValue, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { router, useIsFocused } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SEARCH_PRESETS, type SearchPresetId } from '../services/search';
import { displayMoney, useDiscreet } from '../services/discreet';
import { getAutoCaptureState, subscribeAutoCaptureState } from '../services/autoCapture';
import { extractTags } from '../services/tags';
import { useLedger } from '../services/navigation';
import { localDate } from '../services/model';
import { money, entryView, recordsView, recordsInsights, type Summary } from '../services/summary';
import { formatRunwayLabel } from '../services/burnRate';
import { PaceBar, PaceGaugeEmblem3D, paceTone } from './BurnRatePace3D';
import { CashbackLinkEmblem3D, CashbackSavingsMeter } from './CashbackVault3D';
import { CheckinBellEmblem3D } from './DailyCheckin3D';
import { ImpulseVaultEmblem3D } from './ImpulseVault3D';
import { SplitCoin3D } from './IouVaultHero';
import { HeatmapCubeEmblem3D, HeatmapMiniGrid } from './NoSpendHeatmap';
import { VaultShield3D } from './SpendableVaultHero';
import { UpiPrism3D } from './UpiQuickFill3D';
import { WrappedDeckEmblem3D } from './MoneyWrapped3D';
import {
  AnimatedCashflowBar,
  RecordsEntryTransition,
  RecordsSectionTransition,
  RecordsVaultHero3D,
  SearchLens3D,
  TransactionBadge3D,
  useRecordsGyroTilt,
  type LedgerMood,
} from './RecordsModels3D';
import { defaultWrappedPeriod, formatMonthLabel, isFirstOfMonth } from '../services/wrapped';
import { AppButton, AppInput } from './kit';
import { Amount, Choices, Label, Row } from './ui';
import { radius, type as typography, useColors } from '../theme/tokens';

type KindFilter = '' | 'expense' | 'income' | 'transfer';

type DisplayRecord = {
  row: Summary['records'][number];
  isFirstOfDay: boolean;
  dayTitle: string;
  dayNet: number;
};

const FILTER_ITEMS: readonly (readonly [KindFilter, string])[] = [
  ['', 'All'],
  ['expense', 'Expense'],
  ['income', 'Income'],
  ['transfer', 'Transfer'],
];

const SEARCH_TYPE_ITEMS: readonly (readonly [KindFilter, string])[] = [
  ['', 'All types'],
  ['expense', 'Expense'],
  ['income', 'Income'],
  ['transfer', 'Transfer'],
];

/** Zero-Intl, allocation-light 12h time formatter (avoids slow toLocaleTimeString in list rows). */
function formatShortTime(ts: string | number) {
  const d = new Date(ts);
  const ms = d.getTime();
  if (!Number.isFinite(ms)) return '';
  const h24 = d.getHours();
  const h12 = h24 % 12 || 12;
  const m = d.getMinutes();
  return `${h12}:${m < 10 ? '0' : ''}${m} ${h24 >= 12 ? 'pm' : 'am'}`;
}

function signedMoney(paise: number) {
  if (paise > 0) return '+' + money(paise);
  if (paise < 0) return '−' + money(Math.abs(paise));
  return money(0);
}

/** Borderless Hick's Law underline tab strip. */
const MinimalFilterStrip = memo(function MinimalFilterStrip({
  items,
  value,
  onChange,
}: {
  items: readonly (readonly [KindFilter, string])[];
  value: KindFilter;
  onChange: (next: KindFilter) => void;
}) {
  const c = useColors();
  return (
    <ScrollView
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.modeStrip}
    >
      {items.map(([id, label]) => {
        const active = id === value;
        return (
          <Pressable
            key={id || 'all'}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) void Haptics.selectionAsync().catch(() => {});
              onChange(id);
            }}
            style={({ pressed }) => [styles.modeTab, { opacity: pressed ? 0.68 : 1 }]}
          >
            <Text
              style={[
                typography.hint,
                {
                  color: active ? c.champagne : c.secondary,
                  fontWeight: active ? '700' : '500',
                },
              ]}
            >
              {label}
            </Text>
            <View
              style={[
                styles.modeUnderline,
                { backgroundColor: active ? c.champagne : 'transparent' },
              ]}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

/** Ultra-minimal borderless quick-action pill with 3D emblem (zero Reanimated hook overhead). */
const WhisperActionPill = memo(function WhisperActionPill({
  label,
  hintLabel,
  accent = false,
  icon,
  onPress,
}: {
  label: string;
  hintLabel: string;
  accent?: boolean;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hintLabel}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.whisperPill,
        {
          backgroundColor: c.metal,
          borderColor: accent ? c.champagne : c.raised,
          opacity: pressed ? 0.78 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      {icon}
      <Text
        numberOfLines={1}
        style={[
          typography.hint,
          { color: accent ? c.champagne : c.ink, fontWeight: '600' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
});

/** Minimalist 3D Hick's Law Hero + 3-Keycap Dock: UPI Fill, Who Owes Me, and Accounts. */
const RecordsHeroStage = memo(function RecordsHeroStage({ s }: { s: ReturnType<typeof recordsView> }) {
  const focused = useIsFocused();
  const c = useColors();
  const discreet = useDiscreet();
  const { tiltX, tiltY } = useRecordsGyroTilt(true);
  const mood: LedgerMood =
    s.records.length === 0 ? 'neutral' : s.income >= s.expense ? 'surplus' : 'deficit';

  const dockTiles: ShortcutTile[] = [
    {
      key: 'upi',
      title: 'UPI Fill',
      sub: 'From clipboard',
      hint: 'Quick-fill from UPI clipboard or share',
      icon: <UpiPrism3D size={34} animate={false} />,
      onPress: () => router.push('/upi-quick-fill'),
    },
    {
      key: 'ious',
      title: 'Who Owes Me',
      sub: 'Track splits',
      hint: 'View pending IOUs',
      icon: <SplitCoin3D size={34} animate={false} />,
      onPress: () => router.push('/ious'),
    },
    {
      key: 'accounts',
      title: 'Accounts',
      sub: 'See balances',
      hint: 'Open accounts and balances',
      icon: <VaultShield3D size={34} active={s.spendable.protectedCount > 0} animate={false} />,
      onPress: () => router.navigate('/accounts'),
    },
  ];

  return (
    <RecordsSectionTransition delay={0} style={{ gap: 16 }}>
      <View style={styles.framelessStage}>
        <RecordsVaultHero3D mood={mood} tiltX={tiltX} tiltY={tiltY} size={64} animate={focused} />
        <Text style={[typography.hint, typography.numeric, { color: c.secondary, textAlign: 'center' }]}>
          {`Out ${displayMoney(s.expense, discreet)}  ·  In ${displayMoney(s.income, discreet)}`}
        </Text>
        {(s.safe !== null || s.streak > 0) && (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            {s.safe !== null && (
              <Text
                style={[
                  typography.tab,
                  typography.numeric,
                  {
                    color: s.safe < 0 ? c.coral : c.champagne,
                    fontWeight: '700',
                  },
                ]}
              >
                {s.safe < 0
                  ? `Over budget by ${displayMoney(Math.abs(s.safe), discreet)}/day`
                  : `Safe today: ${displayMoney(s.safe, discreet)}`}
              </Text>
            )}
            {s.streak > 0 && (
              <Text style={[typography.tab, { color: c.secondary, fontWeight: '600' }]}>
                {`· ${s.streak}d streak`}
              </Text>
            )}
          </View>
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {dockTiles.map((tile, idx) => (
          <View key={tile.key} style={{ flex: 1 }}>
            <ShortcutTileCard tile={tile} index={idx} />
          </View>
        ))}
      </View>
    </RecordsSectionTransition>
  );
});

type ShortcutTile = {
  key: string;
  title: string;
  sub: string;
  hint: string;
  accent?: boolean;
  icon: React.ReactNode;
  onPress: () => void;
};

/** 3D shortcut tile: staggered spring entrance, perspective tilt + lift on press, floating emblem. */
const ShortcutTileCard = memo(function ShortcutTileCard({ tile, index }: { tile: ShortcutTile; index: number }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const enter = useSharedValue(reduced ? 1 : 0);
  const press = useSharedValue(0);
  const bob = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    enter.value = withDelay(index * 60, withSpring(1, { damping: 14, stiffness: 150 }));
    return () => {
      cancelAnimation(enter);
    };
  }, [enter, index, reduced]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [
      { perspective: 600 },
      { translateY: (1 - enter.value) * 18 },
      { scale: (0.9 + 0.1 * enter.value) * (1 - 0.05 * press.value) },
      { rotateX: `${press.value * 8}deg` },
      { rotateY: `${(1 - enter.value) * -25 + press.value * -6}deg` },
    ],
  }));
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -3 * bob.value }, { scale: 1 + 0.12 * press.value }],
  }));

  return (
    <Animated.View style={cardStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tile.hint}
        onPressIn={() => { if (!reduced) press.value = withSpring(1, { damping: 12, stiffness: 260 }); }}
        onPressOut={() => { if (!reduced) press.value = withSpring(0, { damping: 10, stiffness: 180 }); }}
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          tile.onPress();
        }}
        style={[
          styles.shortcutTile,
          { backgroundColor: c.metal, borderColor: tile.accent ? c.champagne : c.raised },
        ]}
      >
        <View style={[styles.shortcutGlow, { backgroundColor: tile.accent ? c.champagne : c.raised }]} />
        <Animated.View style={[styles.shortcutIcon, iconStyle]}>{tile.icon}</Animated.View>
        <Text numberOfLines={1} style={[typography.hint, { color: tile.accent ? c.champagne : c.ink, fontWeight: '700' }]}>
          {tile.title}
        </Text>
        <Text numberOfLines={2} style={[typography.tab, { color: c.secondary }]}>{tile.sub}</Text>
      </Pressable>
    </Animated.View>
  );
});

/** Memoized shortcut rail: big, labelled, tappable tiles with a one-line description each. */
const WhisperQuickActions = memo(function WhisperQuickActions({ s }: { s: ReturnType<typeof recordsInsights> }) {
  const c = useColors();
  const ledger = useLedger();
  const [autoCapturePending, setAutoCapturePending] = useState(
    () => getAutoCaptureState(ledger.cache.uid).queue.length,
  );
  useEffect(() => {
    setAutoCapturePending(getAutoCaptureState(ledger.cache.uid).queue.length);
    return subscribeAutoCaptureState(() => {
      setAutoCapturePending(getAutoCaptureState(ledger.cache.uid).queue.length);
    });
  }, [ledger.cache.uid]);
  const tiles: ShortcutTile[] = [];
  if (isFirstOfMonth()) {
    tiles.push({
      key: 'wrapped', title: `${formatMonthLabel(defaultWrappedPeriod(s.period))} Wrapped`,
      sub: 'Your monthly recap', hint: 'Open Monthly Money Wrapped recap', accent: true,
      icon: <WrappedDeckEmblem3D size={44} animate={false} />, onPress: () => router.push('/money-wrapped'),
    });
  }
  tiles.push(
    {
      key: 'add', title: 'Add entry', sub: 'Log spend or income',
      hint: 'Add a new entry', accent: true,
      icon: <SplitCoin3D size={44} animate={false} />, onPress: () => router.push('/quick-add'),
    },
    {
      key: 'auto-capture',
      title: 'Auto-capture',
      sub: autoCapturePending > 0 ? `${autoCapturePending} to review` : 'UPI & bank alerts',
      hint: 'Configure automatic expense and income capture',
      accent: autoCapturePending > 0,
      icon: <UpiPrism3D size={44} active={autoCapturePending > 0} animate={false} />,
      onPress: () => router.push('/auto-capture'),
    },
    {
      key: 'upi', title: 'Paste UPI', sub: 'Fill from copied text',
      hint: 'Fill transaction from copied UPI snippet', accent: true,
      icon: <UpiPrism3D size={44} active animate={false} />, onPress: () => router.push('/upi-quick-fill'),
    },
    {
      key: 'checkin', title: '10 PM Check-In',
      sub: s.checkin.enabled ? 'Reminder is on' : 'Tap to set reminder',
      hint: 'Configure 10 PM daily check-in reminder', accent: s.checkin.enabled,
      icon: <CheckinBellEmblem3D size={44} active={s.checkin.enabled} animate={false} />,
      onPress: () => router.push('/daily-checkin'),
    },
    {
      key: 'ious', title: 'IOUs',
      sub: s.ious.pendingTotalPaise > 0 ? `${money(s.ious.pendingTotalPaise)} pending` : 'Who owes me',
      hint: 'View IOUs', accent: s.ious.pendingTotalPaise > 0,
      icon: <SplitCoin3D size={44} animate={false} />, onPress: () => router.push('/ious'),
    },
  );
  return (
    <RecordsSectionTransition delay={25}>
      <Text style={[typography.hint, styles.shortcutHeading, { color: c.secondary }]}>Shortcuts</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={136}
        snapToAlignment="start"
        contentContainerStyle={styles.whisperStrip}
      >
        {tiles.map((tile, i) => <ShortcutTileCard key={tile.key} tile={tile} index={i} />)}
      </ScrollView>
    </RecordsSectionTransition>
  );
});

/** Memoized Horizontal Pulse Carousel — 1 card visible at a time, zero idle emblem loops. */
const PulseCarousel = memo(function PulseCarousel({
  s,
  cardWidth,
}: {
  s: ReturnType<typeof recordsInsights>;
  cardWidth: number;
}) {
  const c = useColors();
  return (
    <RecordsSectionTransition delay={50}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={cardWidth + 10}
        snapToAlignment="start"
        contentContainerStyle={styles.pulseRail}
      >
        {/* Pulse 1: Budget & Burn-Rate Pace */}
        <View
          style={[
            styles.pulseCard,
            {
              width: cardWidth,
              backgroundColor: c.metal,
              borderTopColor: c.champagne,
              borderColor: c.raised,
            },
          ]}
        >
          <Row>
            <Label tone="champagne">
              {!s.limit
                ? 'Set a monthly budget'
                : !s.current
                  ? 'Remaining ' + money(s.limit - s.expense)
                  : s.expense > s.limit
                    ? 'Over budget by ' + money(s.expense - s.limit)
                    : 'Safe today: ' + money(s.safe)}
            </Label>
            {s.limit > 0 ? (
              <AppButton
                label="Pace"
                hintLabel="Open burn-rate pace breakdown"
                onPress={() => router.push('/burn-rate')}
              />
            ) : (
              <AppButton label="Set budget" onPress={() => router.navigate('/budgets')} />
            )}
          </Row>
          {s.limit > 0 && s.burnRate.overall && (() => {
            const focusPace = s.burnRate.worstCategory ?? s.burnRate.overall;
            return (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <PaceGaugeEmblem3D
                    size={36}
                    status={focusPace.status}
                    usedPct={focusPace.usedPct}
                    elapsedPct={s.burnRate.clock.elapsedPct}
                    animate={false}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Label
                      small
                      tone={s.burnRate.worstCategory ? paceTone(focusPace.status) : 'secondary'}
                    >
                      {focusPace.headline}
                    </Label>
                    <Label small tone={paceTone(focusPace.status)}>
                      {`${formatRunwayLabel(focusPace, s.burnRate.clock)} · Safe ${money(focusPace.safeDailyPaise)}/day`}
                    </Label>
                  </View>
                </View>
                <PaceBar item={focusPace} clock={s.burnRate.clock} animate={false} />
              </View>
            );
          })()}
        </View>

        {/* Pulse 2: No-Spend Heatmap */}
        <View
          style={[
            styles.pulseCard,
            {
              width: cardWidth,
              backgroundColor: c.metal,
              borderTopColor: c.raised,
              borderColor: c.raised,
            },
          ]}
        >
          <Row>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <HeatmapCubeEmblem3D
                size={32}
                noSpendRatePct={s.heatmap.noSpendRatePct}
                animate={false}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[typography.body, { color: c.ink, fontWeight: '600' }]}>
                  No-spend heatmap
                </Text>
                <Label small>
                  {s.heatmap.elapsedDays > 0
                    ? `${s.heatmap.noSpendCount} of ${s.heatmap.elapsedDays} days ₹0 · ${s.heatmap.currentNoSpendStreak}d streak`
                    : 'Month has not started'}
                </Label>
              </View>
            </View>
            <AppButton
              label="Heatmap"
              hintLabel="Open monthly no-spend day heatmap"
              onPress={() => router.push('/no-spend-heatmap')}
            />
          </Row>
          <HeatmapMiniGrid heatmap={s.heatmap} />
        </View>

        {/* Pulse 3: Net-Spend Cashback */}
        <View
          style={[
            styles.pulseCard,
            {
              width: cardWidth,
              backgroundColor: c.metal,
              borderTopColor: c.raised,
              borderColor: c.raised,
            },
          ]}
        >
          <Row>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <CashbackLinkEmblem3D
                size={32}
                active={
                  s.cashback.totalLinkedPaise > 0 || s.cashback.unlinkedCandidates.length > 0
                }
                animate={false}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[typography.body, { color: c.ink, fontWeight: '600' }]}>
                  Net-spend cashback
                </Text>
                <Label small>
                  {s.cashback.totalLinkedPaise > 0
                    ? `${money(s.cashback.totalLinkedPaise)} cashback linked · Net spend ${money(s.expense)}`
                    : s.cashback.unlinkedCandidates.length > 0
                      ? `${s.cashback.unlinkedCandidates.length} wallet cashback ready`
                      : 'Tie wallet cashback'}
                </Label>
              </View>
            </View>
            <AppButton
              label={s.cashback.totalLinkedPaise > 0 ? 'Manage' : 'Link'}
              hintLabel="Link wallet cashback to expenses"
              onPress={() => router.push('/cashback-link')}
            />
          </Row>
          {s.cashback.totalLinkedPaise > 0 && s.cashback.grossExpensePaise > 0 && (
            <CashbackSavingsMeter
              grossPaise={s.cashback.grossExpensePaise}
              netPaise={s.cashback.netExpensePaise}
            />
          )}
        </View>

        {/* Pulse 4: Impulse Vault */}
        <View
          style={[
            styles.pulseCard,
            {
              width: cardWidth,
              backgroundColor: c.metal,
              borderTopColor: c.raised,
              borderColor: c.raised,
            },
          ]}
        >
          <Row>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <ImpulseVaultEmblem3D
                size={32}
                active={s.impulses.readyCount > 0 || s.impulses.totalSavedPaise > 0}
                animate={false}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[typography.body, { color: c.ink, fontWeight: '600' }]}>
                  Impulse vault
                </Text>
                <Label small>
                  {s.impulses.readyCount > 0
                    ? `${s.impulses.readyCount} ready to skip`
                    : s.impulses.coolingCount > 0
                      ? `${s.impulses.coolingCount} cooling · ${money(s.impulses.coolingTotalPaise)}`
                      : s.impulses.totalSavedPaise > 0
                        ? `${money(s.impulses.totalSavedPaise)} saved by waiting`
                        : 'Pause buys for 48h'}
                </Label>
              </View>
            </View>
            <AppButton
              label="Open vault"
              hintLabel="Open 48-hour impulse cool-down vault"
              onPress={() => router.push('/impulse-vault')}
            />
          </Row>
        </View>
      </ScrollView>
    </RecordsSectionTransition>
  );
});

/** Lightweight frameless transaction row (zero per-row Reanimated hooks for locked 60/120fps scroll). */
const EntryRow = memo(function EntryRow({
  s,
  row,
  pending,
  timeStr,
}: {
  s: ReturnType<typeof entryView>;
  row: Summary['records'][number];
  pending: boolean;
  timeStr?: string;
}) {
  const ledger = useLedger();
  const c = useColors();
  const [expanded, setExpanded] = useState(false);

  const { id, data: t } = row;
  const edit = useCallback(() => {
    setExpanded(false);
    router.push({ pathname: '/quick-add', params: { id } });
  }, [id]);

  const remove = useCallback(
    () =>
      Alert.alert('Delete entry?', money(t.amountPaise) + ' · ' + s.account(t.accountId), [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            try {
              ledger.save('transactions', { ...t, deletedAt: Date.now() }, id);
              if (t.type === 'expense') {
                for (const row of ledger.cache.list('transactions')) {
                  if (!row.data.deletedAt && row.data.type === 'income' && row.data.linkedExpenseId === id) {
                    ledger.save('transactions', { ...row.data, linkedExpenseId: null }, row.id);
                  }
                }
                for (const iou of ledger.cache.list('ious')) {
                  if (!iou.data.deletedAt && iou.data.transactionId === id) {
                    ledger.save('ious', { ...iou.data, deletedAt: Date.now() }, iou.id);
                  }
                }
              }
              setExpanded(false);
            } catch {
              Alert.alert('Could not delete entry. Try again.');
            }
          },
        },
      ]),
    [id, ledger, s, t],
  );

  const renderRightActions = useCallback(
    () => (
      <View style={[styles.swipeActions, { backgroundColor: c.canvas }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit"
          onPress={edit}
          style={({ pressed }) => ({
            minWidth: 64,
            minHeight: 48,
            paddingHorizontal: 14,
            borderRadius: radius.card,
            backgroundColor: c.champagne,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.78 : 1,
          })}
        >
          <Text style={[typography.hint, { color: c.canvas, fontWeight: '700' }]}>Edit</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete"
          onPress={remove}
          style={({ pressed }) => ({
            minWidth: 68,
            minHeight: 48,
            paddingHorizontal: 14,
            borderRadius: radius.card,
            backgroundColor: c.coral,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.78 : 1,
          })}
        >
          <Text style={[typography.hint, { color: c.canvas, fontWeight: '700' }]}>Delete</Text>
        </Pressable>
      </View>
    ),
    [c.canvas, c.champagne, c.coral, edit, remove],
  );

  const expenseLink = t.type === 'expense' ? s.cashback.byExpense.get(id) : undefined;
  const incomeLink = t.type === 'income' ? s.cashback.byCashback.get(id) : undefined;
  const isCashbackCandidate =
    expanded && t.type === 'income' && s.cashback.unlinkedCandidates.some((item) => item.id === id);
  const label =
    t.type === 'transfer'
      ? s.account(t.accountId) + ' → ' + s.account(t.toAccountId)
      : s.category(t.categoryId);

  const cashbackAction = expenseLink
    ? {
        label: 'Link cashback',
        onPress: () => {
          setExpanded(false);
          router.push({ pathname: '/cashback-link', params: { expenseId: id } });
        },
      }
    : incomeLink
      ? {
          label: 'Change link',
          onPress: () => {
            setExpanded(false);
            router.push({ pathname: '/cashback-link', params: { cashbackId: id } });
          },
        }
      : isCashbackCandidate
        ? {
            label: 'Link to expense',
            onPress: () => {
              setExpanded(false);
              router.push({ pathname: '/cashback-link', params: { cashbackId: id } });
            },
          }
        : null;

  const amountTone =
    t.type === 'income' ? c.champagne : t.type === 'transfer' ? c.secondary : c.ink;
  const resolvedTime = timeStr ?? formatShortTime(t.occurredAt);
  const metaText = [
    t.type === 'transfer' ? 'Transfer' : s.account(t.accountId),
    resolvedTime,
    t.note,
  ]
    .filter(Boolean)
    .join(' · ');

  const discreet = useDiscreet();

  return (
    <Swipeable
      renderRightActions={renderRightActions}
      overshootRight={false}
      friction={2}
      rightThreshold={40}
    >
      <View
        style={[
          styles.entryRowWrap,
          {
            backgroundColor: expanded ? c.metal : c.canvas,
            borderBottomColor: c.raised,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Toggle entry actions"
          accessibilityState={{ expanded }}
          onPress={() => {
            void Haptics.selectionAsync().catch(() => {});
            setExpanded((prev) => !prev);
          }}
          style={({ pressed }) => [
            styles.entryPressable,
            pressed && { opacity: 0.78, transform: [{ scale: 0.988 }] },
          ]}
        >
          <TransactionBadge3D kind={t.type} size={36} />
          <View style={styles.entryMain}>
            <View style={styles.entryTopRow}>
              <Text numberOfLines={1} style={[typography.body, styles.entryTitle, { color: c.ink }]}>
                {label}
              </Text>
              <Text
                style={[
                  typography.body,
                  typography.numeric,
                  { color: amountTone, fontWeight: '700' },
                ]}
              >
                {discreet
                  ? displayMoney(t.amountPaise, true)
                  : `${t.type === 'expense' ? '−' : t.type === 'income' ? '+' : '↔'}${money(t.amountPaise)}`}
              </Text>
            </View>
            <Text numberOfLines={1} style={[typography.hint, { color: c.secondary }]}>
              {metaText}
            </Text>
            {(expenseLink || incomeLink || pending) && (
              <View style={styles.whisperMetaRow}>
                {expenseLink && (
                  <Text style={[typography.tab, { color: c.champagne }]}>
                    {`Net ${money(expenseLink.netPaise)} (−${money(expenseLink.appliedPaise)} cashback)`}
                  </Text>
                )}
                {incomeLink && (
                  <Text style={[typography.tab, { color: c.champagne }]}>Linked cashback</Text>
                )}
                {pending && (
                  <Text style={[typography.tab, { color: c.amber }]}>Pending</Text>
                )}
              </View>
            )}
          </View>
        </Pressable>

        {expanded && (
          <View style={[styles.inlineActions, { borderTopColor: c.raised }]}>
            <AppButton label="Edit" onPress={edit} />
            {cashbackAction && (
              <AppButton label={cashbackAction.label} onPress={cashbackAction.onPress} />
            )}
            <AppButton label="Delete" onPress={remove} />
          </View>
        )}
      </View>
    </Swipeable>
  );
});

const RecordsTools = memo(function RecordsTools({ entry, cardWidth }: {
  entry: ReturnType<typeof recordsView>;
  cardWidth: number;
}) {
  const { cache } = useLedger();
  const insights = recordsInsights(cache, entry);
  return <>
    <WhisperQuickActions s={insights} />
    <PulseCarousel s={insights} cardWidth={cardWidth} />
  </>;
});

export function RecordsFeed({ header }: { header: React.ReactElement | null }) {
  const ledger = useLedger();
  const { cache } = ledger;
  const s = recordsView(cache);
  const pending = cache.pendingIds();
  const onRefresh = useCallback(() => {
    void ledger.sync();
  }, [ledger]);
  return (
    <RecordsFeedBody
      header={header}
      s={s}
      pending={pending}
      refreshing={ledger.status === 'Syncing…'}
      onRefresh={onRefresh}
    />
  );
}

/**
 * Isolated feed body: switching `kindFilter` never recomputes `view(cache)` or
 * rescans SQLite `pendingIds()`, and never re-renders the 3D Hero or Pulse Carousel.
 */
const RecordsFeedBody = memo(function RecordsFeedBody({
  header,
  s,
  pending,
  refreshing,
  onRefresh,
}: {
  header: React.ReactElement | null;
  s: ReturnType<typeof recordsView>;
  pending: Set<string>;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [panel, setPanel] = useState<'tools' | 'filter' | null>(null);
  const [kindFilter, setKindFilter] = useState<KindFilter>('');

  const handleFilterChange = useCallback((next: KindFilter) => {
    setPanel(null);
    startTransition(() => {
      setKindFilter(next);
    });
  }, []);

  const displayRows = useMemo(() => {
    const today = localDate();
    const yesterday = localDate(new Date(Date.now() - 86400000));
    const filtered = kindFilter ? s.records.filter((r) => r.data.type === kindFilter) : s.records;

    const dayNetByDate = new Map<string, number>();
    const dates = new Array<string>(filtered.length);

    for (let i = 0; i < filtered.length; i++) {
      const t = filtered[i].data;
      const d = localDate(new Date(t.occurredAt));
      dates[i] = d;
      const delta = t.type === 'income' ? t.amountPaise : t.type === 'expense' ? -t.amountPaise : 0;
      dayNetByDate.set(d, (dayNetByDate.get(d) ?? 0) + delta);
    }

    const rows: DisplayRecord[] = new Array(filtered.length);
    for (let i = 0; i < filtered.length; i++) {
      const row = filtered[i];
      const d = dates[i];
      rows[i] = {
        row,
        isFirstOfDay: i === 0 || d !== dates[i - 1],
        dayTitle: d === today ? 'TODAY' : d === yesterday ? 'YESTERDAY' : d,
        dayNet: dayNetByDate.get(d) ?? 0,
      };
    }

    return rows;
  }, [kindFilter, s.records]);

  const pulseCardWidth = Math.max(264, Math.min(316, width - 52));

  const keyExtractor = useCallback((item: DisplayRecord) => item.row.id, []);

  const renderItem = useCallback(
    ({ item, index }: { item: DisplayRecord; index: number }) => (
      <RecordsEntryTransition index={index}>
        <View>
          {item.isFirstOfDay && (
            <View style={[styles.dayHeader, index > 0 && { paddingTop: 18 }]}>
              <Text style={[typography.tab, { color: c.secondary, letterSpacing: 0.4 }]}>
                {item.dayTitle}
              </Text>
              {item.dayNet !== 0 && (
                <Text
                  style={[
                    typography.tab,
                    typography.numeric,
                    { color: item.dayNet > 0 ? c.champagne : c.secondary },
                  ]}
                >
                  {signedMoney(item.dayNet)}
                </Text>
              )}
            </View>
          )}
          <EntryRow
            s={s}
            row={item.row}
            pending={pending.has(item.row.id)}
          />
        </View>
      </RecordsEntryTransition>
    ),
    [c.champagne, c.secondary, pending, s],
  );

  const listHeader = useMemo(
    () => (
      <View style={{ gap: 16, marginBottom: 10 }}>
        {header}
        <RecordsHeroStage s={s} />
        <MinimalFilterStrip value={kindFilter} onChange={handleFilterChange} items={FILTER_ITEMS} />
      </View>
    ),
    [handleFilterChange, header, kindFilter, s],
  );

  const listEmpty = useMemo(
    () => (
      <RecordsSectionTransition delay={60} style={styles.emptyStage}>
        <Text accessibilityRole="header" style={[typography.section, { color: c.ink }]}>
          {kindFilter ? 'No matching entries' : 'No entries'}
        </Text>
        <Text style={[typography.hint, { color: c.secondary, textAlign: 'center' }]}>
          {kindFilter
            ? `No ${kindFilter} entries logged this month.`
            : 'Tap + to log your first expense or income.'}
        </Text>
        {!!kindFilter && (
          <AppButton label="Show all" onPress={() => handleFilterChange('')} />
        )}
      </RecordsSectionTransition>
    ),
    [c.ink, c.secondary, handleFilterChange, kindFilter],
  );

  return (
    <FlatList
      data={displayRows}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={listEmpty}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={c.champagne}
        />
      }
      contentContainerStyle={{ paddingTop: 8, paddingBottom: 96 }}
      showsVerticalScrollIndicator={false}
      initialNumToRender={10}
      maxToRenderPerBatch={8}
      windowSize={7}
      updateCellsBatchingPeriod={30}
      removeClippedSubviews={Platform.OS === 'android'}
    />
  );
});

export function SearchResults() {
  const { cache } = useLedger();
  const s = useMemo(() => entryView(cache), [cache]);
  const allRecords = useMemo(
    () =>
      (cache.allTransactions?.() ?? s.records)
        .filter((r) => !r.data.deletedAt)
        .sort((a, b) => b.data.occurredAt.localeCompare(a.data.occurredAt)),
    [cache, s.records],
  );
  const pending = useMemo(() => cache.pendingIds(), [cache]);
  return <SearchFilters s={s} allRecords={allRecords} pending={pending} />;
}

// Pre-indexes records once so typing filters with zero Date/string allocations per keystroke.
function SearchFilters({
  s,
  allRecords,
  pending,
}: {
  s: ReturnType<typeof entryView>;
  allRecords: ReturnType<typeof entryView>['records'];
  pending: Set<string>;
}) {
  const c = useColors();
  const [query, setQuery] = useState('');
  const [account, setAccount] = useState('');
  const [category, setCategory] = useState('');
  const [kind, setKind] = useState<KindFilter>('');
  const [preset, setPreset] = useState<SearchPresetId | null>(null);
  const [allMonths, setAllMonths] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [limit, setLimit] = useState(40);

  const sourceRecords = allMonths ? allRecords : s.records;
  const indexed = useMemo(
    () =>
      sourceRecords.map((row) => {
        const t = row.data;
        return {
          row,
          date: localDate(new Date(t.occurredAt)),
          timeStr: formatShortTime(t.occurredAt),
          resolvedCategory: s.resolve(t.categoryId ?? ''),
          hasTag: extractTags(t.note).length > 0,
          haystack: [
            t.note,
            s.account(t.accountId),
            s.category(t.categoryId),
            t.toAccountId ? s.account(t.toAccountId) : '',
          ]
            .join(' ')
            .toLowerCase(),
        };
      }),
    [s, sourceRecords],
  );

  const invalid =
    [start, end].some(
      (d) =>
        d &&
        (!/^\d{4}-\d\d-\d\d$/.test(d) ||
          !Number.isFinite(Date.parse(d)) ||
          new Date(d).toISOString().slice(0, 10) !== d),
    ) ||
    (start && end && start > end);

  // Deferred: keystrokes stay instant while the list re-filters at low priority.
  const term = useDeferredValue(query).trim().toLowerCase();
  const matches = useMemo(
    () =>
      indexed.filter(({ row: { data: t }, date, resolvedCategory, hasTag, haystack }) => {
        if (preset === 'big' && (t.type !== 'expense' || t.amountPaise < 100000)) return false;
        if (preset === 'upi' && !/upi|gpay|phonepe|paytm/i.test(haystack)) return false;
        if (preset === 'cashback' && !t.linkedExpenseId && !/cashback|refund/i.test(t.note))
          return false;
        if (preset === 'tagged' && !hasTag) return false;
        return (
          (!start || date >= start) &&
          (!end || date <= end) &&
          (!kind || t.type === kind) &&
          (!account || t.accountId === account || t.toAccountId === account) &&
          (!category || resolvedCategory === category) &&
          (!term || haystack.includes(term))
        );
      }),
    [account, category, end, indexed, kind, preset, start, term],
  );

  const extraFilterCount = [account, category, start, end].filter(Boolean).length;
  const hasAnyFilter = Boolean(query || kind || preset || allMonths || extraFilterCount > 0);
  const matchedNet = useMemo(
    () =>
      matches.reduce((sum, { row: { data: t } }) => {
        if (t.type === 'income') return sum + t.amountPaise;
        if (t.type === 'expense') return sum - t.amountPaise;
        return sum;
      }, 0),
    [matches],
  );

  return (
    <View style={{ gap: 18 }}>
      <Animated.View entering={FadeInDown.duration(200)}>
        <View
          style={[
            styles.searchBar,
            { backgroundColor: c.metal, borderColor: searchFocused ? c.champagne : c.raised },
          ]}
        >
          <SearchLens3D size={30} />
          <TextInput
            accessibilityLabel={'Search ' + s.period}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            placeholder={allMonths ? 'Search all cached months' : `Search ${s.period}`}
            placeholderTextColor={c.secondary}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="never"
            style={[typography.body, styles.searchInput, { color: c.ink }]}
          />
          {query ? (
            <Animated.View entering={ZoomIn.duration(160)}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search text"
                hitSlop={12}
                onPress={() => setQuery('')}
                style={[styles.clearBtn, { backgroundColor: c.raised }]}
              >
                <Text style={[typography.hint, { color: c.ink, fontWeight: '700' }]}>✕</Text>
              </Pressable>
            </Animated.View>
          ) : null}
        </View>
      </Animated.View>

      <MinimalFilterStrip value={kind} onChange={setKind} items={SEARCH_TYPE_ITEMS} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: allMonths }}
          onPress={() => setAllMonths((v) => !v)}
          style={{
            minHeight: 44,
            paddingHorizontal: 12,
            borderRadius: 999,
            justifyContent: 'center',
            backgroundColor: allMonths ? c.champagne : c.raised,
          }}
        >
          <Text style={[typography.hint, { color: allMonths ? c.canvas : c.ink, fontWeight: '600' }]}>
            {allMonths ? 'All months' : s.period}
          </Text>
        </Pressable>
        {SEARCH_PRESETS.map((p) => {
          const active = preset === p.id;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setPreset(active ? null : p.id)}
              style={{
                minHeight: 44,
                paddingHorizontal: 12,
                borderRadius: 999,
                justifyContent: 'center',
                backgroundColor: active ? c.champagne : c.raised,
              }}
            >
              <Text style={[typography.hint, { color: active ? c.canvas : c.secondary, fontWeight: '600' }]}>
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.quietRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowMore((prev) => !prev)}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={[typography.hint, { color: c.secondary, fontWeight: '600' }]}>
            {showMore
              ? 'Hide filters'
              : extraFilterCount > 0
                ? `More filters (${extraFilterCount})`
                : 'More filters'}
          </Text>
        </Pressable>
        {hasAnyFilter && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear filters"
            style={{ minHeight: 44, justifyContent: 'center' }}
            onPress={() => {
              setQuery('');
              setKind('');
              setAccount('');
              setCategory('');
              setStart('');
              setEnd('');
              setPreset(null);
              setAllMonths(false);
            }}
          >
            <Text style={[typography.hint, { color: c.champagne, fontWeight: '600' }]}>Reset</Text>
          </Pressable>
        )}
      </View>

      {showMore && (
        <View
          style={[
            styles.moreFiltersBox,
            { backgroundColor: c.metal, borderColor: c.raised },
          ]}
        >
          <Choices
            value={account}
            onChange={setAccount}
            items={[['', 'All accounts'], ...s.accounts.map((a) => [a.id, a.data.name] as const)]}
          />
          <Choices
            value={category}
            onChange={setCategory}
            items={[
              ['', 'All categories'],
              ...s.categories.map((a) => [a.id, a.data.name] as const),
            ]}
          />
          <AppInput label="From (YYYY-MM-DD)" value={start} onChangeText={setStart} />
          <AppInput
            label="To (YYYY-MM-DD)"
            error={invalid ? 'Check the date range.' : undefined}
            value={end}
            onChangeText={setEnd}
          />
        </View>
      )}

      {!invalid && (
        <>
          <View style={[styles.searchSummaryRow, { borderBottomColor: c.raised }]}>
            <Label small>{`${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`}</Label>
            <Text
              style={[
                typography.hint,
                typography.numeric,
                { color: matchedNet >= 0 ? c.champagne : c.ink, fontWeight: '700' },
              ]}
            >
              {signedMoney(matchedNet)}
            </Text>
          </View>

          {matches.length ? (
            <View>
              {matches.slice(0, limit).map(({ row, timeStr }, i) => (
                <RecordsEntryTransition key={row.id} index={i}>
                  <EntryRow s={s} row={row} pending={pending.has(row.id)} timeStr={timeStr} />
                </RecordsEntryTransition>
              ))}
              {matches.length > limit && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setLimit((n) => n + 40)}
                  style={styles.quietRow}
                >
                  <Text style={[typography.hint, { color: c.champagne, fontWeight: '600' }]}>
                    {`Show more (${matches.length - limit})`}
                  </Text>
                </Pressable>
              )}
            </View>
          ) : (
            <Animated.View entering={FadeIn.duration(180)} style={styles.emptyStage}>
              <SearchLens3D size={64} />
              <Label>{allMonths ? 'No matching entries found.' : 'No matching entries this month.'}</Label>
            </Animated.View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radius.control,
  },
  searchInput: { flex: 1, minHeight: 48 },
  clearBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  framelessStage: {
    alignItems: 'center',
    paddingTop: 4,
    gap: 8,
  },
  stageNumbers: {
    alignItems: 'center',
    gap: 6,
    width: '100%',
  },
  stageBarWrap: {
    width: '100%',
    maxWidth: 220,
    marginTop: 2,
  },
  spendableStrip: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 14,
    marginTop: 6,
    borderTopWidth: 1,
    minHeight: 52,
  },
  spendableLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  whisperStrip: {
    gap: 8,
    paddingVertical: 2,
  },
  shortcutHeading: { opacity: 0.7, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6, textTransform: 'uppercase' },
  shortcutTile: {
    width: '100%', minHeight: 108, padding: 12, gap: 4, borderRadius: 18, borderWidth: 1,
    borderBottomWidth: 4, overflow: 'hidden',
  },
  shortcutGlow: { position: 'absolute', top: -28, right: -28, width: 84, height: 84, borderRadius: 42, opacity: 0.18 },
  shortcutIcon: { height: 40, justifyContent: 'center', marginBottom: 2 },
  whisperPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  pulseRail: {
    gap: 10,
    paddingVertical: 2,
  },
  pulseCard: {
    borderRadius: radius.card,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderTopWidth: 1.5,
    justifyContent: 'center',
  },
  disclosure: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6 },
  filterHeader: {
    flexWrap: 'wrap',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modeStrip: {
    gap: 18,
    alignItems: 'center',
  },
  modeTab: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  modeUnderline: {
    height: 2,
    width: '100%',
    borderRadius: 1,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 6,
  },
  entryRowWrap: {
    borderBottomWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  entryPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  entryMain: {
    flex: 1,
    gap: 2,
  },
  entryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  entryTitle: {
    flex: 1,
    fontWeight: '600',
  },
  whisperMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  inlineActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  swipeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 8,
  },
  emptyStage: {
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 10,
  },
  moreFiltersBox: {
    borderRadius: 14,
    padding: 12,
    gap: 12,
    borderWidth: 1,
  },
  searchSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
});
