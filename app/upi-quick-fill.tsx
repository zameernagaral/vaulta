import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton, AppInput } from '../src/components/kit';
import { Amount, Choices, Label, Problem, Row } from '../src/components/ui';
import {
  UpiEmptyScanner3D,
  UpiPrism3D,
  UpiReceiptCard3D,
} from '../src/components/UpiQuickFill3D';
import { readClipboardText } from '../src/services/clipboard';
import { useLedger } from '../src/services/navigation';
import { formatUpiNote, parseUpiSnippet } from '../src/services/upi';

export default function UpiQuickFill() {
  const ledger = useLedger();
  const { text, snippet: snippetParam } = useLocalSearchParams<{ text?: string; snippet?: string }>();
  const initialParam = (text ?? snippetParam ?? '').trim();
  const [snippet, setSnippet] = useState(initialParam);
  const [customName, setCustomName] = useState('');
  const [typeOverride, setTypeOverride] = useState<'expense' | 'income' | null>(null);
  const [categoryOverride, setCategoryOverride] = useState<string | null>(null);
  const [accountOverride, setAccountOverride] = useState<string | null>(null);
  const [error, setError] = useState('');

  const activeAccounts = useMemo(
    () =>
      ledger.cache
        .list('accounts')
        .filter((a) => !a.data.isArchived)
        .sort((a, b) => a.data.sortOrder - b.data.sortOrder),
    [ledger.cache],
  );

  useEffect(() => {
    if (initialParam) return;
    let active = true;
    void readClipboardText().then((clip) => {
      if (!active || !clip) return;
      if (parseUpiSnippet(clip, ledger.cache)) {
        setSnippet(clip);
      }
    });
    return () => {
      active = false;
    };
  }, [initialParam, ledger.cache]);

  const parsed = useMemo(() => {
    if (!snippet.trim()) return null;
    return parseUpiSnippet(snippet, ledger.cache);
  }, [snippet, ledger.cache]);

  useEffect(() => {
    setCustomName(parsed?.merchant ?? '');
    setTypeOverride(null);
    setCategoryOverride(null);
    setAccountOverride(null);
  }, [parsed?.raw, parsed?.merchant]);

  const effectiveType = typeOverride ?? parsed?.type ?? 'expense';
  const effectiveCategoryId =
    categoryOverride ?? (effectiveType === parsed?.type ? (parsed?.categoryId ?? '') : '');
  const effectiveAccountId = accountOverride ?? parsed?.accountId ?? activeAccounts[0]?.id ?? '';

  const activeCategories = useMemo(
    () =>
      ledger.cache
        .list('categories')
        .filter((c) => !c.data.redirect && c.data.kind === effectiveType)
        .sort((a, b) => b.data.usageCount - a.data.usageCount),
    [ledger.cache, effectiveType],
  );

  const visibleCategories = useMemo(
    () => activeCategories.filter((c, i) => i < 6 || c.id === effectiveCategoryId),
    [activeCategories, effectiveCategoryId],
  );

  const finalNote = useMemo(() => {
    if (!parsed) return '';
    const trimmedName = customName.trim();
    if (!trimmedName) return parsed.note;
    if (trimmedName === parsed.merchant) return parsed.note;
    return formatUpiNote(trimmedName, parsed.upiId, parsed.provider);
  }, [parsed, customName]);

  async function pasteClipboard() {
    setError('');
    const clip = (await readClipboardText()).trim();
    if (!clip) {
      setError('Clipboard is empty. Copy a GPay, PhonePe, or Paytm snippet first.');
      return;
    }
    setSnippet(clip);
  }

  function fillQuickEntry() {
    if (!parsed) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.replace({
      pathname: '/quick-add',
      params: {
        upiType: effectiveType,
        upiAmount: String(parsed.amountPaise / 100),
        upiNote: finalNote,
        upiCategory: effectiveCategoryId,
        upiAccount: effectiveAccountId,
      },
    });
  }

  return (
    <BottomSheet
      title="UPI Quick-Fill"
      footer={
        parsed ? (
          <View style={{ paddingTop: 8 }}>
            <AppButton silent label="✓ Fill Quick Entry" onPress={fillQuickEntry} />
          </View>
        ) : undefined
      }
    >
      <Label small>On-device only · No SMS permissions</Label>
      <AppInput
        label="UPI payment snippet"
        placeholder="Paste GPay, PhonePe, or Paytm text"
        multiline
        numberOfLines={3}
        maxLength={1500}
        value={snippet}
        onChangeText={(v) => {
          setError('');
          setSnippet(v);
        }}
      />
      <Row>
        <AppButton label="Paste clipboard" onPress={() => void pasteClipboard()} />
        {!!snippet.trim() && (
          <AppButton
            label="Clear"
            onPress={() => {
              setError('');
              setSnippet('');
            }}
          />
        )}
      </Row>
      <Problem text={error} />
      {parsed ? (
        <UpiReceiptCard3D triggerKey={parsed.raw}>
          <Row>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <UpiPrism3D size={40} active animate />
              <View style={{ gap: 2, flexShrink: 1 }}>
                <Label tone="champagne">
                  {parsed.provider} · {effectiveType === 'income' ? 'Income' : 'Expense'}
                </Label>
                <Label small>{parsed.confidence === 'high' ? 'High match' : 'Partial match'}</Label>
              </View>
            </View>
            <Amount hero value={parsed.amountPaise} />
          </Row>

          <Choices
            items={[
              ['expense', 'Expense'],
              ['income', 'Income'],
            ]}
            value={effectiveType}
            onChange={(v) => {
              setTypeOverride(v as 'expense' | 'income');
              setCategoryOverride(null);
            }}
          />

          <AppInput
            label="Person / Merchant name"
            placeholder={parsed.needsName ? 'e.g. Rahul or Chai Wala' : 'Merchant or person name'}
            maxLength={60}
            value={customName}
            onChangeText={setCustomName}
          />
          {parsed.needsName && parsed.upiId && (
            <Label small tone="champagne">
              {`Only UPI ID found (${parsed.upiId}) — name it once to remember next time`}
            </Label>
          )}

          <View style={{ gap: 4 }}>
            <Label small>Merchant / Note</Label>
            <Label>{finalNote}</Label>
          </View>

          <View style={{ gap: 4 }}>
            <Label small>
              {!categoryOverride && effectiveType === parsed.type && parsed.matchedHistory
                ? 'Suggested category · From history'
                : effectiveCategoryId
                  ? 'Suggested category'
                  : 'Suggested category · Pick in Quick Entry'}
            </Label>
            <Choices
              items={visibleCategories.map((c) => [c.id, c.data.name])}
              value={effectiveCategoryId}
              onChange={setCategoryOverride}
            />
          </View>

          <View style={{ gap: 4 }}>
            <Label small>Account</Label>
            <Choices
              items={activeAccounts.map((a) => [a.id, a.data.name])}
              value={effectiveAccountId}
              onChange={setAccountOverride}
            />
          </View>
        </UpiReceiptCard3D>
      ) : snippet.trim() ? (
        <View style={{ gap: 8 }}>
          <Problem text="Couldn’t find a UPI amount. Copy a GPay, PhonePe, or Paytm payment snippet with ₹ or Rs." />
          <AppButton label="Open blank Quick Entry" onPress={() => router.replace('/quick-add')} />
        </View>
      ) : (
        <UpiEmptyScanner3D />
      )}
    </BottomSheet>
  );
}
