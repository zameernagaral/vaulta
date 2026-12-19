import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton, AppCard, EmptyState } from '../src/components/kit';
import { Amount, Label, Row } from '../src/components/ui';
import { computeExpectedAccountBalance } from '../src/services/accounts';
import { displayMoney, useDiscreet } from '../src/services/discreet';
import { useLedger } from '../src/services/navigation';
import { entryView, money } from '../src/services/summary';
import { type, useColors } from '../src/theme/tokens';

export default function AccountLedgerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const discreet = useDiscreet();
  const ledger = useLedger();
  const [showAllMonths, setShowAllMonths] = useState(false);
  const [fixedMsg, setFixedMsg] = useState('');
  const s = useMemo(() => entryView(ledger.cache), [ledger.cache]);

  const account = s.accounts.find((a) => a.id === id);
  const allTxs = useMemo(
    () => (ledger.cache.allTransactions?.() ?? s.records).filter((r) => !r.data.deletedAt),
    [ledger.cache, s.records],
  );
  const allIous = useMemo(() => ledger.cache.list('ious'), [ledger.cache]);
  const pendingIousForAccount = useMemo(
    () =>
      allIous.filter(
        (r) => !r.data.deletedAt && r.data.status === 'pending' && r.data.accountId === id,
      ),
    [allIous, id],
  );
  const pendingIouPaise = useMemo(
    () => pendingIousForAccount.reduce((sum, r) => sum + r.data.owedPaise, 0),
    [pendingIousForAccount],
  );

  const expectedBalance = useMemo(
    () =>
      account
        ? computeExpectedAccountBalance(account.id, account.data.openingBalance, allTxs, allIous)
        : 0,
    [account, allIous, allTxs],
  );
  const hasDrift = !!account && expectedBalance !== account.data.balance;

  const sourceRows = showAllMonths ? allTxs : s.records;
  const rows = useMemo(
    () =>
      sourceRows
        .filter(({ data: t }) => !t.deletedAt && (t.accountId === id || t.toAccountId === id))
        .sort((a, b) => b.data.occurredAt.localeCompare(a.data.occurredAt)),
    [id, sourceRows],
  );

  const stats = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const { data: t } of rows) {
      if (t.type === 'income') inflow += t.amountPaise;
      else if (t.type === 'expense') outflow += t.amountPaise;
      else if (t.type === 'transfer') {
        if (t.accountId === id) outflow += t.amountPaise;
        if (t.toAccountId === id) inflow += t.amountPaise;
      }
    }
    return { inflow, outflow };
  }, [id, rows]);

  if (!account) {
    return (
      <BottomSheet title="Account">
        <EmptyState title="Account not found" message="This account is no longer available." />
      </BottomSheet>
    );
  }

  function handleReconcile() {
    if (!account) return;
    ledger.save('accounts', { ...account.data, balance: expectedBalance }, account.id);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setFixedMsg(`Balance synced to ${money(expectedBalance)}`);
  }

  function handleResetToZero() {
    if (!account) return;
    ledger.save('accounts', { ...account.data, openingBalance: 0, balance: 0 }, account.id);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setFixedMsg('Balance reset to ₹0');
  }

  return (
    <BottomSheet
      title={account.data.name}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <AppButton
              label="Edit account"
              onPress={() => router.push({ pathname: '/editor', params: { kind: 'accounts', id: account.id } })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AppButton
              label="+ Add entry"
              onPress={() => router.push({ pathname: '/quick-add', params: { from: account.id } })}
            />
          </View>
        </View>
      }
    >
      <AppCard>
        <View style={{ gap: 6 }}>
          <Row>
            <Label small>CURRENT BALANCE · {showAllMonths ? 'ALL CACHED' : s.period}</Label>
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowAllMonths((v) => !v)}
              style={{ minHeight: 32, justifyContent: 'center' }}
            >
              <Text style={[type.tab, { color: c.champagne, fontWeight: '700' }]}>
                {showAllMonths ? 'This month' : 'All months'}
              </Text>
            </Pressable>
          </Row>
          <Amount value={account.data.balance} hero align="left" />
          <Text style={[type.hint, type.numeric, { color: c.secondary }]}>
            {`In +${displayMoney(stats.inflow, discreet)}  ·  Out −${displayMoney(stats.outflow, discreet)}`}
          </Text>
          {account.data.openingBalance !== 0 && (
            <Label small>Opening balance: {displayMoney(account.data.openingBalance, discreet)}</Label>
          )}
          {pendingIouPaise > 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/ious')}
              style={{ minHeight: 36, justifyContent: 'center' }}
            >
              <Text style={[type.tab, { color: c.amber, fontWeight: '600' }]}>
                {`${pendingIousForAccount.length} pending IOU (${displayMoney(pendingIouPaise, discreet)}) paid from here · Open IOUs →`}
              </Text>
            </Pressable>
          )}
        </View>
      </AppCard>

      {hasDrift && (
        <AppCard>
          <View style={{ gap: 8 }}>
            <Label tone="amber">Balance mismatch detected</Label>
            <Label small>
              Based on your opening balance ({money(account.data.openingBalance)}) and transactions,
              this account should be {money(expectedBalance)}.
            </Label>
            <AppButton label={`Fix balance to ${money(expectedBalance)}`} onPress={handleReconcile} />
          </View>
        </AppCard>
      )}

      {!hasDrift && rows.length === 0 && account.data.balance !== 0 && (
        <AppCard>
          <View style={{ gap: 8 }}>
            <Label small>
              {pendingIouPaise > 0
                ? `This balance comes from ${money(pendingIouPaise)} in pending IOUs. Settle or delete them in IOUs, or reset this account balance.`
                : `No transactions in ${account.data.name}. Want to reset the balance to ₹0?`}
            </Label>
            <AppButton label="Reset balance to ₹0" onPress={handleResetToZero} />
          </View>
        </AppCard>
      )}

      {!!fixedMsg && (
        <Text style={[type.hint, { color: c.champagne, fontWeight: '700', textAlign: 'center' }]}>
          ✓ {fixedMsg}
        </Text>
      )}

      {rows.length === 0 ? (
        <EmptyState
          title={showAllMonths ? 'No transactions found' : 'No transactions this month'}
          message={`Entries paid from or received into ${account.data.name} will appear here.`}
        />
      ) : (
        <View style={{ gap: 2 }}>
          {rows.map(({ id: txId, data: t }) => {
            const incoming = t.type === 'income' || (t.type === 'transfer' && t.toAccountId === id);
            const title =
              t.type === 'transfer'
                ? incoming
                  ? `From ${s.account(t.accountId)}`
                  : `To ${s.account(t.toAccountId)}`
                : s.category(t.categoryId);
            return (
              <Pressable
                key={txId}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/quick-add', params: { id: txId } })}
                style={({ pressed }) => ({
                  minHeight: 56,
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderColor: c.edge,
                  opacity: pressed ? 0.72 : 1,
                })}
              >
                <Row>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Label>{title}</Label>
                    <Label small>
                      {[t.occurredAt.slice(0, 10), t.note].filter(Boolean).join(' · ')}
                    </Label>
                  </View>
                  <Text
                    style={[
                      type.body,
                      type.numeric,
                      { color: incoming ? c.champagne : c.ink, fontWeight: '700' },
                    ]}
                  >
                    {discreet
                      ? displayMoney(t.amountPaise, true)
                      : `${incoming ? '+' : '−'}${displayMoney(t.amountPaise, false)}`}
                  </Text>
                </Row>
              </Pressable>
            );
          })}
        </View>
      )}
    </BottomSheet>
  );
}
