import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, Pressable, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  ReduceMotion,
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
import { QuickEntryWallet } from '../src/components/QuickEntryWallet';
import { CoinLanding } from '../src/components/CoinLanding';
import { BottomSheet } from '../src/components/BottomSheet';
import { ShortcutBadgeBanner, ShortcutSectionTransition } from '../src/components/AppShortcuts3D';
import { CheckinBellEmblem3D, CheckinSectionTransition } from '../src/components/DailyCheckin3D';
import {
  UpiBannerEntrance,
  UpiKeycapButton,
  UpiProviderBadge3D,
  UpiQuietLink,
} from '../src/components/UpiQuickFill3D';
import { AppButton, AppCard, AppInput } from '../src/components/kit';
import { Choices, Label, Problem, Row } from '../src/components/ui';
import { type as typography, useColors } from '../src/theme/tokens';
import { readClipboardText } from '../src/services/clipboard';
import { useSession, useLedger } from '../src/services/navigation';
import { createSplitExpense, equalSplit } from '../src/services/ious';
import { dismissQueuedItem, getAutoCaptureState } from '../src/services/autoCapture';
import { isCashbackAccount } from '../src/services/cashback';
import { isShortcutEntryType } from '../src/services/shortcuts';
import { summarizeCheckin } from '../src/services/checkin';
import { prepareExpenseParser } from '../src/services/spending';
import { crossesLimit, entryView, money, paise } from '../src/services/summary';
import { localDate, type Entry } from '../src/services/model';
import { parseUpiSnippet, type UpiSuggestion } from '../src/services/upi';

const revealOptions = FadeIn.duration(120).reduceMotion(ReduceMotion.System);

export default function QuickAdd() {
  const c = useColors();
  const ledger = useLedger();
  const {
    id,
    captureId,
    from,
    to: toParam,
    split,
    snippet,
    source: sourceParam,
    type: typeParam,
    category: categoryParam,
    upiType,
    upiAmount,
    upiNote,
    upiCategory,
    upiAccount,
  } = useLocalSearchParams<{
    id?: string;
    captureId?: string;
    from?: string;
    to?: string;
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
  const s = useMemo(() => entryView(ledger.cache), [ledger, session]);
  const ready = useMemo(() => ledger.cache.ready, [ledger, session]);
  const capture = captureId
    ? getAutoCaptureState(ledger.cache.uid).queue.find((item) => item.id === captureId)?.parsed
    : undefined;
  const old = useMemo(
    () =>
      id
        ? s.records.find((r) => r.id === id)?.data ??
          ledger.cache.findTransaction(id)?.data
        : undefined,
    [id, ledger, s],
  );
  const entryPeriod = capture
    ? localDate(new Date(capture.occurredAt)).slice(0, 7)
    : old
      ? old.monthKey
      : s.period;
  const initialUpi = useMemo(
    () => (!old && snippet ? parseUpiSnippet(snippet, ledger.cache) : null),
    [old, snippet, ledger.cache],
  );
  const initialEntry = old ?? capture;
  const [kind, setKind] = useState<Entry['type']>(
    old?.type ?? capture?.type ??
      (isShortcutEntryType(typeParam) ? typeParam : undefined) ??
      (upiType === 'income' || upiType === 'expense' ? upiType : initialUpi?.type) ??
      (from ? 'transfer' : 'expense'),
  );
  const safeUpiAmount =
    upiAmount && /^\d{1,9}(?:\.\d{1,2})?$/.test(upiAmount.trim()) ? upiAmount.trim() : undefined;
  const safeUpiNote = upiNote ? upiNote.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 500) : '';
  const [amount, setAmount] = useState(
    initialEntry ? String(initialEntry.amountPaise / 100) : (safeUpiAmount ?? (initialUpi ? String(initialUpi.amountPaise / 100) : '')),
  );
  const [splitMode, setSplitMode] = useState(Boolean(split) && !old);
  const [myShare, setMyShare] = useState('');
  const [splits, setSplits] = useState<{ person: string; amount: string }[]>([
    { person: '', amount: '' },
  ]);
  const [account, setAccount] = useState(() =>
    old?.accountId ??
      (capture ? capture.accountId ?? '' : undefined) ??
      (upiAccount && s.active.some((a) => a.id === upiAccount) ? upiAccount : undefined) ??
      initialUpi?.accountId ??
      from ??
      s.active.find((a) => a.id === s.records[0]?.data.accountId)?.id ??
      s.active[0]?.id ??
      '',
  );
  const [to, setTo] = useState(old?.toAccountId ?? capture?.toAccountId ?? toParam ?? '');
  const [linkedExpenseId, setLinkedExpenseId] = useState(old?.linkedExpenseId ?? '');
  const [category, setCategory] = useState(() =>
    old?.categoryId
      ? s.resolve(old.categoryId)
      : capture ? capture.categoryId ?? '' : categoryParam
        ? s.resolve(categoryParam)
        : upiCategory
          ? s.resolve(upiCategory)
          : (initialUpi?.categoryId ?? ''),
  );
  const [note, setNote] = useState(old?.note ?? capture?.note ?? (safeUpiNote || initialUpi?.note || ''));
  const [clipSuggestion, setClipSuggestion] = useState<UpiSuggestion | null>(null);
  const [showCheckinBanner, setShowCheckinBanner] = useState(sourceParam === 'checkin' && !old);
  const [showShortcutBanner, setShowShortcutBanner] = useState(sourceParam === 'shortcut' && !old);
  const [oneLine, setOneLine] = useState(false);
  const [draft, setDraft] = useState('');
  const [date, setDate] = useState(() =>
    initialEntry ? localDate(new Date(initialEntry.occurredAt)) : s.current ? localDate() : s.period + '-01',
  );
  const [detailsOpen, setDetailsOpen] = useState(Boolean(old || note));
  const [picker, setPicker] = useState<'account' | 'category' | 'to' | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [keypad, setKeypad] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [landing, setLanding] = useState<{ overBudget: boolean; amount: string; offline: boolean } | null>(null);
  const busy = useRef(false);
  const accountItems = useMemo(() => s.active.map((a): [string, string] => [a.id, a.data.name]), [s]);
  const destinationItems = useMemo(() => kind === 'transfer' ? accountItems.filter(([id]) => id !== account) : [], [kind, accountItems, account]);
  const categoryItems = useMemo(() => s.categories.filter((c) => c.data.kind === kind)
    .map((c): [string, string] => [c.id, c.data.name]), [s, kind]);
  const checkin = useMemo(() => showCheckinBanner ? summarizeCheckin(ledger.cache) : null, [showCheckinBanner, ledger, session]);
  const parseDraft = useMemo(() => oneLine ? prepareExpenseParser(ledger.cache) : null, [oneLine, ledger, session]);

  useEffect(() => {
    if (!old && isShortcutEntryType(typeParam)) {
      setOneLine(false);
      setKind(typeParam);
      setCategory('');
      setDraft('');
      if (typeParam !== 'income') setLinkedExpenseId('');
    }
  }, [old, typeParam]);

  useEffect(() => {
    if (sourceParam === 'shortcut' && !old) {
      setShowShortcutBanner(true);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  }, [sourceParam, old]);

  function checkClipboardForUpi() {
    void readClipboardText().then((clip) => {
      if (!clip) {
        setError('Clipboard is empty.');
        return;
      }
      const parsed = parseUpiSnippet(clip, ledger.cache);
      if (parsed) {
        setClipSuggestion(parsed);
        setError('');
      } else {
        setError('No UPI payment text found in clipboard.');
      }
    });
  }
  const smart = useMemo(() => {
    if (!parseDraft || !draft.trim()) return null;
    try {
      return parseDraft(draft);
    } catch {
      return null;
    }
  }, [draft, parseDraft]);
  function save() {
    if (busy.current) return;
    Keyboard.dismiss();
    const fail = (msg: string) => {
      setError(msg);
      AccessibilityInfo.announceForAccessibility(msg);
    };
    if (id && (!old || old.deletedAt)) return fail('Entry unavailable. Close and reopen Records.');
    if (captureId && !capture) return fail('This alert is no longer in Needs Review.');
    const when = new Date(date + 'T12:00:00');
    if (
      !date.startsWith(entryPeriod + '-') ||
      !Number.isFinite(when.getTime()) ||
      localDate(when) !== date
    )
      return fail('Choose a valid date within ' + entryPeriod + '.');
    if (oneLine && !smart)
      return fail('Use amount, category and account. Try 180 snacks upi lite.');
    const value = smart?.amountPaise ?? paise(amount);
    const source = smart?.accountId ?? account;
    const cat = smart?.categoryId ?? category;
    if (!(value > 0)) return fail('Enter a positive amount with up to two decimals.');
    if (!s.active.some((a) => a.id === source)) return fail('Select an active account.');
    if (kind === 'transfer' ? !to || to === source : !categoryItems.some(([id]) => id === cat)) {
      if (!oneLine) setPicker(kind === 'transfer' ? 'to' : 'category');
      return fail(kind === 'transfer' ? 'Choose two different accounts.' : 'Choose a category.');
    }
    const occurredAt =
      initialEntry && date === localDate(new Date(initialEntry.occurredAt))
        ? initialEntry.occurredAt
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
      monthKey: entryPeriod,
      deletedAt: null,
      recurringId: old?.recurringId ?? (capture && kind === capture.type &&
        source === capture.accountId && cat === capture.categoryId && value === capture.amountPaise
        ? capture.recurringId ?? null : null),
      linkedExpenseId: kind === 'income' && linkedExpenseId ? linkedExpenseId : null,
    };
    busy.current = true;
    const overBudget = entryPeriod === s.period && crossesLimit(s, entry, old);
    try {
      if (entryPeriod !== s.period) {
        ledger.save('transactions', entry, id, { allowOtherMonth: true });
      } else {
        ledger.save('transactions', entry, id);
      }
      if (captureId) dismissQueuedItem(ledger.cache.uid, captureId);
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
    setOneLine(false);
    setKind(clipSuggestion.type);
    setAmount(String(clipSuggestion.amountPaise / 100));
    setNote(clipSuggestion.note);
    setDetailsOpen(Boolean(clipSuggestion.note));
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
            <UpiKeycapButton
              primary
              silent
              label={ledger.online ? '✓ Save' : '✓ Save offline'}
              onPress={save}
              disabled={!ready}
            />
          </View>
        )
      }
    >
      {showShortcutBanner && (
        <ShortcutBadgeBanner type={kind} onDismiss={() => setShowShortcutBanner(false)} />
      )}
      {checkin && (
        <CheckinSectionTransition index={0}>
          <AppCard>
            <Row>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <CheckinBellEmblem3D size={38} active animate />
                <View style={{ gap: 2, flexShrink: 1 }}>
                  <Label tone="champagne">10-second check-in</Label>
                  <Label small>
                    {checkin.loggedToday
                      ? `Log today's cash/UPI · ${checkin.todayCount} logged today`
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
                <UpiProviderBadge3D provider={clipSuggestion.provider} size={40} animate />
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
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <UpiKeycapButton silent primary label="Apply" onPress={applyClipboardSuggestion} />
              </View>
              <UpiQuietLink label="Dismiss" onPress={() => setClipSuggestion(null)} />
            </View>
          </AppCard>
        </UpiBannerEntrance>
      )}
      <View style={{ flexDirection: 'row', backgroundColor: c.metal, borderRadius: 16, padding: 4, gap: 3 }}>
        {(['expense', 'income', 'transfer'] as const).map((value) => {
          const selected = value === kind;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => {
                if (selected) return;
                change(() => {
                  setOneLine(false);
                  setKind(value);
                  setPicker(null);
                  setToolsOpen(false);
                  setCategory('');
                  setDraft('');
                  if (value !== 'income') setLinkedExpenseId('');
                });
              }}
              style={({ pressed }) => ({
                flex: 1, minHeight: 48, paddingVertical: 8, justifyContent: 'center',
                borderRadius: 12, backgroundColor: selected ? c.champagne : pressed ? c.raised : c.metal,
              })}
            >
              <Text style={[typography.hint, { textAlign: 'center', fontWeight: '700', color: selected ? c.canvas : c.secondary }]}>
                {{ expense: 'Expense', income: 'Income', transfer: 'Transfer' }[value]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          {oneLine ? (
            <AppInput
              label="Expense"
              placeholder="Try 180 snacks upi lite"
              value={draft}
              onChangeText={(v) => change(() => setDraft(v))}
            />
          ) : (
            <AppInput
              label="Amount (₹)"
              placeholder="0.00"
              style={[typography.amount, { color: c.champagne }]}
              value={amount}
              onChangeText={(v) => change(() => setAmount(v))}
              keyboardType="decimal-pad"
              showSoftInputOnFocus={!keypad}
            />
          )}
        </View>
        {!oneLine && (
          <ShortcutSectionTransition key={kind}>
            <QuickEntryWallet kind={kind} />
          </ShortcutSectionTransition>
        )}
      </View>
      {oneLine ? (
        <Label tone="champagne">
          {smart
            ? [money(smart.amountPaise), s.category(smart.categoryId), s.account(smart.accountId)].join(' · ')
            : 'Enter amount, category and account'}
        </Label>
      ) : (
        <>
          {keypad && (
            <Animated.View entering={revealOptions}>
              <View style={{ gap: 4 }}>
                {['123', '456', '789', '.0⌫'].map((group) => (
                  <View key={group} style={{ flexDirection: 'row', gap: 8 }}>
                    {[...group].map((k) => (
                      <View key={k} style={{ flex: 1 }}>
                        <AppButton
                          label={k}
                          onPress={() =>
                            change(() => setAmount((current) => k === '⌫' ? current.slice(0, -1) : current + k))
                          }
                        />
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </Animated.View>
          )}
          <View style={{ borderTopWidth: 1, borderColor: c.raised }}>
            <EntryPicker
              label={kind === 'transfer' ? 'From' : 'Account'}
              value={account}
              items={accountItems}
              open={picker === 'account'}
              onToggle={() => setPicker(picker === 'account' ? null : 'account')}
              onSelect={(v) => change(() => {
                setAccount(v);
                if (v === to) setTo('');
                setPicker(null);
              })}
            />
            {kind === 'transfer' ? (
              <EntryPicker
                label="To"
                value={to}
                items={destinationItems}
                open={picker === 'to'}
                onToggle={() => setPicker(picker === 'to' ? null : 'to')}
                onSelect={(v) => change(() => { setTo(v); setPicker(null); })}
              />
            ) : (
              <>
                {categoryItems.length > 0 && picker !== 'category' && (
                  <View style={{ gap: 6 }}>
                    <Choices
                      wrap
                      items={categoryItems.slice(0, 6)}
                      value={category}
                      onChange={(v) => change(() => setCategory(v))}
                    />
                  </View>
                )}
                <EntryPicker
                  label="Category"
                  value={category}
                  items={categoryItems}
                  open={picker === 'category'}
                  onToggle={() => setPicker(picker === 'category' ? null : 'category')}
                  onSelect={(v) => change(() => { setCategory(v); setPicker(null); })}
                />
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
          </View>
        </>
      )}
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Date and note"
          accessibilityState={{ expanded: detailsOpen }}
          onPress={() => setDetailsOpen(!detailsOpen)}
          style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }}
        >
          <View style={{ flex: 1 }}>
            <Label>Date and note</Label>
            <Text numberOfLines={2} style={[typography.hint, { color: c.secondary }]}>
              {[date === localDate() ? 'Today' : date, note || 'No note'].join(' · ')}
            </Text>
          </View>
          <Label tone="champagne">{detailsOpen ? 'Close details' : 'Edit'}</Label>
        </Pressable>
        {detailsOpen && (
          <Animated.View entering={revealOptions}>
            <View style={{ gap: 10 }}>
              {(() => {
                const todayStr = localDate();
                const y = new Date();
                y.setDate(y.getDate() - 1);
                const yesterdayStr = localDate(y);
                const dateChips: [string, string][] = [];
                if (todayStr.startsWith(s.period + '-')) dateChips.push([todayStr, 'Today']);
                if (yesterdayStr.startsWith(s.period + '-')) dateChips.push([yesterdayStr, 'Yesterday']);
                return dateChips.length > 0 ? (
                  <Choices
                    items={dateChips}
                    value={date}
                    onChange={(v) => change(() => setDate(v))}
                  />
                ) : null;
              })()}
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
            </View>
          </Animated.View>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: toolsOpen }}
        onPress={() => setToolsOpen(!toolsOpen)}
        style={{ alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' }}
      >
        <Label tone="champagne">Entry options</Label>
      </Pressable>
      {toolsOpen && (
        <Animated.View entering={revealOptions}>
          <Row>
            {!oneLine && (
              <AppButton
                label={keypad ? 'Keyboard' : 'Keypad'}
                onPress={() => {
                  Keyboard.dismiss();
                  setKeypad(!keypad);
                  setToolsOpen(false);
                }}
              />
            )}
            {kind === 'expense' && !old && (
              <AppButton
                label={oneLine ? 'Use amount field' : 'Type in one line'}
                onPress={() => {
                  Keyboard.dismiss();
                  if (oneLine && smart) {
                    setAmount(String(smart.amountPaise / 100));
                    setAccount(smart.accountId);
                    setCategory(smart.categoryId ?? '');
                    if (smart.note) {
                      setNote([smart.note, note].filter(Boolean).join(' '));
                      setDraft('');
                    }
                  }
                  setOneLine(!oneLine);
                  setToolsOpen(false);
                }}
              />
            )}
            {!old && !clipSuggestion && (
              <>
                <AppButton label="Check clipboard" onPress={checkClipboardForUpi} />
                <AppButton label="Paste UPI" onPress={() => router.push('/upi-quick-fill')} />
              </>
            )}
            {kind === 'expense' && !old && !splitMode && (
              <AppButton
                label="Split bill"
                onPress={() => change(() => { setSplitMode(true); setToolsOpen(false); })}
              />
            )}
          </Row>
        </Animated.View>
      )}
      {kind === 'expense' && !old && splitMode && (
        <>
          <AppButton label="✓ Split bill on" onPress={() => change(() => setSplitMode(false))} />
          {(() => {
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

function EntryPicker({ label, value, items, open, onToggle, onSelect }: {
  label: string;
  value: string;
  items: [string, string][];
  open: boolean;
  onToggle: () => void;
  onSelect: (value: string) => void;
}) {
  const c = useColors();
  const selected = items.find(([id]) => id === value)?.[1];
  return (
    <View style={{ borderBottomWidth: 1, borderColor: c.raised }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + ', ' + (selected ?? 'Choose')}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <Label>{label}</Label>
        <Text style={[typography.body, { flex: 1, textAlign: 'right', color: c.champagne }]}>
          {open ? 'Close' : selected ?? 'Choose'}
        </Text>
        <Text accessible={false} style={{ color: c.secondary }}>{open ? '−' : '⌄'}</Text>
      </Pressable>
      {open && (
        <Animated.View entering={revealOptions}>
          <View style={{ paddingBottom: 12 }}>
            <Choices wrap items={items} value={value} onChange={onSelect} />
          </View>
        </Animated.View>
      )}
    </View>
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
