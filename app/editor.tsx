import { reminders, reminderHelp, reminderKey, setReminder } from '../src/services/reminders';
import { useEffect, useState } from 'react';
import { Alert, Keyboard, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import { VaultShield3D } from '../src/components/SpendableVaultHero';
import { AppButton, AppCard, AppInput } from '../src/components/kit';
import { Label, Choices, Problem, Row } from '../src/components/ui';
import { useLedger } from '../src/services/navigation';
import { JAR_THEMES, normalizeJarTheme } from '../src/services/liquidJars';
import { isAccountProtected } from '../src/services/spendable';
import { view, paise } from '../src/services/summary';
import { models } from '../src/services/model';

const titles = {
  accounts: 'Account',
  budgets: 'Budget',
  categories: 'Category',
  recurring: 'Bill',
  goals: 'Savings goal',
};
export default function Editor() {
  const { kind, id, target } = useLocalSearchParams<{
    kind: keyof typeof titles;
    id: string;
    target: string;
  }>();
  const ledger = useLedger(),
    cache = ledger.cache,
    s = view(cache);
  const a = s.accounts.find((r) => r.id === id)?.data;
  const c = cache.list('categories').find((r) => r.id === id)?.data;
  const bill = cache.list('recurring').find((r) => r.id === id)?.data;
  const goal = cache.list('goals').find((r) => r.id === id)?.data;
  const old =
    kind === 'budgets'
      ? s.limits.get(target)
      : (a?.openingBalance ?? goal?.targetPaise ?? bill?.amountPaise);
  const [name, setName] = useState(a?.name ?? c?.name ?? bill?.title ?? goal?.title ?? '');
  const [amount, setAmount] = useState(old === undefined ? '' : String(old / 100));
  const [accountType, setType] = useState<string>(a?.type ?? 'bank');
  const [isProtected, setIsProtected] = useState<boolean>(a ? isAccountProtected(a) : false);
  const [manualShield, setManualShield] = useState<boolean>(!!a);
  const [day, setDay] = useState(String(bill?.dayOfMonth ?? 1));
  const [account, setAccount] = useState(bill?.accountId ?? s.active[0]?.id ?? '');
  const [category, setCategory] = useState(bill ? s.resolve(bill.categoryId) : '');
  const [extra, setExtra] = useState('');
  const [jarTheme, setJarTheme] = useState(() => normalizeJarTheme(goal?.color));
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false),
    [done, setDone] = useState(false);
  useEffect(() => {
    if (done) router.back();
  }, [done]);
  function update(fn: () => void) {
    setDirty(true);
    setError('');
    fn();
  }
  function save(remove = false) {
    if (done) return;
    Keyboard.dismiss();
    const n = paise(amount),
      title = name.trim();
    const fail = (message: string) => setError(message);
    if (!remove && kind !== 'budgets' && !title) return fail('Enter a name.');
    if (!remove && kind !== 'categories' && kind !== 'accounts' && !(n > 0))
      return fail('Enter a positive rupee amount.');
    try {
      switch (kind) {
        case 'accounts': {
          const opening = remove ? a!.openingBalance : amount ? n : 0;
          if (!Number.isSafeInteger(opening)) return fail('Check the opening balance.');
          if (
            !remove &&
            s.accounts.some((r) => r.id !== id && r.data.name.toLowerCase() === title.toLowerCase())
          )
            return fail('Account name already exists.');
          ledger.save(
            'accounts',
            remove
              ? { ...a!, isArchived: !a!.isArchived }
              : {
                  name: title,
                  type: models.accounts.shape.type.parse(accountType),
                  openingBalance: opening,
                  balance: (a?.balance ?? 0) - (a?.openingBalance ?? 0) + opening,
                  sortOrder: a?.sortOrder ?? s.accounts.length,
                  accentTheme: a?.accentTheme ?? 'obsidian-matte',
                  isArchived: a?.isArchived ?? false,
                  isProtected,
                },
            id || undefined,
          );
          break;
        }
        case 'categories': {
          if (c?.isSystem) return fail('Default categories are protected.');
          if (remove) {
            if (
              !c ||
              !s.categories.some((r) => r.id === category && r.id !== id && r.data.kind === c.kind)
            )
              return fail('Choose a replacement category.');
            ledger.save('categories', { ...c, redirect: category }, id);
          } else {
            const group = c?.kind ?? models.categories.shape.kind.parse(target);
            if (
              s.categories.some(
                (r) =>
                  r.data.kind === group &&
                  r.id !== id &&
                  r.data.name.toLowerCase() === title.toLowerCase(),
              )
            )
              return fail('Category name already exists.');
            ledger.save(
              'categories',
              {
                name: title,
                kind: group,
                usageCount: c?.usageCount ?? 0,
                icon: 'sell',
                color: 'metal',
                isSystem: false,
              },
              id || undefined,
            );
          }
          break;
        }
        case 'budgets': {
          const prior = cache
            .list('budgets')
            .filter((b) => s.resolve(b.data.categoryId) === target);
          if (!remove)
            ledger.save(
              'budgets',
              { monthKey: s.period, categoryId: target, limitPaise: n },
              s.period + '_' + target,
            );
          for (const b of prior)
            if (remove || b.data.categoryId !== target) ledger.save('budgets', null, b.id);
          break;
        }
        case 'recurring':
          if (
            !remove &&
            (!account || !category || !Number.isInteger(+day) || +day < 1 || +day > 31)
          )
            return fail('Choose an account, category and day from 1 to 31.');
          ledger.save(
            'recurring',
            remove
              ? null
              : {
                  title,
                  type: 'expense',
                  amountPaise: n,
                  accountId: account,
                  categoryId: category,
                  dayOfMonth: +day,
                  lastPaidMonth: bill?.lastPaidMonth ?? null,
                  isActive: true,
                },
            id || undefined,
          );
          if (id && bill && (remove || +day !== bill.dayOfMonth)) {
            void reminders(cache.uid)
              .then((keys) =>
                keys.includes(reminderKey(cache.uid, id))
                  ? setReminder(cache.uid, id, +day, !remove)
                  : undefined,
              )
              .catch(reminderHelp);
          }
          break;
        case 'goals':
          ledger.save(
            'goals',
            remove
              ? null
              : {
                  title,
                  targetPaise: n,
                  savedPaise: (goal?.savedPaise ?? 0) + (extra ? paise(extra) : 0),
                  targetDate: goal?.targetDate ?? null,
                  color: jarTheme,
                  icon: goal?.icon ?? 'savings',
                },
            id || undefined,
          );
          break;
        default:
          return fail('Unknown editor.');
      }
      setDone(true);
    } catch {
      fail('Check the values and try again.');
    }
  }
  const action = kind === 'accounts' ? (a?.isArchived ? 'Restore' : 'Archive') : 'Delete';
  return (
    <BottomSheet
      title={kind === 'budgets' ? s.category(target) : titles[kind]}
      dirty={dirty && !done}
      footer={
        <>
          <Problem text={error} />
          <AppButton label="Save" disabled={done} onPress={() => save()} />
        </>
      }
    >
      {kind !== 'budgets' && (
        <AppInput
          label="Name"
          maxLength={100}
          value={name}
          onChangeText={(v) => update(() => setName(v))}
        />
      )}
      {kind === 'accounts' && (
        <>
          <Choices
            items={models.accounts.shape.type.options.map((k) => [k, k])}
            value={accountType}
            onChange={(v) =>
              update(() => {
                setType(v);
                if (!manualShield) {
                  setIsProtected(v === 'emergency' || v === 'investment');
                }
              })
            }
          />
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <VaultShield3D size={34} active={isProtected} animate={false} />
                <Label heading>Spendable shield</Label>
              </View>
            </Row>
            <Choices
              items={[
                ['spendable', 'Spendable'],
                ['protected', 'Protected'],
              ]}
              value={isProtected ? 'protected' : 'spendable'}
              onChange={(v) =>
                update(() => {
                  setManualShield(true);
                  setIsProtected(v === 'protected');
                })
              }
            />
            <Label small>
              Protected accounts (like emergency funds or investments) stay out of your spendable
              cash.
            </Label>
          </AppCard>
        </>
      )}
      {kind !== 'categories' && (
        <AppInput
          label={
            kind === 'accounts'
              ? 'Opening balance (₹)'
              : kind === 'goals'
                ? 'Target (₹)'
                : kind === 'budgets'
                  ? 'Monthly limit (₹)'
                  : 'Amount (₹)'
          }
          value={amount}
          keyboardType="decimal-pad"
          onChangeText={(v) => update(() => setAmount(v))}
        />
      )}
      {kind === 'goals' && (
        <>
          <AppInput
            label="Add contribution (₹)"
            value={extra}
            keyboardType="decimal-pad"
            onChangeText={(v) => update(() => setExtra(v))}
          />
          <Label small>Liquid theme</Label>
          <Choices
            wrap
            items={JAR_THEMES.map((t) => [t.id, t.label])}
            value={jarTheme}
            onChange={(v) => update(() => setJarTheme(normalizeJarTheme(v)))}
          />
        </>
      )}
      {kind === 'recurring' && (
        <>
          <AppInput
            label="Due day"
            keyboardType="number-pad"
            value={day}
            onChangeText={(v) => update(() => setDay(v))}
          />
          <Label small>Account</Label>
          <Choices
            items={s.active.map((r) => [r.id, r.data.name])}
            value={account}
            onChange={(v) => update(() => setAccount(v))}
          />
          <Label small>Category</Label>
          <Choices
            wrap
            items={s.categories
              .filter((r) => r.data.kind === 'expense')
              .map((r) => [r.id, r.data.name])}
            value={category}
            onChange={(v) => update(() => setCategory(v))}
          />
        </>
      )}
      {kind === 'categories' && c && (
        <>
          <Label small>Before deleting, choose where to move past entries and limits.</Label>
          <Choices
            wrap
            value={category}
            items={s.categories
              .filter((r) => r.id !== id && r.data.kind === c.kind)
              .map((r) => [r.id, r.data.name])}
            onChange={setCategory}
          />
        </>
      )}
      {(!!id || (kind === 'budgets' && !!old)) && (
        <AppButton
          label={action}
          onPress={() =>
            Alert.alert(
              action + ' ' + titles[kind] + '?',
              kind === 'categories' ? 'History will use the selected category.' : undefined,
              [
                { text: 'Cancel', style: 'cancel' },
                { text: action, onPress: () => save(true) },
              ],
            )
          }
        />
      )}
    </BottomSheet>
  );
}
