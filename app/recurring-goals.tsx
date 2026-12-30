import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  ActionToastBanner,
  BillsEmptyMinimal3D,
  GoalsEmptyMinimal3D,
  MinimalBillRow,
  MinimalGoalRow,
  MinimalHeroStage3D,
  MinimalModeSwitcher,
  StaggeredEntrance,
  type BillsGoalsMode,
} from '../src/components/BillsGoals3D';
import { useLiquidGyroTilt } from '../src/components/LiquidJars3D';
import { AppButton } from '../src/components/kit';
import { Problem, editor } from '../src/components/ui';
import {
  createStarterBill,
  summarizeBills,
  type BillItem,
  type StarterBillTemplate,
} from '../src/services/billsGoals';
import { localDate } from '../src/services/model';
import {
  applyJarContribution,
  createStarterGoal,
  summarizeLiquidJars,
  type LiquidJarItem,
} from '../src/services/liquidJars';
import { useLedger } from '../src/services/navigation';
import { reminders, reminderHelp, setReminder } from '../src/services/reminders';
import { entryView, money } from '../src/services/summary';
import { type, useColors } from '../src/theme/tokens';

export default function RecurringGoals() {
  const ledger = useLedger();
  const cache = ledger.cache;
  const s = entryView(cache);
  const c = useColors();

  const recurringRows = cache.list('recurring');
  const goalRows = cache.list('goals');

  const [mode, setMode] = useState<BillsGoalsMode>(() =>
    recurringRows.some((r) => r.data.isActive) ? 'bills' : 'goals',
  );
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [scheduled, setScheduled] = useState<string[]>([]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const billsSummary = useMemo(
    () =>
      summarizeBills({
        recurring: recurringRows,
        records: s.records,
        period: s.period,
        uid: cache.uid,
        scheduledKeys: scheduled,
        accountName: s.account,
      }),
    [recurringRows, s.records, s.period, cache.uid, scheduled, s.account],
  );

  const jarsSummary = useMemo(
    () => summarizeLiquidJars(goalRows, localDate(), s.accounts),
    [goalRows, s.accounts],
  );

  const hasBills = billsSummary.items.length > 0;
  const hasGoals = jarsSummary.jars.length > 0;
  const hasActiveItems = mode === 'bills' ? hasBills : hasGoals;

  // Only run gyroscope listener when 3D liquid jars are actively visible
  const { liquidTiltDeg, capsuleX, capsuleY } = useLiquidGyroTilt(mode === 'goals' && hasGoals);

  useEffect(() => {
    reminders(cache.uid)
      .then(setScheduled)
      .catch(() => setError('Reminders unavailable on this device.'));
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [cache.uid]);

  const showToast = useCallback((message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(''), 2400);
  }, []);

  const handleMarkPaid = useCallback(
    (item: BillItem) => {
      try {
        const key = 'bill_' + item.id + '_' + s.period;
        if (cache.list('transactions').some((r) => r.id === key && !r.data.deletedAt)) return;
        const now = new Date();
        const currentPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        let occurredAt = now.toISOString();
        if (s.period !== currentPeriod) {
          const [y, m] = s.period.split('-').map(Number);
          const maxDay = new Date(y, m, 0).getDate();
          const day = Math.min(Math.max(1, item.dayOfMonth), maxDay);
          occurredAt = new Date(y, m - 1, day, 12, 0, 0).toISOString();
        }
        ledger.save(
          'transactions',
          {
            accountId: item.accountId,
            toAccountId: null,
            categoryId: s.resolve(item.categoryId),
            amountPaise: item.amountPaise,
            type: item.type,
            monthKey: s.period,
            note: item.title,
            occurredAt,
            recurringId: item.id,
            deletedAt: null,
          },
          key,
        );
        setError('');
        showToast(`Paid ${item.title}`);
      } catch {
        setError('Check the bill account and category.');
      }
    },
    [cache, ledger, s, showToast],
  );

  const handleToggleReminder = useCallback(
    (item: BillItem) => {
      void (async () => {
        try {
          setUpdatingId(item.id);
          const next = !item.hasReminder;
          await setReminder(cache.uid, item.id, item.dayOfMonth, next, true);
          setScheduled(await reminders(cache.uid));
          setError('');
          showToast(next ? `Reminder set for ${item.ordinalDay}` : 'Reminder turned off');
        } catch (err) {
          reminderHelp(err);
        } finally {
          setUpdatingId(null);
        }
      })();
    },
    [cache.uid, showToast],
  );

  const handleQuickPour = useCallback(
    (jar: LiquidJarItem, deltaPaise: number) => {
      setError('');
      if (jar.linkedAccountId) {
        void Haptics.selectionAsync().catch(() => {});
        router.push({
          pathname: '/quick-add',
          params: {
            type: 'transfer',
            to: jar.linkedAccountId,
            upiAmount: String(deltaPaise / 100),
            upiNote: `Saved to ${jar.title}`,
          },
        });
        return;
      }
      try {
        const row = cache.list('goals').find((g) => g.id === jar.id);
        if (!row) {
          setError('Savings jar not found.');
          return;
        }
        const wasFunded = row.data.savedPaise >= row.data.targetPaise;
        const updated = applyJarContribution(row.data, deltaPaise);
        ledger.save('goals', updated, jar.id);
        const isNowFunded = updated.savedPaise >= updated.targetPaise;
        if (!wasFunded && isNowFunded) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          showToast(`${jar.title} · Goal met`);
        } else {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          showToast(`Added ${money(deltaPaise)} to ${jar.title}`);
        }
      } catch {
        setError('Could not update savings jar.');
      }
    },
    [cache, ledger, showToast],
  );

  const handleCreateStarterBill = useCallback(
    (template: StarterBillTemplate) => {
      setError('');
      const activeAccount = cache.list('accounts').find((a) => !a.data.isArchived);
      const expenseCategory = cache
        .list('categories')
        .find((cat) => cat.data.kind === 'expense' && !cat.data.redirect);
      if (!activeAccount || !expenseCategory) {
        editor('recurring');
        return;
      }
      try {
        const starter = createStarterBill(template, activeAccount.id, expenseCategory.id);
        ledger.save('recurring', starter);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        showToast(`Added ${starter.title}`);
      } catch {
        setError('Could not create bill.');
      }
    },
    [cache, ledger, showToast],
  );

  const handleCreateStarterGoal = useCallback(
    (template: 'emergency' | 'gadget') => {
      setError('');
      try {
        const starter = createStarterGoal(template);
        ledger.save('goals', starter);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        showToast(`Started ${starter.title}`);
      } catch {
        setError('Could not create savings jar.');
      }
    },
    [ledger, showToast],
  );

  const handleEditBill = useCallback((id: string) => editor('recurring', id), []);
  const handleEditGoal = useCallback((id: string) => editor('goals', id), []);
  const handleCustomBill = useCallback(() => editor('recurring'), []);
  const handleCustomGoal = useCallback(() => editor('goals'), []);
  const handleOpenJars = useCallback(() => router.push('/liquid-jars'), []);

  return (
    <BottomSheet
      title="Bills and goals"
      expanded
      footer={
        <View style={{ gap: 8, paddingTop: 8 }}>
          <Problem text={error} />
          <ActionToastBanner message={toast} />
          {hasActiveItems && (
            <AppButton
              label={mode === 'bills' ? '+ New bill' : '+ New jar'}
              onPress={mode === 'bills' ? handleCustomBill : handleCustomGoal}
            />
          )}
          {mode === 'goals' && hasGoals && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open 3D jars"
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                handleOpenJars();
              }}
              style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={[type.hint, { color: c.champagne, fontWeight: '600' }]}>
                Open 3D jars →
              </Text>
            </Pressable>
          )}
        </View>
      }
    >
      {/* Clean 2-Way Switcher with UI-thread sliding indicator */}
      <MinimalModeSwitcher
        mode={mode}
        billCount={billsSummary.items.length}
        goalCount={jarsSummary.totalCount}
        onChange={setMode}
      />

      {/* Active Mode Content */}
      {mode === 'bills' ? (
        !hasBills ? (
          <StaggeredEntrance index={0}>
            <BillsEmptyMinimal3D
              onStarter={handleCreateStarterBill}
              onCustom={handleCustomBill}
            />
          </StaggeredEntrance>
        ) : (
          <View style={{ gap: 10 }}>
            <StaggeredEntrance index={0}>
              <MinimalHeroStage3D
                mode="bills"
                bills={billsSummary}
                jars={jarsSummary}
                capsuleX={capsuleX}
                capsuleY={capsuleY}
              />
            </StaggeredEntrance>

            {billsSummary.items.map((item, idx) => (
              <StaggeredEntrance key={item.id} index={1 + idx}>
                <MinimalBillRow
                  item={item}
                  canPay={s.current}
                  updatingReminder={updatingId === item.id}
                  onMarkPaid={handleMarkPaid}
                  onToggleReminder={handleToggleReminder}
                  onEdit={handleEditBill}
                />
              </StaggeredEntrance>
            ))}
          </View>
        )
      ) : !hasGoals ? (
        <StaggeredEntrance index={0}>
          <GoalsEmptyMinimal3D
            onStarter={handleCreateStarterGoal}
            onCustom={handleCustomGoal}
          />
        </StaggeredEntrance>
      ) : (
        <View style={{ gap: 10 }}>
          <StaggeredEntrance index={0}>
            <MinimalHeroStage3D
              mode="goals"
              bills={billsSummary}
              jars={jarsSummary}
              capsuleX={capsuleX}
              capsuleY={capsuleY}
            />
          </StaggeredEntrance>

          {jarsSummary.jars.map((jar, idx) => (
            <StaggeredEntrance key={jar.id} index={1 + idx}>
              <MinimalGoalRow
                jar={jar}
                liquidTiltDeg={liquidTiltDeg}
                capsuleX={capsuleX}
                capsuleY={capsuleY}
                onQuickPour={handleQuickPour}
                onEdit={handleEditGoal}
                onOpenStage={handleOpenJars}
              />
            </StaggeredEntrance>
          ))}
        </View>
      )}
    </BottomSheet>
  );
}
