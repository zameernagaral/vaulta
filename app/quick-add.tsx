import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import {
  CashbackCardTransition,
  CashbackLinkEmblem3D,
  CashbackSavingsMeter,
} from '../src/components/CashbackVault3D';
import { CoinLanding } from '../src/components/CoinLanding';
import { BottomSheet } from '../src/components/BottomSheet';
import { ShortcutBadgeBanner } from '../src/components/AppShortcuts3D';
import { CheckinBellEmblem3D, CheckinSectionTransition } from '../src/components/DailyCheckin3D';
import { UpiBannerEntrance, UpiPrism3D } from '../src/components/UpiQuickFill3D';
import { AppButton, AppCard, AppInput } from '../src/components/kit';
import { Choices, Label, Problem, Row } from '../src/components/ui';
import { type as typography, useColors } from '../src/theme/tokens';
import { readClipboardText } from '../src/services/clipboard';
import { useSession, useLedger } from '../src/services/navigation';
import { createSplitExpense, equalSplit } from '../src/services/ious';
import { isCashbackAccount } from '../src/services/cashback';
import { isShortcutEntryType } from '../src/services/shortcuts';
import { parseExpense } from '../src/services/spending';
import { crossesLimit, money, paise, view } from '../src/services/summary';
import { localDate, type Entry } from '../src/services/model';
import { parseUpiSnippet, type UpiSuggestion } from '../src/services/upi';

export default function QuickAdd() {
  const c = useColors();
  const ledger = useLedger();
  const {
    id,
    from,
    split,
    snippet,
    source,
    type: typeParam,
    category: categoryParam,
    upiType,
    upiAmount,
    upiNote,
    upiCategory,
    upiAccount,
  } = useLocalSearchParams<{
    id?: string;
    from?: string;
    split?: string;
    snippet?: string;
    source?: string;
    type?: string;
    category?: string;
    upiType?: string;
    upiAmount?: string;
    upiNote?: string;
    upiCategory?: string;
    upiAccount?: string;
  }>();
  const session = useSession();
  const s = useMemo(() => view(ledger.cache), [ledger, session]);
  const old = s.records.find((r) => r.id === id)?.data;
  const initialUpi = useMemo(
    () => (!old && snippet ? parseUpiSnippet(snippet, ledger.cache) : null),
    [old, snippet, ledger.cache],
  );
  const [kind, setKind] = useState<Entry['type']>(
    old?.type ??
      (isShortcutEntryType(typeParam) ? typeParam : undefined) ??
      (upiType === 'income' || upiType === 'expense' ? upiType : initialUpi?.type) ??
      (from ? 'transfer' : 'expense'),
  );
  const [amount, setAmount] = useState(
    old ? String(old.amountPaise / 100) : (upiAmount ?? (initialUpi ? String(initialUpi.amountPaise / 100) : '')),
  );
  const [splitMode, setSplitMode] = useState(Boolean(split) && !old);
  const [myShare, setMyShare] = useState('');
  const [splits, setSplits] = useState<{ person: string; amount: string }[]>([
    { person: '', amount: '' },
  ]);
  const [account, setAccount] = useState(
    old?.accountId ??
      (upiAccount && s.active.some((a) => a.id === upiAccount) ? upiAccount : undefined) ??
      initialUpi?.accountId ??
      from ??
      s.active.find((a) => a.id === s.records[0]?.data.accountId)?.id ??
      s.active[0]?.id ??
      '',
  );
  const [to, setTo] = useState(old?.toAccountId ?? '');
  const [linkedExpenseId, setLinkedExpenseId] = useState(old?.linkedExpenseId ?? '');
  const [category, setCategory] = useState(
    old?.categoryId
      ? s.resolve(old.categoryId)
      : categoryParam
        ? s.resolve(categoryParam)
        : upiCategory
          ? s.resolve(upiCategory)
          : (initialUpi?.categoryId ?? ''),
  );
  const [note, setNote] = useState(old?.note ?? (upiNote || initialUpi?.note || ''));
  const [clipSuggestion, setClipSuggestion] = useState<UpiSuggestion | null>(null);
  const [showCheckinBanner, setShowCheckinBanner] = useState(source === 'checkin' && !old);
  const [showShortcutBanner, setShowShortcutBanner] = useState(source === 'shortcut' && !old);
  const [draft, setDraft] = useState('');
  const [date, setDate] = useState(
    old ? localDate(new Date(old.occurredAt)) : s.current ? localDate() : s.period + '-01',
  );
  const [all, setAll] = useState(false);
  const [keypad, setKeypad] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [landing, setLanding] = useState<{ overBudget: boolean; amount: string; offline: boolean } | null>(null);
  const busy = useRef(false);
  const choices = s.categories.filter((c) => c.data.kind === kind);

  useEffect(() => {
    if (!old && isShortcutEntryType(typeParam)) {
      setKind(typeParam);
      setCategory('');
      setDraft('');
      if (typeParam !== 'income') setLinkedExpenseId('');
    }
  }, [old, typeParam]);

  useEffect(() => {
    if (source === 'shortcut' && !old) {
      setShowShortcutBanner(true);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  }, [source, old]);

  useEffect(() => {
    if (old || upiAmount || snippet) return;
    let active = true;
    void readClipboardText().then((clip) => {
      if (!active || !clip) return;
      const parsed = parseUpiSnippet(clip, ledger.cache);
      if (parsed) setClipSuggestion(parsed);
    });
    return () => {
      active = false;
    };
  }, [old, upiAmount, snippet, ledger.cache]);
  const smart = useMemo(() => {
    if (!draft.trim()) return null;
    try {
      return parseExpense(draft, ledger.cache);
    } catch {
      return null;
    }
  }, [draft, ledger.cache]);
  function save() {
    if (busy.current) return;
    Keyboard.dismiss();
    const fail = (msg: string) => {
      setError(msg);
      AccessibilityInfo.announceForAccessibility(msg);
    };
    if (id && !old) return fail('Entry unavailable. Close and reopen Records.');
    const when = new Date(date + 'T12:00:00');
    if (
      !date.startsWith(s.period + '-') ||
      !Number.isFinite(when.getTime()) ||
      localDate(when) !== date
    )
      return fail('Choose a valid date within ' + s.period + '.');
    if (draft.trim() && !smart)
      return fail('Use amount, category and account. Try 180 snacks upi lite.');
    const value = smart?.amountPaise ?? paise(amount);
    const source = smart?.accountId ?? account;
    const cat = smart?.categoryId ?? category;
    if (!(value > 0)) return fail('Enter a positive amount with up to two decimals.');
    if (!s.active.some((a) => a.id === source)) return fail('Select an active account.');
    if (kind === 'transfer' ? !to || to === source : !choices.some((c) => c.id === cat))
      return fail(kind === 'transfer' ? 'Choose two different accounts.' : 'Choose a category.');
    const occurredAt =
      old && date === localDate(new Date(old.occurredAt))
        ? old.occurredAt
        : date === localDate()
          ? new Date().toISOString()
          : when.toISOString();
    const isSplit = splitMode && kind === 'expense' && !old;
    if (isSplit) {
      const sharePaise = paise(myShare);
      if (!(sharePaise >= 0) || sharePaise >= value) {
        return fail('Enter your share (less than total).');
      }
      const parsedSplits = splits.map((row, idx) => ({
        person: row.person.trim(),
        owedPaise:
          splits.length === 1 && row.amount.trim() === ''
            ? value - sharePaise
            : paise(row.amount),
        idx,
      }));
      for (const row of parsedSplits) {
        if (!row.person) {
          return fail(
            parsedSplits.length === 1
              ? 'Enter who owes you.'
              : `Enter name for person ${row.idx + 1}.`,
          );
        }
        if (!(row.owedPaise > 0)) {
          return fail(`Enter a positive amount for ${row.person}.`);
        }
      }
      const owedSum = parsedSplits.reduce((sum, r) => sum + r.owedPaise, 0);
      if (sharePaise + owedSum !== value) {
        return fail('Split shares must add up to the total.');
      }
      const overBudget =
        sharePaise > 0 &&
        crossesLimit(
          s,
          {
            type: 'expense',
            amountPaise: sharePaise,
            accountId: source,
            toAccountId: null,
            categoryId: cat,
            note: '',
            occurredAt,
            monthKey: s.period,
            deletedAt: null,
            recurringId: null,
          },
          old,
        );
      busy.current = true;
      try {
        createSplitExpense(ledger, {
          totalPaise: value,
          mySharePaise: sharePaise,
          splits: parsedSplits.map(({ person: name, owedPaise }) => ({ person: name, owedPaise })),
          note: [smart?.note, note].filter(Boolean).join(' '),
          accountId: source,
          categoryId: cat,
          occurredAt,
          monthKey: s.period,
        });
      } catch (e) {
        busy.current = false;
        return fail(e instanceof Error ? e.message : 'Could not save split. Try again.');
      }
      setLanding({
        overBudget,
        amount: money(sharePaise > 0 ? sharePaise : value),
        offline: !ledger.online,
      });
      AccessibilityInfo.announceForAccessibility(ledger.online ? 'Saved' : 'Saved offline');
      return;
    }
    const entry: Entry = {
      type: kind,
      amountPaise: value,
      accountId: source,
      toAccountId: kind === 'transfer' ? to : null,
      categoryId: kind === 'transfer' ? null : cat,
      note: [smart?.note, note].filter(Boolean).join(' '),
      occurredAt,
      monthKey: s.period,
      deletedAt: null,
      recurringId: old?.recurringId ?? null,
      linkedExpenseId: kind === 'income' && linkedExpenseId ? linkedExpenseId : null,
    };
    busy.current = true;
    const overBudget = crossesLimit(s, entry, old);
    try {
      ledger.save('transactions', entry, id);
    } catch {
      busy.current = false;
      return fail('Could not save. Check the accounts and try again.');
    }
    setLanding({ overBudget, amount: money(entry.amountPaise), offline: !ledger.online });
    AccessibilityInfo.announceForAccessibility(ledger.online ? 'Saved' : 'Saved offline');
  }
  function change(fn: () => void) {
    setDirty(true);
    setError('');
    setClipSuggestion(null);
    fn();
  }
  function applyClipboardSuggestion() {
    if (!clipSuggestion) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setKind(clipSuggestion.type);
    setAmount(String(clipSuggestion.amountPaise / 100));
    setNote(clipSuggestion.note);
    setCategory(clipSuggestion.categoryId ?? '');
    if (clipSuggestion.accountId) setAccount(clipSuggestion.accountId);
    setDraft('');
    setDirty(true);
    setError('');
    setClipSuggestion(null);
  }
  return (
    <BottomSheet
      title={old ? 'Edit entry' : 'Quick Entry'}
      dirty={dirty && landing === null}
      footer={
        landing !== null ? (
          <CoinLanding {...landing} />
        ) : (
          <View style={{ gap: 8, paddingTop: 8 }}>
            <Problem text={error} />
            <AppButton
              silent
              label={ledger.online ? '✓ Save' : '✓ Save offline'}
              onPress={save}
              disabled={!ledger.cache.ready}
            />
          </View>
        )
      }
    >
      {showShortcutBanner && (
        <ShortcutBadgeBanner type={kind} onDismiss={() => setShowShortcutBanner(false)} />
      )}
      {showCheckinBanner && (
        <CheckinSectionTransition index={0}>
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <CheckinBellEmblem3D size={38} active animate />
                <View style={{ gap: 2, flexShrink: 1 }}>
                  <Label tone="champagne">10-second check-in</Label>
                  <Label small>
                    {s.checkin.loggedToday
                      ? `Log today's cash/UPI · ${s.checkin.todayCount} logged today`
                      : "Log today's cash/UPI · Nothing logged yet today"}
                  </Label>
                </View>
              </View>
              <AppButton label="Dismiss" onPress={() => setShowCheckinBanner(false)} />
            </Row>
          </AppCard>
        </CheckinSectionTransition>
      )}
      {!old && clipSuggestion && (
        <UpiBannerEntrance>
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <UpiPrism3D size={36} active animate />
                <View style={{ gap: 2, flexShrink: 1 }}>
                  <Label tone="champagne">{`UPI detected · ${clipSuggestion.provider}`}</Label>
                  <Label>
                    {`${money(clipSuggestion.amountPaise)} · ${clipSuggestion.merchant || clipSuggestion.note}${
                      clipSuggestion.categoryName ? ' · ' + clipSuggestion.categoryName : ''
                    }`}
                  </Label>
                </View>
              </View>
            </Row>
            <Row>
              <AppButton silent label="Apply" onPress={applyClipboardSuggestion} />
              <AppButton label="Dismiss" onPress={() => setClipSuggestion(null)} />
            </Row>
          </AppCard>
        </UpiBannerEntrance>
      )}
      {!old && !clipSuggestion && (
        <Row>
          <Label small>Copied a UPI payment?</Label>
          <AppButton label="Paste UPI" onPress={() => router.push('/upi-quick-fill')} />
        </Row>
      )}
      <Choices
        items={[
          ['expense', 'Expense'],
          ['income', 'Income'],
          ['transfer', 'Transfer'],
        ]}
        value={kind}
        onChange={(v) =>
          change(() => {
            setKind(v as Entry['type']);
            setCategory('');
            setDraft('');
            if (v !== 'income') setLinkedExpenseId('');
          })
        }
      />
      {kind === 'expense' && !old && (
        <AppInput
          label="Expense"
          placeholder="Try 180 snacks upi lite"
          value={draft}
          onChangeText={(v) => change(() => setDraft(v))}
        />
      )}
      {draft.trim() ? (
        <Label tone="champagne">
          {smart
            ? money(smart.amountPaise) +
              ' · ' +
              s.category(smart.categoryId) +
              ' · ' +
              s.account(smart.accountId)
            : 'Enter amount, category and account'}
        </Label>
      ) : (
        <>
          <Row>
            <View style={{ flexGrow: 1, flexBasis: 145 }}>
              <AppInput
                label="Amount (₹)"
                value={amount}
                onChangeText={(v) => change(() => setAmount(v))}
                keyboardType="decimal-pad"
                showSoftInputOnFocus={!keypad}
              />
            </View>
            <AppButton
              label={keypad ? 'Keyboard' : 'Keypad'}
              onPress={() => {
                Keyboard.dismiss();
                setKeypad(!keypad);
              }}
            />
          </Row>
          {keypad && (
            <View style={{ gap: 4 }}>
              {['123', '456', '789', '.0⌫'].map((group) => (
                <View key={group} style={{ flexDirection: 'row', gap: 8 }}>
                  {[...group].map((k) => (
                    <View key={k} style={{ flex: 1 }}>
                      <AppButton
                        label={k}
                        onPress={() =>
                          change(() => setAmount(k === '⌫' ? amount.slice(0, -1) : amount + k))
                        }
                      />
                    </View>
                  ))}
                </View>
              ))}
            </View>
          )}
          <Label small>{kind === 'transfer' ? 'From' : 'Account'}</Label>
          <Choices
            items={s.active.map((a) => [a.id, a.data.name])}
            value={account}
            onChange={(v) => change(() => setAccount(v))}
          />
          {kind === 'transfer' ? (
            <>
              <Label small>To</Label>
              <Choices
                items={s.active.filter((a) => a.id !== account).map((a) => [a.id, a.data.name])}
                value={to}
                onChange={(v) => change(() => setTo(v))}
              />
            </>
          ) : (
            <>
              <Label small>Category</Label>
              <Choices
                wrap
                items={choices
                  .filter((c, i) => all || i < 6 || c.id === category)
                  .map((c) => [c.id, c.data.name])}
                value={category}
                onChange={(v) => change(() => setCategory(v))}
              />
              {choices.length > 6 && (
                <AppButton
                  label={all ? 'Show fewer' : 'All categories'}
                  onPress={() => setAll(!all)}
                />
              )}
              {kind === 'income' &&
                (isCashbackAccount(s.account(account)) ||
                  /cashback|refund/i.test(s.category(category)) ||
                  Boolean(linkedExpenseId)) &&
                (() => {
                  const recentExpenses = s.records
                    .filter((r) => r.data.type === 'expense')
                    .slice(0, 12);
                  const linkedExp = recentExpenses.find((r) => r.id === linkedExpenseId) ??
                    s.records.find((r) => r.id === linkedExpenseId && r.data.type === 'expense');
                  if (!recentExpenses.length && !linkedExp) return null;
                  const items = [
                    ['', 'No link'] as const,
                    ...recentExpenses.map(
                      (r) =>
                        [
                          r.id,
                          `${s.category(r.data.categoryId)} · ${money(r.data.amountPaise)}`,
                        ] as const,
                    ),
                  ];
                  return (
                    <CashbackCardTransition triggerKey="qa_cashback_link">
                      <View style={{ gap: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <CashbackLinkEmblem3D size={28} active={Boolean(linkedExpenseId)} animate />
                          <Label small>Link to expense (Net Spend)</Label>
                        </View>
                        <Choices
                          items={items}
                          value={linkedExpenseId}
                          onChange={(v) => change(() => setLinkedExpenseId(v))}
                        />
                        {linkedExp && (
                          <View style={{ gap: 6 }}>
                            <CashbackSavingsMeter
                              grossPaise={linkedExp.data.amountPaise}
                              netPaise={Math.max(
                                0,
                                linkedExp.data.amountPaise -
                                  (Number.isSafeInteger(paise(amount)) && paise(amount) > 0
                                    ? paise(amount)
                                    : 0),
                              )}
                            />
                            <Label tone="champagne">
                              {`Reduces ${s.category(linkedExp.data.categoryId)} net spend (${money(linkedExp.data.amountPaise)})`}
                            </Label>
                          </View>
                        )}
                      </View>
                    </CashbackCardTransition>
                  );
                })()}
            </>
          )}
        </>
      )}
      <AppInput
        label="Date (YYYY-MM-DD)"
        value={date}
        onChangeText={(v) => change(() => setDate(v))}
      />
      <AppInput
        label="Note"
        maxLength={500}
        value={note}
        onChangeText={(v) => change(() => setNote(v))}
      />
      {kind === 'expense' && !old && (
        <>
          <AppButton
            label={splitMode ? '✓ Split bill on' : 'Split bill'}
            onPress={() => change(() => setSplitMode(!splitMode))}
          />
          {splitMode &&
            (() => {
              const total = smart?.amountPaise ?? paise(amount);
              const share = myShare.trim() === '' ? NaN : paise(myShare);
              const shareValid = total > 0 && Number.isSafeInteger(share) && share >= 0 && share < total;
              const effectiveOwed = splits.map((row) =>
                splits.length === 1 && row.amount.trim() === '' && shareValid
                  ? total - share
                  : paise(row.amount),
              );
              const allOwedValid = effectiveOwed.every((n) => Number.isSafeInteger(n) && n > 0);
              const assigned =
                (shareValid ? share : 0) +
                effectiveOwed.reduce((sum, n) => sum + (Number.isSafeInteger(n) && n > 0 ? n : 0), 0);
              const remaining = total > 0 ? total - assigned : 0;
              const catId = smart?.categoryId ?? category;
              const catName = catId ? s.category(catId) : 'expense';
              return (
                <View style={{ gap: 8 }}>
                  <Row>
                    {[2, 3, 4].map((ways) => (
                      <AppButton
                        key={ways}
                        label={`÷${ways}`}
                        onPress={() => {
                          if (!(total > 0)) return;
                          const { mySharePaise, shares } = equalSplit(total, ways);
                          change(() => {
                            setMyShare(String(mySharePaise / 100));
                            setSplits((prev) =>
                              shares.map((part, idx) => ({
                                person: prev[idx]?.person ?? '',
                                amount: String(part / 100),
                              })),
                            );
                          });
                        }}
                      />
                    ))}
                  </Row>
                  <AppInput
                    label="Your share (₹)"
                    value={myShare}
                    onChangeText={(v) =>
                      change(() => {
                        setMyShare(v);
                        const nextShare = paise(v);
                        if (
                          splits.length === 1 &&
                          total > 0 &&
                          Number.isSafeInteger(nextShare) &&
                          nextShare >= 0 &&
                          nextShare < total
                        ) {
                          setSplits([{ person: splits[0].person, amount: String((total - nextShare) / 100) }]);
                        }
                      })
                    }
                    keyboardType="decimal-pad"
                    placeholder="e.g. 150 (0 if all owed)"
                  />
                  <SplitRatioBar ratio={shareValid ? share / total : 0} />
                  {splits.map((row, idx) => {
                    const displayAmount =
                      splits.length === 1 && row.amount === '' && shareValid
                        ? String((total - share) / 100)
                        : row.amount;
                    const badgeChar = (row.person.trim()[0] ?? String(idx + 1)).toUpperCase();
                    return (
                      <View
                        key={idx}
                        style={{
                          backgroundColor: c.metal,
                          borderColor: c.edge,
                          borderWidth: 1,
                          borderRadius: 12,
                          padding: 12,
                          gap: 8,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <View
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 16,
                              backgroundColor: c.champagne,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={[typography.hint, { fontWeight: '700', color: c.canvas }]}>
                              {badgeChar}
                            </Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <AppInput
                              label={`Person ${idx + 1}`}
                              value={row.person}
                              onChangeText={(v) =>
                                change(() =>
                                  setSplits((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, person: v } : item)),
                                  ),
                                )
                              }
                              placeholder="e.g. Rohan"
                              maxLength={100}
                            />
                          </View>
                        </View>
                        <Row>
                          <View style={{ flexGrow: 1, flexBasis: 145 }}>
                            <AppInput
                              label={`Person ${idx + 1} owes (₹)`}
                              value={displayAmount}
                              onChangeText={(v) =>
                                change(() =>
                                  setSplits((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, amount: v } : item)),
                                  ),
                                )
                              }
                              keyboardType="decimal-pad"
                              placeholder="e.g. 150"
                            />
                          </View>
                          {splits.length > 1 && (
                            <AppButton
                              label="Remove"
                              onPress={() =>
                                change(() => setSplits((prev) => prev.filter((_, i) => i !== idx)))
                              }
                            />
                          )}
                        </Row>
                      </View>
                    );
                  })}
                  <Row>
                    <AppButton
                      label="+ Add person"
                      onPress={() =>
                        change(() =>
                          setSplits((prev) => [
                            ...prev,
                            { person: '', amount: remaining > 0 ? String(remaining / 100) : '' },
                          ]),
                        )
                      }
                    />
                    {total > 0 && (
                      <AppButton
                        label="Split equally"
                        onPress={() => {
                          const { mySharePaise, shares } = equalSplit(total, splits.length + 1);
                          change(() => {
                            setMyShare(String(mySharePaise / 100));
                            setSplits((prev) =>
                              shares.map((part, idx) => ({
                                person: prev[idx]?.person ?? '',
                                amount: String(part / 100),
                              })),
                            );
                          });
                        }}
                      />
                    )}
                  </Row>
                  {shareValid && allOwedValid && remaining === 0 ? (
                    <Label tone="champagne">
                      Your {catName} budget: {money(share)} · Pending IOUs: {splits.length}{' '}
                      {splits.length === 1 ? 'person' : 'people'} ({money(total - share)})
                    </Label>
                  ) : shareValid ? (
                    <Label tone={remaining < 0 ? 'coral' : undefined} small={remaining >= 0}>
                      {remaining > 0
                        ? `Remaining to assign: ${money(remaining)}`
                        : remaining < 0
                          ? `Over total by ${money(-remaining)}`
                          : 'Enter each person’s owed amount.'}
                    </Label>
                  ) : (
                    <Label small>Enter your share (less than total) and who owes you.</Label>
                  )}
                </View>
              );
            })()}
        </>
      )}
    </BottomSheet>
  );
}

function SplitRatioBar({ ratio }: { ratio: number }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const clamped = Math.min(1, Math.max(0, ratio));
  const progress = useSharedValue(clamped);

  useEffect(() => {
    progress.value = reduced ? clamped : withTiming(clamped, { duration: 240 });
  }, [clamped, progress, reduced]);

  const fillStyle = useAnimatedStyle(() => ({
    width: (progress.value * 100 + '%') as `${number}%`,
  }));

  return (
    <View style={{ gap: 4 }}>
      <View
        style={{
          height: 8,
          borderRadius: 4,
          backgroundColor: c.metal,
          borderWidth: 1,
          borderColor: c.edge,
          overflow: 'hidden',
        }}
      >
        <Animated.View style={[{ height: '100%', backgroundColor: c.champagne }, fillStyle]} />
      </View>
      <Row>
        <Label small>Your share</Label>
        <Label small>Others owe</Label>
      </Row>
    </View>
  );
}
