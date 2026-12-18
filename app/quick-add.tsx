import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useReducedMotion,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton, AppInput } from '../src/components/kit';
import { Choices, Label, Problem, Row } from '../src/components/ui';
import { useSession, useLedger } from '../src/services/navigation';
import { parseExpense } from '../src/services/spending';
import { crossesLimit, money, paise, view } from '../src/services/summary';
import { localDate, type Entry } from '../src/services/model';
import { useColors } from '../src/theme/tokens';

function Landing({ double }: { double: boolean }) {
  const c = useColors(),
    reduced = useReducedMotion(),
    y = useSharedValue(-24),
    scale = useSharedValue(0.94);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }, { scale: scale.value }],
  }));
  useEffect(() => {
    let live = true;
    function contact() {
      if (!live) return;
      const pulse = () =>
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      pulse();
      if (double) setTimeout(pulse, 90);
    }
    if (reduced) contact();
    else
      y.value = withTiming(0, { duration: 140 }, (done) => {
        if (done) {
          scale.value = withSpring(1);
          scheduleOnRN(contact);
        }
      });
    const timer = setTimeout(() => router.back(), 280);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [double, reduced, scale, y]);
  return (
    <View style={{ minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
      {!reduced && (
        <Animated.View
          style={[{ width: 16, height: 16, borderRadius: 8, backgroundColor: c.champagne }, style]}
        />
      )}
      <Label tone="champagne">✓ Saved</Label>
    </View>
  );
}

export default function QuickAdd() {
  const ledger = useLedger();
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const session = useSession();
  const s = useMemo(() => view(ledger.cache), [ledger, session]);
  const old = s.records.find((r) => r.id === id)?.data;
  const [kind, setKind] = useState<Entry['type']>(old?.type ?? (from ? 'transfer' : 'expense'));
  const [amount, setAmount] = useState(old ? String(old.amountPaise / 100) : '');
  const [account, setAccount] = useState(
    old?.accountId ??
      from ??
      s.active.find((a) => a.id === s.records[0]?.data.accountId)?.id ??
      s.active[0]?.id ??
      '',
  );
  const [to, setTo] = useState(old?.toAccountId ?? '');
  const [category, setCategory] = useState(old?.categoryId ? s.resolve(old.categoryId) : '');
  const [note, setNote] = useState(old?.note ?? '');
  const [draft, setDraft] = useState('');
  const [date, setDate] = useState(
    old ? localDate(new Date(old.occurredAt)) : s.current ? localDate() : s.period + '-01',
  );
  const [all, setAll] = useState(false);
  const [keypad, setKeypad] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [landing, setLanding] = useState<boolean | null>(null);
  const busy = useRef(false);
  const choices = s.categories.filter((c) => c.data.kind === kind);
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
    const entry: Entry = {
      type: kind,
      amountPaise: value,
      accountId: source,
      toAccountId: kind === 'transfer' ? to : null,
      categoryId: kind === 'transfer' ? null : cat,
      note: [smart?.note, note].filter(Boolean).join(' '),
      occurredAt:
        old && date === localDate(new Date(old.occurredAt))
          ? old.occurredAt
          : date === localDate()
            ? new Date().toISOString()
            : when.toISOString(),
      monthKey: s.period,
      deletedAt: null,
      recurringId: old?.recurringId ?? null,
    };
    busy.current = true;
    try {
      ledger.save('transactions', entry, id);
      setLanding(crossesLimit(s, entry, old));
      AccessibilityInfo.announceForAccessibility(ledger.online ? 'Saved' : 'Saved offline');
    } catch {
      busy.current = false;
      fail('Could not save. Check the accounts and try again.');
    }
  }
  function change(fn: () => void) {
    setDirty(true);
    setError('');
    fn();
  }
  return (
    <BottomSheet
      title={old ? 'Edit entry' : 'Quick Entry'}
      dirty={dirty && landing === null}
      footer={
        landing !== null ? (
          <Landing double={landing} />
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
    </BottomSheet>
  );
}
