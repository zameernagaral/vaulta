import { memo, useState } from 'react';
import { Alert, FlatList, Pressable, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { router } from 'expo-router';
import { useLedger } from '../services/navigation';
import { localDate } from '../services/model';
import { money, view, type Summary } from '../services/summary';
import { AppButton, AppCard, AppInput, EmptyState } from './kit';
import { Choices, Label, Row, Totals } from './ui';
import { useColors } from '../theme/tokens';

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
  const label =
    t.type === 'transfer'
      ? s.account(t.accountId) + ' → ' + s.account(t.toAccountId)
      : s.category(t.categoryId);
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
  const l = useLedger(),
    s = view(l.cache),
    pending = l.cache.pendingIds();
  const today = localDate(),
    yesterday = localDate(new Date(Date.now() - 86400000));
  return (
    <FlatList
      data={s.records}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ gap: 8, paddingBottom: 88 }}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {header}
          <Totals income={s.income} expense={s.expense} total={s.income - s.expense} />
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
            {!s.limit && (
              <AppButton label="Set budget" onPress={() => router.navigate('/budgets')} />
            )}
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
  const ledger = useLedger(),
    s = view(ledger.cache);
  const [query, setQuery] = useState(''),
    [account, setAccount] = useState(''),
    [category, setCategory] = useState(''),
    [kind, setKind] = useState(''),
    [start, setStart] = useState(''),
    [end, setEnd] = useState('');
  const pending = ledger.cache.pendingIds();
  const invalid =
    [start, end].some(
      (d) =>
        d &&
        (!/^\d{4}-\d\d-\d\d$/.test(d) ||
          !Number.isFinite(Date.parse(d)) ||
          new Date(d).toISOString().slice(0, 10) !== d),
    ) ||
    (start && end && start > end);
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
        .includes(query.trim().toLowerCase())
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
