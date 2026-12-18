import { useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  ImpulseCard,
  ImpulseLockAnimation,
  ImpulseSectionTransition,
  ImpulseSkipAnimation,
  ImpulseVaultHero,
  type SkipCelebration,
} from '../src/components/ImpulseVault3D';
import { AppCard, AppInput, EmptyState } from '../src/components/kit';
import { Choices, Label, Problem, editor } from '../src/components/ui';
import {
  createImpulse,
  deleteImpulse,
  markImpulseBought,
  skipImpulseToGoal,
  summarizeImpulses,
} from '../src/services/impulses';
import { useLedger } from '../src/services/navigation';
import { cancelImpulseReminder, scheduleImpulseReminder } from '../src/services/reminders';
import { money, paise, view } from '../src/services/summary';
import { radius, type, useColors } from '../src/theme/tokens';

const PRESETS = ['Sneakers', 'Gadget', 'Late-night order', 'Clothes', 'Food delivery'] as const;
const AMOUNT_CHIPS = [
  { raw: '500', label: '₹500' },
  { raw: '1500', label: '₹1,500' },
  { raw: '3000', label: '₹3,000' },
  { raw: '5000', label: '₹5,000' },
] as const;

export default function ImpulseVaultScreen() {
  const c = useColors();
  const ledger = useLedger();
  const s = view(ledger.cache);
  const [nowMs, setNowMs] = useState(() => Date.now());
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

  const hasVaultItems = summary.readyCount + summary.coolingCount > 0;
  const [composerOpen, setComposerOpen] = useState(() => !hasVaultItems);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [tab, setTab] = useState<'vault' | 'wins' | 'bought'>('vault');
  const [goalTargets, setGoalTargets] = useState<Record<string, string>>({});
  const [locking, setLocking] = useState<{ title: string; amountPaise: number } | null>(null);
  const [celebration, setCelebration] = useState<SkipCelebration | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const defaultGoalId = goals[0]?.id ?? '';

  function handleLock() {
    const amountPaise = paise(amount);
    if (!title.trim()) {
      setError('Enter what you are tempted to buy.');
      return;
    }
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      setError('Enter a positive amount in ₹.');
      return;
    }
    try {
      const created = createImpulse(ledger, {
        title,
        amountPaise,
        note,
        categoryId: categoryId || null,
      });
      setError('');
      setTitle('');
      setAmount('');
      setNote('');
      setCategoryId('');
      setComposerOpen(false);
      setTab('vault');
      setLocking({ title: created.data.title, amountPaise: created.data.amountPaise });
      void scheduleImpulseReminder(
        ledger.cache.uid,
        created.id,
        created.data.title,
        created.data.expiresAt,
        true,
      );
      AccessibilityInfo.announceForAccessibility(
        `Locked ${created.data.title} for 48 hours`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add item to vault.');
    }
  }

  function handleSkip(id: string) {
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
  }

  function handleBought(id: string) {
    try {
      markImpulseBought(ledger, id);
      setError('');
      void cancelImpulseReminder(ledger.cache.uid, id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update impulse.');
    }
  }

  function handleDelete(id: string, itemTitle: string, amountPaise: number) {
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
  }

  const activeVaultItems = [...summary.ready, ...summary.cooling];

  return (
    <BottomSheet title="Impulse vault" expanded>
      <Problem text={error} />

      <ImpulseVaultHero
        totalSavedPaise={summary.totalSavedPaise}
        readyCount={summary.readyCount}
        coolingCount={summary.coolingCount}
        skippedCount={summary.skippedCount}
        boughtCount={summary.bought.length}
        composerOpen={composerOpen}
        onToggleComposer={() => setComposerOpen((prev) => !prev)}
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
        <ImpulseSectionTransition>
          <AppCard>
            <Label heading>Pause a tempted buy for 48h</Label>
            <ScrollView
              horizontal
              keyboardShouldPersistTaps="handled"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {PRESETS.map((preset) => (
                <Pressable
                  key={preset}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${preset} preset`}
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => {});
                    setTitle(preset);
                  }}
                  style={({ pressed }) => ({
                    minHeight: 48,
                    paddingHorizontal: 14,
                    justifyContent: 'center',
                    borderRadius: radius.control,
                    borderWidth: 1,
                    borderColor: title === preset ? c.champagne : c.edge,
                    backgroundColor: pressed ? c.canvas : c.raised,
                  })}
                >
                  <Label tone={title === preset ? 'champagne' : 'ink'}>{preset}</Label>
                </Pressable>
              ))}
            </ScrollView>
            <AppInput
              label="What are you tempted to buy?"
              placeholder="e.g. Sneakers, headphones, late-night order"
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
            <ScrollView
              horizontal
              keyboardShouldPersistTaps="handled"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {AMOUNT_CHIPS.map((chip) => (
                <Pressable
                  key={chip.raw}
                  accessibilityRole="button"
                  accessibilityLabel={`Set amount ${chip.label}`}
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => {});
                    setAmount(chip.raw);
                  }}
                  style={({ pressed }) => ({
                    minHeight: 48,
                    minWidth: 64,
                    paddingHorizontal: 12,
                    justifyContent: 'center',
                    alignItems: 'center',
                    borderRadius: radius.control,
                    borderWidth: 1,
                    borderColor: amount === chip.raw ? c.champagne : c.edge,
                    backgroundColor: pressed ? c.canvas : c.raised,
                  })}
                >
                  <Text
                    style={[
                      type.body,
                      type.numeric,
                      { color: amount === chip.raw ? c.champagne : c.ink, fontWeight: '600' },
                    ]}
                  >
                    {chip.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <AppInput
              label="Note (optional)"
              placeholder="Store or why you want it"
              value={note}
              onChangeText={setNote}
            />
            {expenseCategories.length > 0 && (
              <>
                <Label small>Category (optional)</Label>
                <Choices
                  items={expenseCategories}
                  value={categoryId}
                  onChange={(v) => setCategoryId((prev) => (prev === v ? '' : v))}
                />
              </>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Lock for 48h"
              onPress={handleLock}
              style={({ pressed }) => ({
                minHeight: 48,
                borderRadius: radius.control,
                backgroundColor: pressed ? c.amber : c.champagne,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 16,
                transform: [{ scale: pressed ? 0.98 : 1 }],
              })}
            >
              <Text style={[type.body, { color: c.canvas, fontWeight: '700' }]}>Lock for 48h</Text>
            </Pressable>
          </AppCard>
        </ImpulseSectionTransition>
      )}

      <Choices
        items={[
          ['vault', `Vault (${summary.readyCount + summary.coolingCount})`],
          ['wins', `Wins (${summary.skippedCount})`],
          ['bought', `Bought (${summary.bought.length})`],
        ]}
        value={tab}
        onChange={(v) => setTab(v as 'vault' | 'wins' | 'bought')}
      />

      <ImpulseSectionTransition key={tab}>
        {tab === 'vault' ? (
          activeVaultItems.length ? (
            activeVaultItems.map(({ id, data: item }, idx) => {
              const targetId = goalTargets[id] ?? defaultGoalId;
              return (
                <ImpulseCard
                  key={id}
                  index={idx}
                  item={item}
                  nowMs={nowMs}
                  categoryName={item.categoryId ? s.category(item.categoryId) : undefined}
                  goals={goalChoices}
                  selectedGoalId={targetId}
                  selectedGoal={goalMap.get(targetId)}
                  disabled={!!celebration}
                  onSelectGoal={(gId) => setGoalTargets((prev) => ({ ...prev, [id]: gId }))}
                  onSkip={() => handleSkip(id)}
                  onBought={() => handleBought(id)}
                  onDelete={() => handleDelete(id, item.title, item.amountPaise)}
                  onCreateGoal={() => editor('goals')}
                  onLogExpense={() => router.push('/quick-add')}
                />
              );
            })
          ) : (
            <EmptyState
              title="Vault is clear"
              message="Tempted by an impulse buy? Lock it for 48h, then skip it into a savings jar."
              action={
                !composerOpen
                  ? { label: 'Add temptation', onPress: () => setComposerOpen(true) }
                  : undefined
              }
            />
          )
        ) : tab === 'wins' ? (
          summary.skipped.length ? (
            summary.skipped.map(({ id, data: item }, idx) => (
              <ImpulseCard
                key={id}
                index={idx}
                item={item}
                nowMs={nowMs}
                categoryName={item.categoryId ? s.category(item.categoryId) : undefined}
                goals={goalChoices}
                selectedGoalId={item.goalId ?? ''}
                goalTitle={item.goalId ? goalMap.get(item.goalId)?.title : undefined}
                onSelectGoal={() => {}}
                onSkip={() => {}}
                onBought={() => {}}
                onDelete={() => handleDelete(id, item.title, item.amountPaise)}
                onCreateGoal={() => editor('goals')}
                onLogExpense={() => {}}
              />
            ))
          ) : (
            <EmptyState
              title="No skipped wins yet"
              message="When a 48h timer finishes, tap Skipped It to move that amount into a savings jar."
            />
          )
        ) : summary.bought.length ? (
          summary.bought.map(({ id, data: item }, idx) => (
            <ImpulseCard
              key={id}
              index={idx}
              item={item}
              nowMs={nowMs}
              categoryName={item.categoryId ? s.category(item.categoryId) : undefined}
              goals={goalChoices}
              selectedGoalId=""
              onSelectGoal={() => {}}
              onSkip={() => {}}
              onBought={() => {}}
              onDelete={() => handleDelete(id, item.title, item.amountPaise)}
              onCreateGoal={() => editor('goals')}
              onLogExpense={() =>
                router.push({
                  pathname: '/quick-add',
                  params: {
                    upiType: 'expense',
                    upiAmount: String(item.amountPaise / 100),
                    upiNote: item.title,
                    ...(item.categoryId ? { upiCategory: item.categoryId } : {}),
                  },
                })
              }
            />
          ))
        ) : (
          <EmptyState
            title="No impulse buys logged"
            message="Items you still chose to buy after cooling down appear here."
          />
        )}
      </ImpulseSectionTransition>
    </BottomSheet>
  );
}
