import { memo, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { router } from 'expo-router';
import { useLedger } from '../services/navigation';
import { localDate } from '../services/model';
import { money, view, type Summary } from '../services/summary';
import { PaceBar, PaceGaugeEmblem3D, paceTone } from './BurnRatePace3D';
import { CashbackLinkEmblem3D } from './CashbackVault3D';
import { CheckinBellEmblem3D } from './DailyCheckin3D';
import { ImpulseVaultEmblem3D } from './ImpulseVault3D';
import { SplitCoin3D } from './IouVaultHero';
import { HeatmapCubeEmblem3D, HeatmapMiniGrid } from './NoSpendHeatmap';
import { VaultShield3D } from './SpendableVaultHero';
import { UpiPrism3D } from './UpiQuickFill3D';
import { WrappedDeckEmblem3D } from './MoneyWrapped3D';
import { defaultWrappedPeriod, formatMonthLabel, isFirstOfMonth } from '../services/wrapped';
import { AppButton, AppCard, AppInput, EmptyState } from './kit';
import { Amount, Choices, Label, Row, Totals } from './ui';
import { type, useColors } from '../theme/tokens';

const EntryRow = memo(function EntryRow({
  s,
  row,
  pending,
}: {
  s: Summary;
  row: Summary['records'][number];
  pending: boolean;
}) {
  const ledger = useLedger(),
    c = useColors();
  const { id, data: t } = row;
  const edit = () => router.push({ pathname: '/quick-add', params: { id } });
  const remove = () =>
    Alert.alert('Delete entry?', money(t.amountPaise) + ' · ' + s.account(t.accountId), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          try {
            ledger.save('transactions', { ...t, deletedAt: Date.now() }, id);
          } catch {
            Alert.alert('Could not delete entry. Try again.');
          }
        },
      },
    ]);
  const expenseLink = t.type === 'expense' ? s.cashback.byExpense.get(id) : undefined;
  const incomeLink = t.type === 'income' ? s.cashback.byCashback.get(id) : undefined;
  const isCashbackCandidate =
    t.type === 'income' && s.cashback.unlinkedCandidates.some((item) => item.id === id);
  const label =
    t.type === 'transfer'
      ? s.account(t.accountId) + ' → ' + s.account(t.toAccountId)
      : s.category(t.categoryId);
  const cashbackActions = expenseLink
    ? [
        {
          text: 'Link cashback',
          onPress: () => router.push({ pathname: '/cashback-link', params: { expenseId: id } }),
        },
      ]
    : incomeLink
      ? [
          {
            text: 'Change link',
            onPress: () => router.push({ pathname: '/cashback-link', params: { cashbackId: id } }),
          },
        ]
      : isCashbackCandidate
        ? [
            {
              text: 'Link to expense',
              onPress: () => router.push({ pathname: '/cashback-link', params: { cashbackId: id } }),
            },
          ]
        : [];
  return (
    <Swipeable
      renderRightActions={() => (
        <Row>
          <AppButton label="Edit" onPress={edit} />
          <AppButton label="Delete" onPress={remove} />
        </Row>
      )}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Entry actions"
        onPress={() =>
          Alert.alert(label, money(t.amountPaise), [
            { text: 'Edit', onPress: edit },
            ...cashbackActions,
            { text: 'Delete', onPress: remove },
            { text: 'Cancel', style: 'cancel' },
          ])
        }
        style={{ backgroundColor: c.metal, borderRadius: 12, minHeight: 64, padding: 16, gap: 4 }}
      >
        <Row>
          <Label>{label}</Label>
          <Label tone={t.type === 'income' ? 'champagne' : 'ink'}>
            {t.type === 'expense' ? '−' : t.type === 'income' ? '+' : '↔'}
            {money(t.amountPaise)}
          </Label>
        </Row>
        <Label small>
          {[
            t.type === 'transfer' ? 'Transfer' : s.account(t.accountId),
            t.note,
            expenseLink
              ? `Net ${money(expenseLink.netPaise)} (−${money(expenseLink.appliedPaise)} cashback)`
              : '',
            incomeLink ? 'Linked cashback' : '',
            pending ? 'Pending' : '',
          ]
            .filter(Boolean)
            .join(' · ')}{' '}
          ⋯
        </Label>
      </Pressable>
    </Swipeable>
  );
});

export function RecordsFeed({ header }: { header: React.ReactElement }) {
  const c = useColors(),
    l = useLedger(),
    s = view(l.cache),
    pending = l.cache.pendingIds();
  const today = localDate(),
    yesterday = localDate(new Date(Date.now() - 86400000));
  return (
    <FlatList
      data={s.records}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ gap: 8, paddingTop: 16, paddingBottom: 88 }}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {header}
          {isFirstOfMonth() && (
            <AppCard>
              <Row>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <WrappedDeckEmblem3D size={36} animate />
                  <View style={{ gap: 2, flexShrink: 1 }}>
                    <Label heading>Money Wrapped ready</Label>
                    <Label small>{`${formatMonthLabel(defaultWrappedPeriod(s.period))} recap`}</Label>
                  </View>
                </View>
                <AppButton
                  label="Open"
                  hintLabel="Open Monthly Money Wrapped recap"
                  onPress={() => router.push('/money-wrapped')}
                />
              </Row>
            </AppCard>
          )}
          <Totals income={s.income} expense={s.expense} total={s.income - s.expense} />
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <UpiPrism3D size={36} active animate />
                <View style={{ gap: 2, flexShrink: 1 }}>
                  <Label heading>UPI Quick-Fill</Label>
                  <Label small>Paste GPay, PhonePe or bank text</Label>
                </View>
              </View>
              <AppButton
                label="Paste UPI"
                hintLabel="Fill transaction from copied UPI snippet"
                onPress={() => router.push('/upi-quick-fill')}
              />
            </Row>
          </AppCard>
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <CheckinBellEmblem3D
                  size={36}
                  active={s.checkin.enabled}
                  animate={s.checkin.enabled}
                />
                <View style={{ gap: 2, flexShrink: 1 }}>
                  <Label heading>10 PM Check-In</Label>
                  <Label small>
                    {s.checkin.enabled
                      ? `${s.checkin.nextFireLabel} · Log cash/UPI`
                      : 'Nightly reminder'}
                  </Label>
                </View>
              </View>
              <AppButton
                label="Check-in"
                hintLabel="Configure 10 PM daily check-in reminder"
                onPress={() => router.push('/daily-checkin')}
              />
            </Row>
          </AppCard>
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <VaultShield3D
                  size={36}
                  active={s.spendable.protectedCount > 0}
                  animate={s.spendable.protectedCount > 0}
                />
                <Label heading>Spendable cash</Label>
              </View>
              <Amount value={s.spendable.spendableBalancePaise} />
            </Row>
            {s.spendable.netWorthPaise > 0 && s.spendable.protectedCount > 0 && (
              <View
                style={{
                  height: 6,
                  borderRadius: 3,
                  overflow: 'hidden',
                  backgroundColor: c.champagne,
                  borderWidth: 1,
                  borderColor: c.edge,
                }}
              >
                <View
                  style={{
                    height: '100%',
                    width: `${Math.max(0, Math.min(100, Math.round((s.spendable.spendableBalancePaise / s.spendable.netWorthPaise) * 100)))}%`,
                    backgroundColor: c.ink,
                    borderRightWidth: 2,
                    borderRightColor: c.canvas,
                  }}
                />
              </View>
            )}
            <Row>
              <Label small>
                {s.spendable.protectedCount > 0
                  ? `${s.spendable.protectedCount} protected (${money(s.spendable.protectedBalancePaise)}) excluded`
                  : 'All active accounts included'}
              </Label>
              <AppButton
                label="Shields"
                hintLabel="Manage account shields"
                onPress={() => router.navigate('/accounts')}
              />
            </Row>
          </AppCard>
          <AppCard>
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
              {s.streak > 0 && <Label small>{s.streak}-day streak</Label>}
            </Row>
            {s.limit > 0 && s.burnRate.overall && (() => {
              const focusPace = s.burnRate.worstCategory ?? s.burnRate.overall;
              return (
                <View style={{ gap: 8 }}>
                  <Row>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <PaceGaugeEmblem3D
                        size={40}
                        status={focusPace.status}
                        usedPct={focusPace.usedPct}
                        elapsedPct={s.burnRate.clock.elapsedPct}
                        animate
                      />
                      <Label
                        small
                        tone={s.burnRate.worstCategory ? paceTone(focusPace.status) : 'secondary'}
                      >
                        {focusPace.headline}
                      </Label>
                    </View>
                    <AppButton
                      label="Pace"
                      hintLabel="Open burn-rate pace breakdown"
                      onPress={() => router.push('/burn-rate')}
                    />
                  </Row>
                  <PaceBar item={focusPace} clock={s.burnRate.clock} />
                </View>
              );
            })()}
            {!s.limit && (
              <AppButton label="Set budget" onPress={() => router.navigate('/budgets')} />
            )}
          </AppCard>
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <HeatmapCubeEmblem3D
                  size={38}
                  noSpendRatePct={s.heatmap.noSpendRatePct}
                  animate={s.heatmap.elapsedDays > 0}
                />
                <View style={{ gap: 2, flex: 1 }}>
                  <Label heading>No-spend heatmap</Label>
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
          </AppCard>
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <SplitCoin3D size={36} animate={s.ious.pending.length > 0} />
                <Label heading>Who owes me</Label>
              </View>
              {s.ious.pendingTotalPaise > 0 ? (
                <Label tone="champagne">{money(s.ious.pendingTotalPaise)}</Label>
              ) : (
                <Label small>All square</Label>
              )}
            </Row>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                {s.ious.pending.slice(0, 3).map((item) => (
                  <View
                    key={item.id}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      backgroundColor: c.raised,
                      borderWidth: 1,
                      borderColor: c.champagne,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={[type.tab, { color: c.champagne }]}>
                      {(item.data.person.trim()[0] ?? '?').toUpperCase()}
                    </Text>
                  </View>
                ))}
                {s.ious.pending.length > 3 && (
                  <Label small>{`+${s.ious.pending.length - 3}`}</Label>
                )}
                <Label small>
                  {s.ious.pending.length
                    ? `${s.ious.pending.length} pending`
                    : 'Split a bill to track IOUs'}
                </Label>
              </View>
              <AppButton label="View IOUs" onPress={() => router.push('/ious')} />
            </Row>
          </AppCard>
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <CashbackLinkEmblem3D
                  size={36}
                  active={s.cashback.totalLinkedPaise > 0 || s.cashback.unlinkedCandidates.length > 0}
                  animate={s.cashback.totalLinkedPaise > 0 || s.cashback.unlinkedCandidates.length > 0}
                />
                <View style={{ gap: 2, flex: 1 }}>
                  <Label heading>Net-spend cashback</Label>
                  <Label small>
                    {s.cashback.totalLinkedPaise > 0
                      ? `${money(s.cashback.totalLinkedPaise)} cashback linked · Net spend ${money(s.expense)}`
                      : s.cashback.unlinkedCandidates.length > 0
                        ? `${s.cashback.unlinkedCandidates.length} wallet cashback ready`
                        : 'Tie Amazon Pay & Payzapp cashback'}
                  </Label>
                </View>
              </View>
              <AppButton
                label={s.cashback.totalLinkedPaise > 0 ? 'Manage' : 'Link'}
                hintLabel="Link wallet cashback to expenses"
                onPress={() => router.push('/cashback-link')}
              />
            </Row>
          </AppCard>
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <ImpulseVaultEmblem3D
                  size={36}
                  active={s.impulses.readyCount > 0 || s.impulses.totalSavedPaise > 0}
                  animate={s.impulses.readyCount > 0 || s.impulses.coolingCount > 0}
                />
                <View style={{ gap: 2, flex: 1 }}>
                  <Label heading>Impulse vault</Label>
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
          </AppCard>
        </View>
      }
      ListEmptyComponent={
        <EmptyState title="No entries" message="Tap + to log your first expense or income." />
      }
      renderItem={({ item, index }) => {
        const d = localDate(new Date(item.data.occurredAt));
        const first = !index || d !== localDate(new Date(s.records[index - 1].data.occurredAt));
        return (
          <View style={{ gap: 8 }}>
            {first && (
              <Label small>{d === today ? 'Today' : d === yesterday ? 'Yesterday' : d}</Label>
            )}
            <EntryRow s={s} row={item} pending={pending.has(item.id)} />
          </View>
        );
      }}
    />
  );
}

export function SearchResults() {
  const { cache } = useLedger();
  return <SearchFilters s={view(cache)} pending={cache.pendingIds()} />;
}

// Filter the current snapshot as the user types. Ledger updates still refresh the parent.
function SearchFilters({ s, pending }: { s: Summary; pending: Set<string> }) {
  const [query, setQuery] = useState(''),
    [account, setAccount] = useState(''),
    [category, setCategory] = useState(''),
    [kind, setKind] = useState(''),
    [start, setStart] = useState(''),
    [end, setEnd] = useState('');
  const invalid =
    [start, end].some(
      (d) =>
        d &&
        (!/^\d{4}-\d\d-\d\d$/.test(d) ||
          !Number.isFinite(Date.parse(d)) ||
          new Date(d).toISOString().slice(0, 10) !== d),
    ) ||
    (start && end && start > end);
  const term = query.trim().toLowerCase();
  const rows = s.records.filter(({ data: t }) => {
    const date = localDate(new Date(t.occurredAt));
    return (
      (!start || date >= start) &&
      (!end || date <= end) &&
      (!kind || t.type === kind) &&
      (!account || [t.accountId, t.toAccountId].includes(account)) &&
      (!category || s.resolve(t.categoryId ?? '') === category) &&
      [
        t.note,
        s.account(t.accountId),
        s.category(t.categoryId),
        t.toAccountId ? s.account(t.toAccountId) : '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(term)
    );
  });
  return (
    <>
      <AppInput
        label={'Search ' + s.period}
        value={query}
        onChangeText={setQuery}
        placeholder="Category, account or note"
      />
      <Choices
        value={kind}
        onChange={setKind}
        items={[
          ['', 'All types'],
          ['expense', 'Expense'],
          ['income', 'Income'],
          ['transfer', 'Transfer'],
        ]}
      />
      <Choices
        value={account}
        onChange={setAccount}
        items={[['', 'All accounts'], ...s.accounts.map((a) => [a.id, a.data.name] as const)]}
      />
      <Choices
        value={category}
        onChange={setCategory}
        items={[['', 'All categories'], ...s.categories.map((a) => [a.id, a.data.name] as const)]}
      />
      <AppInput label="From (YYYY-MM-DD)" value={start} onChangeText={setStart} />
      <AppInput
        label="To (YYYY-MM-DD)"
        error={invalid ? 'Check the date range.' : undefined}
        value={end}
        onChangeText={setEnd}
      />
      <AppButton
        label="Clear filters"
        onPress={() => {
          setQuery('');
          setKind('');
          setAccount('');
          setCategory('');
          setStart('');
          setEnd('');
        }}
      />
      {!invalid &&
        (rows.length ? (
          rows.map((row) => <EntryRow key={row.id} s={s} row={row} pending={pending.has(row.id)} />)
        ) : (
          <Label>No matching entries this month.</Label>
        ))}
    </>
  );
}
