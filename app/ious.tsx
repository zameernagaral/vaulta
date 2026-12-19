import { useCallback, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  IouEmptyVault3D,
  IouSectionTransition,
  IouSegmentedTabs,
} from '../src/components/IouModels3D';
import { IouSettleAnimation } from '../src/components/IouSettleAnimation';
import { IouTicketCard } from '../src/components/IouTicketCard';
import { IouVaultHero } from '../src/components/IouVaultHero';
import { Problem } from '../src/components/ui';
import { deleteIou, settleIou, summarizeIous } from '../src/services/ious';
import { useLedger } from '../src/services/navigation';
import { money } from '../src/services/summary';
import { radius, type as typography, useColors } from '../src/theme/tokens';

export default function IousScreen() {
  const c = useColors();
  const ledger = useLedger();

  // Lightweight direct IOU & lookup queries instead of computing full app-wide summary()
  const ious = summarizeIous(ledger.cache);
  const accounts = ledger.cache.list('accounts');
  const categories = ledger.cache.list('categories');

  const [tab, setTab] = useState<'pending' | 'settled'>('pending');
  const [selectedPerson, setSelectedPerson] = useState<string>('all');
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [settling, setSettling] = useState<{
    id: string;
    amount: string;
    accountName: string;
  } | null>(null);
  const [error, setError] = useState('');

  const accountKey = accounts
    .map((a) => `${a.id}:${a.data.name}:${a.data.isArchived ? 1 : 0}`)
    .join('|');
  const categoryKey = categories.map((cat) => `${cat.id}:${cat.data.name}`).join('|');

  const { activeChoices, accountNameMap, activeIds } = useMemo(() => {
    const names = new Map<string, string>();
    const choices: (readonly [string, string])[] = [];
    const ids = new Set<string>();
    for (const a of accounts) {
      names.set(a.id, a.data.name);
      if (!a.data.isArchived) {
        choices.push([a.id, a.data.name] as const);
        ids.add(a.id);
      }
    }
    return { activeChoices: choices, accountNameMap: names, activeIds: ids };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountKey]);

  const categoryNameMap = useMemo(() => {
    const names = new Map<string, string>();
    for (const cat of categories) names.set(cat.id, cat.data.name);
    return names;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryKey]);

  const defaultTargetId = activeChoices[0]?.[0] ?? '';

  const peopleSummary = useMemo(() => {
    const map = new Map<string, { person: string; totalPaise: number; count: number }>();
    for (const row of ious.pending) {
      const key = row.data.person.trim();
      const prev = map.get(key);
      if (prev) {
        prev.totalPaise += row.data.owedPaise;
        prev.count += 1;
      } else {
        map.set(key, { person: key, totalPaise: row.data.owedPaise, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalPaise - a.totalPaise);
  }, [ious.pending]);

  const activePerson =
    selectedPerson !== 'all' && peopleSummary.some((p) => p.person === selectedPerson)
      ? selectedPerson
      : 'all';

  const visiblePending = useMemo(
    () =>
      activePerson === 'all'
        ? ious.pending
        : ious.pending.filter((r) => r.data.person.trim() === activePerson),
    [activePerson, ious.pending],
  );

  const activePersonTotal = useMemo(
    () => visiblePending.reduce((sum, r) => sum + r.data.owedPaise, 0),
    [visiblePending],
  );

  const totalCount = ious.pending.length + ious.settled.length;
  const canSettleAll =
    tab === 'pending' && activePerson !== 'all' && visiblePending.length > 1;

  // Keep refs for stable callbacks so memoized IouTicketCard rows skip unnecessary re-renders.
  const latestRef = useRef({
    ledger,
    targets,
    settling,
    activeIds,
    defaultTargetId,
    accountNameMap,
  });
  latestRef.current = {
    ledger,
    targets,
    settling,
    activeIds,
    defaultTargetId,
    accountNameMap,
  };

  const openNewSplit = useCallback(() => {
    void Haptics.selectionAsync().catch(() => {});
    router.push({ pathname: '/quick-add', params: { split: '1' } });
  }, []);

  const handleSelectAccount = useCallback((id: string, accountId: string) => {
    setTargets((prev) => ({ ...prev, [id]: accountId }));
  }, []);

  const handleSettle = useCallback((id: string, owedPaise: number, originAccountId: string) => {
    const cur = latestRef.current;
    if (cur.settling) return;
    const fallback = cur.activeIds.has(originAccountId) ? originAccountId : cur.defaultTargetId;
    const targetId = cur.targets[id] ?? fallback;
    if (!targetId) {
      setError('Select an active account to credit.');
      return;
    }
    const accountName = cur.accountNameMap.get(targetId) ?? 'Account';
    try {
      settleIou(cur.ledger, id, targetId);
      setError('');
      const formatted = money(owedPaise);
      setSettling({ id, amount: formatted, accountName });
      AccessibilityInfo.announceForAccessibility(`Settled ${formatted} to ${accountName}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not settle IOU.');
    }
  }, []);

  const handleRemind = useCallback((person: string, owedPaise: number, reason: string) => {
    const amountText = money(owedPaise);
    const detail = reason ? ` for ${reason}` : '';
    const message = `Hey ${person}, quick reminder for ${amountText}${detail}. Thanks!`;
    void Share.share({ message }).catch(() => {});
  }, []);

  const handleDelete = useCallback((id: string, person: string, owedPaise: number) => {
    Alert.alert('Delete IOU?', `${person} · ${money(owedPaise)}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          try {
            deleteIou(latestRef.current.ledger, id);
            setError('');
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not delete IOU.');
          }
        },
      },
    ]);
  }, []);

  const handleSettleAllForPerson = useCallback(() => {
    const cur = latestRef.current;
    if (cur.settling || !canSettleAll) return;
    const first = visiblePending[0];
    const fallback = cur.activeIds.has(first.data.accountId)
      ? first.data.accountId
      : cur.defaultTargetId;
    const targetId = cur.targets[first.id] ?? fallback;
    if (!targetId) {
      setError('Select an active account to credit.');
      return;
    }
    const accountName = cur.accountNameMap.get(targetId) ?? 'Account';
    try {
      let total = 0;
      for (const row of visiblePending) {
        const rowTarget = cur.targets[row.id] ?? targetId;
        settleIou(cur.ledger, row.id, rowTarget);
        total += row.data.owedPaise;
      }
      setError('');
      const formatted = money(total);
      setSettling({ id: `batch_${activePerson}`, amount: formatted, accountName });
      AccessibilityInfo.announceForAccessibility(
        `Settled all ${visiblePending.length} IOUs for ${activePerson}, ${formatted} to ${accountName}`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not settle IOUs.');
    }
  }, [activePerson, canSettleAll, visiblePending]);

  const handleSettleDone = useCallback(() => setSettling(null), []);

  return (
    <BottomSheet
      title="Who owes me"
      expanded={totalCount > 0}
      footer={
        <View style={styles.footer}>
          <Problem text={error} />
          {canSettleAll ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Settle all ${visiblePending.length} IOUs for ${activePerson}`}
                disabled={!!settling}
                onPress={handleSettleAllForPerson}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    backgroundColor: c.champagne,
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                  },
                ]}
              >
                <Text style={[typography.body, { color: c.canvas, fontWeight: '700' }]}>
                  Settle all · {money(activePersonTotal)}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="New split"
                onPress={openNewSplit}
                style={styles.quietFooterBtn}
              >
                <Text style={[typography.hint, { color: c.champagne, fontWeight: '600' }]}>
                  + New split →
                </Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={totalCount === 0 ? 'Split a bill' : 'New split'}
              onPress={openNewSplit}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: c.champagne,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
            >
              <Text style={[typography.body, { color: c.canvas, fontWeight: '700' }]}>
                {totalCount === 0 ? 'Split a bill' : '+ New split'}
              </Text>
            </Pressable>
          )}
        </View>
      }
    >
      {totalCount === 0 ? (
        <IouSectionTransition transitionKey="empty_all">
          <IouEmptyVault3D
            variant="pending"
            title="All square"
            message="Split a bill in Quick Entry to track who owes you."
          />
        </IouSectionTransition>
      ) : (
        <>
          <IouVaultHero
            pendingTotalPaise={ious.pendingTotalPaise}
            pendingCount={ious.pending.length}
            settledCount={ious.settled.length}
            peopleCount={peopleSummary.length}
          />

          {settling && (
            <IouSettleAnimation
              amount={settling.amount}
              accountName={settling.accountName}
              onComplete={handleSettleDone}
            />
          )}

          <IouSegmentedTabs
            pendingCount={ious.pending.length}
            settledCount={ious.settled.length}
            value={tab}
            onChange={setTab}
          />

          {tab === 'pending' && peopleSummary.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.peopleRail}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Filter by everyone"
                accessibilityState={{ selected: activePerson === 'all' }}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  setSelectedPerson('all');
                }}
                style={styles.personLink}
              >
                <Text
                  style={[
                    typography.hint,
                    {
                      color: activePerson === 'all' ? c.champagne : c.secondary,
                      fontWeight: activePerson === 'all' ? '700' : '500',
                    },
                  ]}
                >
                  All
                </Text>
              </Pressable>

              {peopleSummary.map((p) => {
                const selected = activePerson === p.person;
                return (
                  <Pressable
                    key={p.person}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter by ${p.person}`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      void Haptics.selectionAsync().catch(() => {});
                      setSelectedPerson(p.person);
                    }}
                    style={styles.personLink}
                  >
                    <Text
                      style={[
                        typography.hint,
                        {
                          color: selected ? c.champagne : c.secondary,
                          fontWeight: selected ? '700' : '500',
                        },
                      ]}
                    >
                      {p.person}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <IouSectionTransition transitionKey={`${tab}_${activePerson}`}>
            {tab === 'pending' ? (
              visiblePending.length ? (
                visiblePending.map(({ id, data: item }) => {
                  const fallback = activeIds.has(item.accountId)
                    ? item.accountId
                    : defaultTargetId;
                  return (
                    <IouTicketCard
                      key={id}
                      id={id}
                      item={item}
                      categoryName={categoryNameMap.get(item.categoryId) ?? 'Category'}
                      originAccountName={accountNameMap.get(item.accountId) ?? 'Account'}
                      activeAccounts={activeChoices}
                      selectedAccount={targets[id] ?? fallback}
                      disabled={!!settling}
                      onSelectAccount={handleSelectAccount}
                      onSettle={handleSettle}
                      onRemind={handleRemind}
                      onDelete={handleDelete}
                    />
                  );
                })
              ) : (
                <IouEmptyVault3D
                  variant="pending"
                  title="All square"
                  message="Everyone has settled up."
                />
              )
            ) : ious.settled.length ? (
              ious.settled.map(({ id, data: item }) => (
                <IouTicketCard
                  key={id}
                  id={id}
                  item={item}
                  categoryName={categoryNameMap.get(item.categoryId) ?? 'Category'}
                  originAccountName={accountNameMap.get(item.accountId) ?? 'Account'}
                  settledAccountName={
                    item.settledAccountId
                      ? (accountNameMap.get(item.settledAccountId) ?? 'Account')
                      : undefined
                  }
                  disabled={!!settling}
                  onDelete={handleDelete}
                />
              ))
            ) : (
              <IouEmptyVault3D
                variant="settled"
                title="No settled IOUs yet"
                message="Completed splits will show here."
              />
            )}
          </IouSectionTransition>
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  footer: {
    gap: 6,
    paddingTop: 8,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  quietFooterBtn: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  peopleRail: {
    gap: 18,
    paddingHorizontal: 4,
  },
  personLink: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
});
