import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  FloatingCoinStack3D,
  ImpulseCard,
  ImpulseLockAnimation,
  ImpulseSectionTransition,
  ImpulseSkipAnimation,
  ImpulseVaultHero,
  VaultSegmentedTabs,
  type SkipCelebration,
} from '../src/components/ImpulseVault3D';
import { AppCard, AppInput, EmptyState } from '../src/components/kit';
import { Choices, Label, Problem, editor } from '../src/components/ui';
import {
  COOLDOWN_MS,
  createImpulse,
  deleteImpulse,
  markImpulseBought,
  skipImpulseToGoal,
  summarizeImpulses,
} from '../src/services/impulses';
import type { Impulse } from '../src/services/model';
import { useLedger } from '../src/services/navigation';
import { cancelImpulseReminder, scheduleImpulseReminder } from '../src/services/reminders';
import { entryView, money, paise } from '../src/services/summary';
import { radius, space, type, useColors } from '../src/theme/tokens';

/** Hick's Law: 3 curated presets & 3 amount anchors for instant zero-scroll selection. */
const PRESETS = ['Sneakers', 'Gadget', 'Clothes'] as const;
const AMOUNT_CHIPS = [
  { raw: '500', label: '₹500' },
  { raw: '1500', label: '₹1,500' },
  { raw: '5000', label: '₹5,000' },
] as const;

type VaultTab = 'vault' | 'history';

function formatUnlockTime(ms: number) {
  return new Date(ms).toLocaleString('en-IN', {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

type ComposerProps = {
  nowMs: number;
  canCancel: boolean;
  expenseCategories: readonly (readonly [string, string])[];
  onCancel: () => void;
  onSubmit: (payload: {
    title: string;
    amountPaise: number;
    note: string;
    categoryId: string | null;
  }) => boolean;
  onError: (message: string) => void;
};

/** Isolated composer so typing never re-renders the 3D Hero or card list. */
const ImpulseComposer = memo(function ImpulseComposer({
  nowMs,
  canCancel,
  expenseCategories,
  onCancel,
  onSubmit,
  onError,
}: ComposerProps) {
  const c = useColors();
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [showDetails, setShowDetails] = useState(false);

  const previewPaise = paise(amount);
  const hasPreviewAmount = Number.isSafeInteger(previewPaise) && previewPaise > 0;
  const unlockLabel = useMemo(() => formatUnlockTime(nowMs + COOLDOWN_MS), [nowMs]);

  function handleLockPress() {
    const amountPaise = paise(amount);
    if (!title.trim()) {
      onError('Enter what you are tempted to buy.');
      return;
    }
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      onError('Enter a positive amount in ₹.');
      return;
    }
    const ok = onSubmit({
      title,
      amountPaise,
      note,
      categoryId: categoryId || null,
    });
    if (ok) {
      setTitle('');
      setAmount('');
      setNote('');
      setCategoryId('');
      setShowDetails(false);
    }
  }

  return (
    <ImpulseSectionTransition direction="up">
      <AppCard>
        <View style={styles.composerHead}>
          <Label heading>Pause a tempted buy for 48h</Label>
          {canCancel && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                onCancel();
              }}
              hitSlop={8}
              style={styles.cancelLink}
            >
              <Label small>Cancel</Label>
            </Pressable>
          )}
        </View>

        <View style={styles.chipRow}>
          {PRESETS.map((preset) => {
            const selected = title === preset;
            return (
              <Pressable
                key={preset}
                accessibilityRole="button"
                accessibilityLabel={`Use ${preset} preset`}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  setTitle(preset);
                }}
                style={({ pressed }) => [
                  styles.chip,
                  {
                    borderColor: selected ? c.champagne : c.edge,
                    backgroundColor: selected || pressed ? c.canvas : c.raised,
                    transform: [{ scale: pressed ? 0.97 : 1 }],
                  },
                ]}
              >
                <Label tone={selected ? 'champagne' : 'ink'}>{preset}</Label>
              </Pressable>
            );
          })}
        </View>

        <AppInput
          label="What are you tempted to buy?"
          placeholder="e.g. Sneakers, headphones"
          value={title}
          onChangeText={setTitle}
        />

        <AppInput
          label="Amount (₹)"
          placeholder="0"
          keyboardType="decimal-pad"
          value={amount}
          onChangeText={setAmount}
        />

        <View style={styles.chipRow}>
          {AMOUNT_CHIPS.map((chip) => {
            const selected = amount === chip.raw;
            return (
              <Pressable
                key={chip.raw}
                accessibilityRole="button"
                accessibilityLabel={`Set amount ${chip.label}`}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  setAmount(chip.raw);
                }}
                style={({ pressed }) => [
                  styles.chip,
                  {
                    borderColor: selected ? c.champagne : c.edge,
                    backgroundColor: selected || pressed ? c.canvas : c.raised,
                    transform: [{ scale: pressed ? 0.97 : 1 }],
                  },
                ]}
              >
                <Text
                  style={[
                    type.hint,
                    type.numeric,
                    { color: selected ? c.champagne : c.ink, fontWeight: '600' },
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {showDetails && (
          <ImpulseSectionTransition direction="up">
            <AppInput
              label="Note (optional)"
              placeholder="Why you want it"
              value={note}
              onChangeText={setNote}
            />
            {expenseCategories.length > 0 && (
              <>
                <Label small>Category</Label>
                <Choices
                  items={expenseCategories}
                  value={categoryId}
                  onChange={(v) => setCategoryId((prev) => (prev === v ? '' : v))}
                />
              </>
            )}
          </ImpulseSectionTransition>
        )}

        <View style={styles.composerMeta}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              showDetails ? 'Hide optional note and category' : 'Add optional note or category'
            }
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              setShowDetails((prev) => !prev);
            }}
            style={styles.metaLink}
          >
            <Label small tone="champagne">
              {showDetails ? 'Hide note' : '+ Note'}
            </Label>
          </Pressable>
          {(title.trim().length > 0 || hasPreviewAmount) && (
            <Label small>
              {hasPreviewAmount ? `Locks ${money(previewPaise)}` : 'Locks'} until {unlockLabel}
            </Label>
          )}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Lock for 48h"
          onPress={handleLockPress}
          style={({ pressed }) => [
            styles.primaryCta,
            {
              backgroundColor: pressed ? c.amber : c.champagne,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            },
          ]}
        >
          <Text style={[type.body, { color: c.canvas, fontWeight: '700' }]}>Lock for 48h</Text>
        </Pressable>
      </AppCard>
    </ImpulseSectionTransition>
  );
});

export default function ImpulseVaultScreen() {
  const c = useColors();
  const ledger = useLedger();
  const [nowMs, setNowMs] = useState(() => Date.now());

  const s = entryView(ledger.cache);
  const summary = summarizeImpulses(ledger.cache, nowMs);

  const goals = ledger.cache.list('goals').map((g) => ({
    id: g.id,
    title: g.data.title,
    savedPaise: g.data.savedPaise,
    targetPaise: g.data.targetPaise,
  }));
  const goalMap = new Map(goals.map((g) => [g.id, g]));
  const goalChoices = goals.map((g) => [g.id, g.title] as const);
  const expenseCategories = s.categories
    .filter((cat) => cat.data.kind === 'expense')
    .map((cat) => [cat.id, cat.data.name] as const);

  const activeItems = [...summary.ready, ...summary.cooling];
  const historyItems = [...summary.skipped, ...summary.bought].sort((a, b) =>
    (b.data.resolvedAt ?? b.data.createdAt).localeCompare(a.data.resolvedAt ?? a.data.createdAt),
  );
  const hasAnyItems = activeItems.length + historyItems.length > 0;

  const [composerOpen, setComposerOpen] = useState(() => !hasAnyItems);
  const [tab, setTab] = useState<VaultTab>('vault');
  const [tabDirection, setTabDirection] = useState<'up' | 'left' | 'right'>('up');
  const [goalTargets, setGoalTargets] = useState<Record<string, string>>({});
  const [locking, setLocking] = useState<{ title: string; amountPaise: number } | null>(null);
  const [celebration, setCelebration] = useState<SkipCelebration | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const defaultGoalId = goals[0]?.id ?? '';

  const switchTab = useCallback((next: VaultTab) => {
    setTab((prev) => {
      if (next === prev) return prev;
      setTabDirection(next === 'history' ? 'right' : 'left');
      return next;
    });
  }, []);

  const handleCloseComposer = useCallback(() => setComposerOpen(false), []);

  const handleLock = useCallback(
    (payload: {
      title: string;
      amountPaise: number;
      note: string;
      categoryId: string | null;
    }) => {
      try {
        const created = createImpulse(ledger, payload);
        setError('');
        setComposerOpen(false);
        switchTab('vault');
        setLocking({ title: created.data.title, amountPaise: created.data.amountPaise });
        void scheduleImpulseReminder(
          ledger.cache.uid,
          created.id,
          created.data.expiresAt,
          true,
        );
        AccessibilityInfo.announceForAccessibility(
          `Locked ${created.data.title} for 48 hours`,
        );
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not add item to vault.');
        return false;
      }
    },
    [ledger, switchTab],
  );

  const handleSelectGoal = useCallback((id: string, goalId: string) => {
    setGoalTargets((prev) => ({ ...prev, [id]: goalId }));
  }, []);

  const handleSkip = useCallback(
    (id: string) => {
      if (celebration) return;
      const goalId = goalTargets[id] ?? defaultGoalId;
      if (!goalId) {
        setError('Create a savings jar first to collect skipped money.');
        return;
      }
      try {
        const result = skipImpulseToGoal(ledger, id, goalId, new Date(nowMs));
        setError('');
        void cancelImpulseReminder(ledger.cache.uid, id);
        setCelebration({
          amountPaise: result.impulse.amountPaise,
          goalTitle: result.goalTitle,
          previousSavedPaise: result.previousSavedPaise,
          newSavedPaise: result.newSavedPaise,
          targetPaise: result.targetPaise,
        });
        AccessibilityInfo.announceForAccessibility(
          `Moved ${money(result.impulse.amountPaise)} to ${result.goalTitle}`,
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not move amount to savings jar.');
      }
    },
    [celebration, defaultGoalId, goalTargets, ledger, nowMs],
  );

  const handleBought = useCallback(
    (id: string) => {
      try {
        markImpulseBought(ledger, id);
        setError('');
        void cancelImpulseReminder(ledger.cache.uid, id);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not update impulse.');
      }
    },
    [ledger],
  );

  const handleDelete = useCallback(
    (id: string, itemTitle: string, amountPaise: number) => {
      Alert.alert('Remove from vault?', `${itemTitle} · ${money(amountPaise)}`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            try {
              deleteImpulse(ledger, id);
              setError('');
              void cancelImpulseReminder(ledger.cache.uid, id);
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Could not remove impulse.');
            }
          },
        },
      ]);
    },
    [ledger],
  );

  const handleCreateGoal = useCallback(() => editor('goals'), []);

  const handleLogExpense = useCallback((item: Impulse) => {
    router.push({
      pathname: '/quick-add',
      params: {
        upiType: 'expense',
        upiAmount: String(item.amountPaise / 100),
        upiNote: item.title,
        ...(item.categoryId ? { upiCategory: item.categoryId } : {}),
      },
    });
  }, []);

  const stickyFooter = !composerOpen ? (
    <View style={[styles.stickyFooter, { borderColor: c.edge }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Lock temptation"
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          setComposerOpen(true);
        }}
        style={({ pressed }) => [
          styles.footerCta,
          {
            backgroundColor: pressed ? c.amber : c.champagne,
            transform: [{ scale: pressed ? 0.98 : 1 }],
          },
        ]}
      >
        <Text style={[type.body, { color: c.canvas, fontWeight: '700' }]}>Lock temptation</Text>
      </Pressable>
    </View>
  ) : undefined;

  return (
    <BottomSheet title="Impulse vault" expanded footer={stickyFooter}>
      <Problem text={error} />

      <ImpulseVaultHero
        totalSavedPaise={summary.totalSavedPaise}
        coolingTotalPaise={summary.coolingTotalPaise}
        readyCount={summary.readyCount}
        coolingCount={summary.coolingCount}
        skippedCount={summary.skippedCount}
      />

      {locking && (
        <ImpulseLockAnimation
          title={locking.title}
          amountPaise={locking.amountPaise}
          onComplete={() => setLocking(null)}
        />
      )}

      {celebration && (
        <ImpulseSkipAnimation
          celebration={celebration}
          onComplete={() => setCelebration(null)}
        />
      )}

      {composerOpen && (
        <ImpulseComposer
          nowMs={nowMs}
          canCancel={hasAnyItems}
          expenseCategories={expenseCategories}
          onCancel={handleCloseComposer}
          onSubmit={handleLock}
          onError={setError}
        />
      )}

      {hasAnyItems && !composerOpen && (
        <VaultSegmentedTabs
          items={[
            ['vault', `Vault (${activeItems.length})`],
            ['history', `History (${historyItems.length})`],
          ]}
          value={tab}
          onChange={switchTab}
        />
      )}

      {(!composerOpen || !hasAnyItems) && (
        <ImpulseSectionTransition key={tab} direction={tabDirection}>
          {tab === 'vault' ? (
            activeItems.length > 0 ? (
              activeItems.map(({ id, data: item }, idx) => {
                const targetId = goalTargets[id] ?? defaultGoalId;
                return (
                  <ImpulseCard
                    key={id}
                    id={id}
                    index={idx}
                    item={item}
                    nowMs={nowMs}
                    categoryName={item.categoryId ? s.category(item.categoryId) : undefined}
                    goals={goalChoices}
                    selectedGoalId={targetId}
                    selectedGoal={goalMap.get(targetId)}
                    disabled={!!celebration}
                    onSelectGoal={handleSelectGoal}
                    onSkip={handleSkip}
                    onBought={handleBought}
                    onDelete={handleDelete}
                    onCreateGoal={handleCreateGoal}
                    onLogExpense={handleLogExpense}
                  />
                );
              })
            ) : (
              <EmptyState
                title="Vault is clear"
                message="Lock an impulse buy for 48h. Skip it later to grow your savings jar."
              />
            )
          ) : historyItems.length > 0 ? (
            <>
              {summary.skippedCount > 0 && (
                <View style={[styles.winsStrip, { backgroundColor: c.metal, borderColor: c.edge }]}>
                  <FloatingCoinStack3D count={summary.skippedCount} size={46} animate />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Label tone="champagne">
                      {summary.skippedCount} impulse {summary.skippedCount === 1 ? 'buy' : 'buys'} skipped
                    </Label>
                    <Label small>{money(summary.totalSavedPaise)} moved to your savings jars</Label>
                  </View>
                </View>
              )}
              {historyItems.map(({ id, data: item }, idx) => (
                <ImpulseCard
                  key={id}
                  id={id}
                  index={idx}
                  item={item}
                  nowMs={nowMs}
                  categoryName={item.categoryId ? s.category(item.categoryId) : undefined}
                  goals={goalChoices}
                  selectedGoalId={item.goalId ?? ''}
                  goalTitle={item.goalId ? goalMap.get(item.goalId)?.title : undefined}
                  onSelectGoal={handleSelectGoal}
                  onSkip={handleSkip}
                  onBought={handleBought}
                  onDelete={handleDelete}
                  onCreateGoal={handleCreateGoal}
                  onLogExpense={handleLogExpense}
                />
              ))}
            </>
          ) : (
            <EmptyState
              title="No history yet"
              message="Skipped wins and bought items appear here after their 48h timer."
            />
          )}
        </ImpulseSectionTransition>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  stickyFooter: {
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerCta: {
    minHeight: 48,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  composerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cancelLink: {
    minHeight: 48,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  composerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaLink: {
    minHeight: 48,
    justifyContent: 'center',
    paddingRight: 8,
  },
  primaryCta: {
    minHeight: 48,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  winsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.gutter,
  },
});
