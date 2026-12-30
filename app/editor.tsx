import { reminders, reminderHelp, reminderKey, setReminder } from '../src/services/reminders';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Keyboard, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  BillHeroStage3D,
  MinimalDetailsDrawer,
  MinimalDueDayPicker,
  MinimalFadeIn,
  MinimalQuickStarters,
} from '../src/components/BillEditor3D';
import { BottomSheet } from '../src/components/BottomSheet';
import { BudgetEnvelope3D } from '../src/components/BudgetModels3D';
import { CategoryToken3D } from '../src/components/Categories3D';
import { VaultShield3D } from '../src/components/SpendableVaultHero';
import { AppButton, AppCard, AppInput } from '../src/components/kit';
import { Label, Choices, Problem, Row } from '../src/components/ui';
import {
  formatOrdinalDay,
  inferBillEmblem,
  matchCategoryForBill,
  type BillEmblemId,
  type BillQuickTemplate,
} from '../src/services/billsGoals';
import { classifyBudgetHealth, suggestBudgetPresets } from '../src/services/budgets';
import {
  CATEGORY_ICONS,
  CATEGORY_TEMPLATES,
  CATEGORY_THEMES,
  normalizeCategoryIcon,
  normalizeCategoryTheme,
  resolveCategoryVisual,
  type CategoryIconId,
  type CategoryThemeId,
} from '../src/services/categories';
import { useLedger } from '../src/services/navigation';
import { JAR_THEMES, normalizeJarTheme } from '../src/services/liquidJars';
import { isAccountProtected } from '../src/services/spendable';
import { entryView, paise, money } from '../src/services/summary';
import { models } from '../src/services/model';
import { useColors } from '../src/theme/tokens';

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
    cache = ledger.cache;
  const s = useMemo(() => entryView(cache), [cache]);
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
  const expenseCategories = useMemo(
    () => s.categories.filter((r) => r.data.kind === 'expense'),
    [s.categories],
  );
  const billAccountOptions = useMemo(
    () => s.active.map((r) => ({ id: r.id, name: r.data.name })),
    [s.active],
  );
  const billCategoryOptions = useMemo(
    () => expenseCategories.map((r) => ({ id: r.id, name: r.data.name })),
    [expenseCategories],
  );
  const [day, setDay] = useState(String(bill?.dayOfMonth ?? 5));
  const [account, setAccount] = useState(bill?.accountId ?? s.active[0]?.id ?? '');
  const [category, setCategory] = useState(
    bill
      ? s.resolve(bill.categoryId)
      : kind === 'recurring'
        ? (expenseCategories[0]?.id ?? '')
        : '',
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [billEmblemOverride, setBillEmblemOverride] = useState<BillEmblemId | null>(null);
  const [billFrequency, setBillFrequency] = useState<'monthly' | 'quarterly' | 'annual'>(
    bill?.frequency ?? 'monthly',
  );
  const [billType, setBillType] = useState<'income' | 'expense'>(bill?.type ?? 'expense');
  const [billReminder, setBillReminder] = useState(false);
  const [billReminderTouched, setBillReminderTouched] = useState(false);
  const [previewPulse, setPreviewPulse] = useState(0);
  const [extra, setExtra] = useState('');
  const [linkedAccount, setLinkedAccount] = useState<string>(goal?.linkedAccountId ?? '');
  const sortedGoalAccounts = useMemo(() => {
    return [...s.active].sort((x, y) => {
      const score = (acc: typeof x) =>
        acc.data.name.toLowerCase().includes('indian bank')
          ? 0
          : acc.data.type === 'emergency' || acc.data.type === 'investment'
            ? 1
            : 2;
      return score(x) - score(y) || x.data.sortOrder - y.data.sortOrder;
    });
  }, [s.active]);
  const colors = useColors();
  const initialCatVisual = c
    ? resolveCategoryVisual(c)
    : { icon: (target === 'income' ? 'salary' : 'tag') as CategoryIconId, theme: CATEGORY_THEMES[0] };
  const [catIcon, setCatIcon] = useState<CategoryIconId>(initialCatVisual.icon);
  const [catColor, setCatColor] = useState<CategoryThemeId>(initialCatVisual.theme.id);
  const [jarTheme, setJarTheme] = useState(() => normalizeJarTheme(goal?.color));
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false),
    [done, setDone] = useState(false);
  useEffect(() => {
    if (done) router.back();
  }, [done]);
  useEffect(() => {
    if (kind !== 'recurring' || !id) return;
    let active = true;
    void reminders(cache.uid)
      .then((keys) => {
        if (active) setBillReminder(keys.includes(reminderKey(cache.uid, id)));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [cache.uid, id, kind]);
  const update = useCallback((fn: () => void) => {
    setDirty(true);
    setError('');
    fn();
  }, []);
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
                icon: normalizeCategoryIcon(catIcon),
                color: normalizeCategoryTheme(catColor),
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
        case 'recurring': {
          if (
            !remove &&
            (!account || !category || !Number.isInteger(+day) || +day < 1 || +day > 31)
          )
            return fail('Choose an account, category and day from 1 to 31.');
          const savedId = ledger.save(
            'recurring',
            remove
              ? null
              : {
                  title,
                  type: billType,
                  amountPaise: n,
                  accountId: account,
                  categoryId: category,
                  dayOfMonth: +day,
                  lastPaidMonth: bill?.lastPaidMonth ?? null,
                  isActive: true,
                  frequency: billFrequency,
                },
            id || undefined,
          );
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          if (remove && id) {
            void reminders(cache.uid)
              .then((keys) =>
                keys.includes(reminderKey(cache.uid, id))
                  ? setReminder(cache.uid, id, +day, false)
                  : undefined,
              )
              .catch(reminderHelp);
          } else if (!remove) {
            if (billReminderTouched) {
              void setReminder(cache.uid, savedId, +day, billReminder, true).catch(reminderHelp);
            } else if (id && bill && +day !== bill.dayOfMonth) {
              void reminders(cache.uid)
                .then((keys) =>
                  keys.includes(reminderKey(cache.uid, id))
                    ? setReminder(cache.uid, id, +day, true)
                    : undefined,
                )
                .catch(reminderHelp);
            }
          }
          break;
        }
        case 'goals': {
          const linkedBal = linkedAccount
            ? s.accounts.find((acc) => acc.id === linkedAccount)?.data.balance
            : undefined;
          ledger.save(
            'goals',
            remove
              ? null
              : {
                  title,
                  targetPaise: n,
                  savedPaise:
                    linkedBal !== undefined
                      ? Math.max(0, linkedBal)
                      : (goal?.savedPaise ?? 0) + (extra ? paise(extra) : 0),
                  targetDate: goal?.targetDate ?? null,
                  color: jarTheme,
                  icon: goal?.icon ?? 'savings',
                  linkedAccountId: linkedAccount || null,
                },
            id || undefined,
          );
          break;
        }
        default:
          return fail('Unknown editor.');
      }
      setDone(true);
    } catch {
      fail('Check the values and try again.');
    }
  }
  const action = kind === 'accounts' ? (a?.isArchived ? 'Restore' : 'Archive') : 'Delete';
  const sheetTitle =
    kind === 'budgets'
      ? s.category(target)
      : kind === 'recurring'
        ? id
          ? 'Edit bill'
          : 'Add bill'
        : titles[kind];
  const saveLabel = kind === 'recurring' ? (id ? 'Save changes' : 'Save bill') : 'Save';
  const handleSelectBillTemplate = useCallback(
    (tpl: BillQuickTemplate) => {
      update(() => {
        setSelectedTemplateId(tpl.id);
        setBillEmblemOverride(tpl.emblem);
        setName(tpl.title);
        setAmount(String(tpl.amountPaise / 100));
        setDay(String(tpl.dayOfMonth));
        const matched = matchCategoryForBill(tpl.categoryHints, s.categories);
        if (matched) setCategory(matched);
        setPreviewPulse((p) => p + 1);
      });
    },
    [s.categories, update],
  );
  const handleBillAmountChange = useCallback(
    (v: string) => update(() => setAmount(v)),
    [update],
  );
  const handleBillDayChange = useCallback(
    (nextDay: number) =>
      update(() => {
        setDay(String(nextDay));
        setPreviewPulse((p) => p + 1);
      }),
    [update],
  );
  const handleBillReminderToggle = useCallback(
    (next: boolean) =>
      update(() => {
        setBillReminder(next);
        setBillReminderTouched(true);
      }),
    [update],
  );
  const handleBillAccountSelect = useCallback(
    (nextId: string) => update(() => setAccount(nextId)),
    [update],
  );
  const handleBillCategorySelect = useCallback(
    (nextId: string) => update(() => setCategory(nextId)),
    [update],
  );
  return (
    <BottomSheet
      title={sheetTitle}
      expanded={kind === 'recurring'}
      dirty={dirty && !done}
      footer={
        <>
          <Problem text={error} />
          <AppButton label={saveLabel} disabled={done} onPress={() => save()} />
        </>
      }
    >
      {kind !== 'budgets' && kind !== 'recurring' && (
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
      {kind === 'budgets' && (() => {
        const spent = s.spent.get(target) ?? 0;
        const draftPaise = paise(amount);
        const validLimit = Number.isFinite(draftPaise) && draftPaise > 0 ? draftPaise : 0;
        const health = classifyBudgetHealth(spent, validLimit);
        const usedPct = validLimit > 0 ? Math.round((spent / validLimit) * 100) : 0;
        const presets = suggestBudgetPresets(spent);
        return (
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                <BudgetEnvelope3D usedPct={usedPct} health={health} size={56} animate />
                <View style={{ flex: 1, gap: 2 }}>
                  <Label heading>{`${money(spent)} spent`}</Label>
                  <Label small tone={health === 'over' ? 'coral' : health === 'near' ? 'amber' : 'champagne'}>
                    {validLimit > 0
                      ? spent > validLimit
                        ? `Over by ${money(spent - validLimit)} (${usedPct}%)`
                        : `${money(validLimit - spent)} left (${usedPct}% used)`
                      : 'Choose a preset or enter a limit'}
                  </Label>
                </View>
              </View>
            </Row>
            <Label small>Quick presets</Label>
            <Choices
              wrap
              items={presets.map((p) => [String(p / 100), money(p)])}
              value={amount}
              onChange={(v) => update(() => setAmount(v))}
            />
          </AppCard>
        );
      })()}
      {kind !== 'categories' && kind !== 'recurring' && (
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
          <Label small>Connect to bank account</Label>
          <Choices
            wrap
            items={[
              ['', 'Manual jar'],
              ...sortedGoalAccounts.map((acc): [string, string] => [acc.id, acc.data.name]),
            ]}
            value={linkedAccount}
            onChange={(v) => update(() => setLinkedAccount(v))}
          />
          {linkedAccount ? (
            <Label small tone="champagne">
              Balance syncs automatically from{' '}
              {s.accounts.find((acc) => acc.id === linkedAccount)?.data.name ?? 'account'}.
            </Label>
          ) : (
            <AppInput
              label="Add contribution (₹)"
              value={extra}
              keyboardType="decimal-pad"
              onChangeText={(v) => update(() => setExtra(v))}
            />
          )}
          <Label small>Liquid theme</Label>
          <Choices
            wrap
            items={JAR_THEMES.map((t) => [t.id, t.label])}
            value={jarTheme}
            onChange={(v) => update(() => setJarTheme(normalizeJarTheme(v)))}
          />
        </>
      )}
      {kind === 'recurring' && (() => {
        const draftPaise = paise(amount);
        const validPaise = Number.isFinite(draftPaise) && draftPaise > 0 ? draftPaise : 0;
        const parsedDay = Number.isInteger(+day) && +day >= 1 && +day <= 31 ? +day : 1;
        const emblem = billEmblemOverride ?? inferBillEmblem(name);
        const selectedAccountObj = s.active.find((r) => r.id === account);
        const selectedCategoryObj = expenseCategories.find((r) => r.id === category);

        return (
          <View style={{ gap: 20 }}>
            {/* 1. Serene 3D Sculpted Totem + Centered Hero Amount */}
            <MinimalFadeIn index={0}>
              <BillHeroStage3D
                emblem={emblem}
                amountText={amount}
                amountPaise={validPaise}
                dayOfMonth={parsedDay}
                pulseKey={previewPulse}
                onChangeAmount={handleBillAmountChange}
              />
            </MinimalFadeIn>

            {/* 2. Strictly 3 1-Tap Starters (new bill only) */}
            {!id && (
              <MinimalFadeIn index={1}>
                <MinimalQuickStarters
                  selectedId={selectedTemplateId}
                  onSelect={handleSelectBillTemplate}
                />
              </MinimalFadeIn>
            )}

            {/* 3. Single Clean Bill Name Input */}
            <MinimalFadeIn index={2}>
              <AppInput
                label="Bill name"
                placeholder="e.g. House Rent, Wi-Fi"
                maxLength={100}
                value={name}
                onChangeText={(v) =>
                  update(() => {
                    setSelectedTemplateId(null);
                    setBillEmblemOverride(null);
                    setName(v);
                  })
                }
              />
            </MinimalFadeIn>

            {/* 4. Hick's Law Due Day Row (4 quick days + expandable 1-31 grid) */}
            <MinimalFadeIn index={3}>
              <MinimalDueDayPicker day={parsedDay} onChangeDay={handleBillDayChange} />
            </MinimalFadeIn>

            {/* Frequency & Type */}
            <MinimalFadeIn index={4}>
              <View style={{ gap: 8 }}>
                <Label small>Schedule</Label>
                <Choices
                  wrap
                  items={[
                    ['monthly', 'Monthly'],
                    ['quarterly', 'Quarterly'],
                    ['annual', 'Annual'],
                  ]}
                  value={billFrequency}
                  onChange={(v) =>
                    update(() => setBillFrequency(v as 'monthly' | 'quarterly' | 'annual'))
                  }
                />
                <Choices
                  wrap
                  items={[
                    ['expense', 'Expense bill'],
                    ['income', 'Recurring income'],
                  ]}
                  value={billType}
                  onChange={(v) => update(() => setBillType(v as 'income' | 'expense'))}
                />
              </View>
            </MinimalFadeIn>

            {/* 5. Progressive Disclosure Details (Account, Category, Reminder) */}
            <MinimalFadeIn index={5}>
              <MinimalDetailsDrawer
                accountName={selectedAccountObj?.data.name ?? ''}
                categoryName={selectedCategoryObj?.data.name ?? ''}
                ordinalDay={formatOrdinalDay(parsedDay)}
                reminderEnabled={billReminder}
                onToggleReminder={handleBillReminderToggle}
                accounts={billAccountOptions}
                selectedAccountId={account}
                onSelectAccount={handleBillAccountSelect}
                categories={billCategoryOptions}
                selectedCategoryId={category}
                onSelectCategory={handleBillCategorySelect}
              />
            </MinimalFadeIn>
          </View>
        );
      })()}
      {kind === 'categories' && (
        <View style={{ gap: 16 }}>
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
            <CategoryToken3D icon={catIcon} theme={catColor} size={78} animate selected pedestal />
            <Label heading>{name.trim() || 'New category'}</Label>
          </View>

          {!id && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {CATEGORY_TEMPLATES.filter((t) => t.kind === (target === 'income' ? 'income' : 'expense'))
                .slice(0, 3)
                .map((tpl) => (
                  <Pressable
                    key={tpl.name}
                    accessibilityRole="button"
                    accessibilityLabel={`Starter ${tpl.name}`}
                    onPress={() =>
                      update(() => {
                        setName(tpl.name);
                        setCatIcon(tpl.icon);
                        setCatColor(tpl.color);
                      })
                    }
                    style={{
                      minHeight: 48,
                      paddingHorizontal: 14,
                      borderRadius: 99,
                      backgroundColor: colors.metal,
                      borderWidth: 1,
                      borderColor: colors.edge,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Label small>{`+ ${tpl.name}`}</Label>
                  </Pressable>
                ))}
            </ScrollView>
          )}

          <View style={{ gap: 8 }}>
            <Label small>Icon</Label>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {CATEGORY_ICONS.map((opt) => {
                const active = catIcon === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Icon ${opt.label}`}
                    onPress={() => update(() => setCatIcon(opt.id))}
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 16,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: active ? colors.raised : colors.metal,
                      borderWidth: 1,
                      borderColor: active ? colors.champagne : colors.edge,
                    }}
                  >
                    <CategoryToken3D icon={opt.id} theme={catColor} size={36} animate={false} />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View style={{ gap: 8 }}>
            <Label small>Finish</Label>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              {CATEGORY_THEMES.map((t) => {
                const active = catColor === t.id;
                return (
                  <Pressable
                    key={t.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={t.label}
                    onPress={() => update(() => setCatColor(t.id))}
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 2,
                      borderColor: active ? colors.champagne : 'transparent',
                    }}
                  >
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: t.accentDark,
                        borderWidth: 1,
                        borderColor: t.rimStops[0],
                      }}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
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
      {kind === 'accounts' && !!id && (
        <AppButton
          label="Delete account"
          onPress={() =>
            Alert.alert(
              'Delete account permanently?',
              'This removes the account from your wallet. Past transactions remain in your history.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () => {
                    try {
                      ledger.save('accounts', null, id);
                      setDirty(false);
                      router.back();
                    } catch {
                      setError('Could not delete account. Try again.');
                    }
                  },
                },
              ],
            )
          }
        />
      )}
    </BottomSheet>
  );
}
