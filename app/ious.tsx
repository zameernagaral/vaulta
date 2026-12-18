import { useState } from 'react';
import { AccessibilityInfo, Alert } from 'react-native';
import { router } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import { IouSettleAnimation } from '../src/components/IouSettleAnimation';
import { IouTicketCard } from '../src/components/IouTicketCard';
import { IouVaultHero } from '../src/components/IouVaultHero';
import { EmptyState } from '../src/components/kit';
import { Choices, Problem } from '../src/components/ui';
import { deleteIou, settleIou } from '../src/services/ious';
import { useLedger } from '../src/services/navigation';
import { money, view } from '../src/services/summary';

export default function IousScreen() {
  const ledger = useLedger();
  const s = view(ledger.cache);
  const [tab, setTab] = useState<'pending' | 'settled'>('pending');
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [settling, setSettling] = useState<{
    id: string;
    amount: string;
    accountName: string;
  } | null>(null);
  const [error, setError] = useState('');

  const defaultTarget = (originAccountId: string) =>
    s.active.some((a) => a.id === originAccountId) ? originAccountId : (s.active[0]?.id ?? '');

  function handleSettle(id: string, owedPaise: number, originAccountId: string) {
    if (settling) return;
    const targetId = targets[id] ?? defaultTarget(originAccountId);
    if (!targetId) {
      setError('Select an active account to credit.');
      return;
    }
    const accountName = s.account(targetId);
    try {
      settleIou(ledger, id, targetId);
      setError('');
      const formatted = money(owedPaise);
      setSettling({ id, amount: formatted, accountName });
      AccessibilityInfo.announceForAccessibility(`Settled ${formatted} to ${accountName}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not settle IOU.');
    }
  }

  function handleDelete(id: string, person: string, owedPaise: number) {
    Alert.alert('Delete IOU?', `${person} · ${money(owedPaise)}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          try {
            deleteIou(ledger, id);
            setError('');
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not delete IOU.');
          }
        },
      },
    ]);
  }

  const activeChoices = s.active.map((a) => [a.id, a.data.name] as const);

  return (
    <BottomSheet title="Who owes me" expanded>
      <Problem text={error} />
      <IouVaultHero
        pendingTotalPaise={s.ious.pendingTotalPaise}
        pendingCount={s.ious.pending.length}
        settledCount={s.ious.settled.length}
        onNewSplit={() => router.push({ pathname: '/quick-add', params: { split: '1' } })}
      />

      {settling && (
        <IouSettleAnimation
          amount={settling.amount}
          accountName={settling.accountName}
          onComplete={() => setSettling(null)}
        />
      )}

      <Choices
        items={[
          ['pending', `Pending (${s.ious.pending.length})`],
          ['settled', `Settled (${s.ious.settled.length})`],
        ]}
        value={tab}
        onChange={(v) => setTab(v as 'pending' | 'settled')}
      />

      {tab === 'pending' ? (
        s.ious.pending.length ? (
          s.ious.pending.map(({ id, data: item }, idx) => (
            <IouTicketCard
              key={id}
              index={idx}
              item={item}
              categoryName={s.category(item.categoryId)}
              originAccountName={s.account(item.accountId)}
              activeAccounts={activeChoices}
              selectedAccount={targets[id] ?? defaultTarget(item.accountId)}
              disabled={!!settling}
              onSelectAccount={(v) => setTargets((prev) => ({ ...prev, [id]: v }))}
              onSettle={() => handleSettle(id, item.owedPaise, item.accountId)}
              onDelete={() => handleDelete(id, item.person, item.owedPaise)}
            />
          ))
        ) : (
          <EmptyState
            title="All square"
            message="No pending IOUs. Split a bill in Quick Entry to track who owes you."
            action={{
              label: 'Split a bill',
              onPress: () => router.push({ pathname: '/quick-add', params: { split: '1' } }),
            }}
          />
        )
      ) : s.ious.settled.length ? (
        s.ious.settled.map(({ id, data: item }, idx) => (
          <IouTicketCard
            key={id}
            index={idx}
            item={item}
            categoryName={s.category(item.categoryId)}
            originAccountName={s.account(item.accountId)}
            settledAccountName={item.settledAccountId ? s.account(item.settledAccountId) : undefined}
          />
        ))
      ) : (
        <EmptyState
          title="No settled IOUs yet"
          message="Settled IOUs appear here once someone pays you back."
        />
      )}
    </BottomSheet>
  );
}
