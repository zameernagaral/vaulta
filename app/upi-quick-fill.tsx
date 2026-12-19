import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppInput } from '../src/components/kit';
import { Amount, Choices, Label, Problem, Row } from '../src/components/ui';
import {
  UpiEmptyScanner3D,
  UpiErrorOrb3D,
  UpiKeycapButton,
  UpiProviderBadge3D,
  UpiQuietLink,
  UpiReceiptCard3D,
  UpiSavedSeal3D,
  UpiSectionTransition,
} from '../src/components/UpiQuickFill3D';
import { readClipboardText } from '../src/services/clipboard';
import type { Entry } from '../src/services/model';
import { useLedger } from '../src/services/navigation';
import { money } from '../src/services/summary';
import { formatUpiNote, parseUpiSnippet } from '../src/services/upi';
import { radius, type as typeTokens, useColors } from '../src/theme/tokens';

type SavedSummary = {
  amountLabel: string;
  summary: string;
};

const DIRECTION_ITEMS = [
  ['expense', 'Expense'],
  ['income', 'Income'],
] as const;

export default function UpiQuickFill() {
  const c = useColors();
  const ledger = useLedger();
  const { text, snippet: snippetParam } = useLocalSearchParams<{ text?: string; snippet?: string }>();
  const initialParam = (text ?? snippetParam ?? '').trim();
  const [snippet, setSnippet] = useState(initialParam);
  const [customName, setCustomName] = useState('');
  const [typeOverride, setTypeOverride] = useState<'expense' | 'income' | null>(null);
  const [categoryOverride, setCategoryOverride] = useState<string | null>(null);
  const [accountOverride, setAccountOverride] = useState<string | null>(null);
  const [showAdjust, setShowAdjust] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [saved, setSaved] = useState<SavedSummary | null>(null);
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
    setShowAdjust(false);
    setShowAllCategories(false);
  }, [parsed?.raw, parsed?.merchant]);

  const effectiveType = typeOverride ?? parsed?.type ?? 'expense';
  const effectiveCategoryId =
    categoryOverride ?? (effectiveType === parsed?.type ? (parsed?.categoryId ?? '') : '');
  const effectiveAccountId = accountOverride ?? parsed?.accountId ?? activeAccounts[0]?.id ?? '';

  const activeCategories = useMemo(
    () =>
      ledger.cache
        .list('categories')
        .filter((cat) => !cat.data.redirect && cat.data.kind === effectiveType)
        .sort((a, b) => b.data.usageCount - a.data.usageCount),
    [ledger.cache, effectiveType],
  );

  const visibleCategories = useMemo(
    () =>
      showAllCategories
        ? activeCategories
        : activeCategories.filter((cat, i) => i < 6 || cat.id === effectiveCategoryId),
    [activeCategories, effectiveCategoryId, showAllCategories],
  );

  const categoryItems = useMemo(
    () => visibleCategories.map((cat) => [cat.id, cat.data.name] as const),
    [visibleCategories],
  );

  const accountItems = useMemo(
    () => activeAccounts.map((acc) => [acc.id, acc.data.name] as const),
    [activeAccounts],
  );

  const effectiveCategoryName = useMemo(
    () => activeCategories.find((cat) => cat.id === effectiveCategoryId)?.data.name ?? '',
    [activeCategories, effectiveCategoryId],
  );

  const effectiveAccountName = useMemo(
    () => activeAccounts.find((acc) => acc.id === effectiveAccountId)?.data.name ?? '',
    [activeAccounts, effectiveAccountId],
  );

  const finalNote = useMemo(() => {
    if (!parsed) return '';
    const trimmedName = customName.trim();
    if (!trimmedName) return parsed.note;
    if (trimmedName === parsed.merchant) return parsed.note;
    return formatUpiNote(trimmedName, parsed.upiId, parsed.provider);
  }, [parsed, customName]);

  const handleSnippetChange = useCallback((v: string) => {
    setError('');
    setSnippet(v);
  }, []);

  const pasteClipboard = useCallback(async () => {
    setError('');
    setSaved(null);
    const clip = (await readClipboardText()).trim();
    if (!clip) {
      setError('Clipboard is empty. Copy a GPay, PhonePe, or Paytm snippet first.');
      return;
    }
    setSnippet(clip);
  }, []);

  const handlePastePress = useCallback(() => {
    void pasteClipboard();
  }, [pasteClipboard]);

  const clearAll = useCallback(() => {
    setError('');
    setSaved(null);
    setSnippet('');
    setShowAdjust(false);
  }, []);

  const openBlankQuickEntry = useCallback(() => {
    Keyboard.dismiss();
    router.replace('/quick-add');
  }, []);

  const saveDirectly = useCallback(() => {
    if (!parsed) return;
    if (!effectiveCategoryId) {
      setShowAdjust(true);
      setError('Pick a category to save.');
      return;
    }
    if (!effectiveAccountId) {
      setShowAdjust(true);
      setError('Pick an account to save.');
      return;
    }
    Keyboard.dismiss();
    setError('');
    const entry: Entry = {
      type: effectiveType,
      amountPaise: parsed.amountPaise,
      accountId: effectiveAccountId,
      toAccountId: null,
      categoryId: effectiveCategoryId,
      note: finalNote,
      occurredAt: new Date().toISOString(),
      monthKey: ledger.cache.period,
      deletedAt: null,
      recurringId: null,
      linkedExpenseId: null,
    };
    try {
      ledger.save('transactions', entry);
    } catch {
      setError('Could not save right now. Try Fill Quick Entry instead.');
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const summary = [finalNote, effectiveCategoryName, effectiveAccountName]
      .filter(Boolean)
      .join(' · ');
    setSaved({ amountLabel: money(parsed.amountPaise), summary });
    AccessibilityInfo.announceForAccessibility(ledger.online ? 'Saved' : 'Saved offline');
  }, [
    effectiveAccountId,
    effectiveAccountName,
    effectiveCategoryId,
    effectiveCategoryName,
    effectiveType,
    finalNote,
    ledger,
    parsed,
  ]);

  const fillQuickEntry = useCallback(() => {
    if (!parsed) return;
    Keyboard.dismiss();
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
  }, [effectiveAccountId, effectiveCategoryId, effectiveType, finalNote, parsed]);

  const closeSheet = useCallback(() => {
    Keyboard.dismiss();
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/records');
  }, []);

  const toggleAdjust = useCallback(() => {
    void Haptics.selectionAsync().catch(() => {});
    setShowAdjust((v) => !v);
  }, []);

  const toggleAllCategories = useCallback(() => {
    void Haptics.selectionAsync().catch(() => {});
    setShowAllCategories((v) => !v);
  }, []);

  const handleDirectionChange = useCallback((v: string) => {
    void Haptics.selectionAsync().catch(() => {});
    setError('');
    setTypeOverride(v as 'expense' | 'income');
    setCategoryOverride(null);
  }, []);

  const handleCategoryChange = useCallback((id: string) => {
    void Haptics.selectionAsync().catch(() => {});
    setError('');
    setCategoryOverride(id);
  }, []);

  const handleAccountChange = useCallback((id: string) => {
    void Haptics.selectionAsync().catch(() => {});
    setError('');
    setAccountOverride(id);
  }, []);

  const hasHiddenCategories = activeCategories.length > visibleCategories.length;
  const metaWhisper = [effectiveCategoryName || 'Pick category', effectiveAccountName]
    .filter(Boolean)
    .join(' · ');
  const saveLabel = parsed
    ? ledger.online
      ? `✓ Save ${money(parsed.amountPaise)}`
      : '✓ Save offline'
    : '';

  const footer = saved ? undefined : parsed ? (
    <View style={styles.footerStack}>
      <UpiKeycapButton
        silent
        primary
        label={saveLabel}
        disabled={!ledger.cache.ready}
        onPress={saveDirectly}
      />
      <UpiQuietLink silent label="✓ Fill Quick Entry" onPress={fillQuickEntry} />
    </View>
  ) : snippet.trim() ? (
    <View style={styles.footerStack}>
      <UpiKeycapButton label="Paste clipboard" primary onPress={handlePastePress} />
      <UpiQuietLink label="Open blank Quick Entry" onPress={openBlankQuickEntry} />
    </View>
  ) : (
    <View style={styles.footerStack}>
      <UpiKeycapButton label="Paste clipboard" primary onPress={handlePastePress} />
      <Text style={[typeTokens.tab, { color: c.secondary, textAlign: 'center', opacity: 0.72 }]}>
        On-device only · No SMS permissions
      </Text>
    </View>
  );

  return (
    <BottomSheet title="UPI Quick-Fill" footer={footer}>
      <Problem text={error} />

      {saved ? (
        <UpiSectionTransition index={0}>
          <UpiSavedSeal3D
            amountLabel={saved.amountLabel}
            summary={saved.summary}
            onPasteAnother={clearAll}
            onDone={closeSheet}
          />
        </UpiSectionTransition>
      ) : parsed ? (
        <View style={styles.stageFlow}>
          <UpiReceiptCard3D triggerKey={parsed.raw} tone={effectiveType}>
            <UpiProviderBadge3D provider={parsed.provider} size={56} animate />
            <Text style={[typeTokens.tab, styles.eyebrow, { color: c.champagne }]}>
              {`${parsed.provider} · ${effectiveType === 'income' ? 'Income' : 'Expense'}`}
            </Text>
            <Amount hero align="center" value={parsed.amountPaise} />
            <Text style={[typeTokens.body, { color: c.ink, textAlign: 'center' }]}>
              {finalNote}
            </Text>
            <Text style={[typeTokens.hint, { color: c.secondary, textAlign: 'center' }]}>
              {metaWhisper}
            </Text>
          </UpiReceiptCard3D>

          {parsed.needsName && (
            <UpiSectionTransition index={1}>
              <View style={{ gap: 6 }}>
                <AppInput
                  label="Person / Merchant name"
                  placeholder="e.g. Rahul or Chai Wala"
                  maxLength={60}
                  value={customName}
                  onChangeText={setCustomName}
                />
                {parsed.upiId && (
                  <Label small tone="champagne">
                    {`Only UPI ID found (${parsed.upiId}) — name it once to remember next time`}
                  </Label>
                )}
              </View>
            </UpiSectionTransition>
          )}

          {!effectiveCategoryId && !showAdjust && (
            <UpiSectionTransition index={1}>
              <View style={{ gap: 8 }}>
                <Label small>Pick a category</Label>
                <Choices
                  items={categoryItems}
                  value={effectiveCategoryId}
                  onChange={handleCategoryChange}
                />
              </View>
            </UpiSectionTransition>
          )}

          <View style={styles.centerRow}>
            <Pressable
              accessibilityRole="button"
              onPress={toggleAdjust}
              style={[styles.adjustPill, { borderColor: c.edge, backgroundColor: c.metal }]}
            >
              <Text style={[typeTokens.hint, { color: c.champagne, fontWeight: '600' }]}>
                {showAdjust ? 'Hide details' : 'Adjust'}
              </Text>
            </Pressable>
          </View>

          {showAdjust && (
            <UpiSectionTransition index={0}>
              <View style={[styles.adjustDrawer, { backgroundColor: c.metal, borderColor: c.edge }]}>
                <Choices
                  items={DIRECTION_ITEMS}
                  value={effectiveType}
                  onChange={handleDirectionChange}
                />

                {!parsed.needsName && (
                  <AppInput
                    label="Person / Merchant name"
                    placeholder="Merchant or person name"
                    maxLength={60}
                    value={customName}
                    onChangeText={setCustomName}
                  />
                )}

                <View style={{ gap: 6 }}>
                  <Row>
                    <Label small>Category</Label>
                    {(hasHiddenCategories || showAllCategories) && (
                      <Pressable
                        accessibilityRole="button"
                        onPress={toggleAllCategories}
                        style={styles.inlineToggle}
                      >
                        <Text style={[typeTokens.tab, { color: c.champagne }]}>
                          {showAllCategories ? 'Less' : `All (${activeCategories.length})`}
                        </Text>
                      </Pressable>
                    )}
                  </Row>
                  <Choices
                    items={categoryItems}
                    value={effectiveCategoryId}
                    onChange={handleCategoryChange}
                  />
                </View>

                <View style={{ gap: 6 }}>
                  <Label small>Account</Label>
                  <Choices
                    items={accountItems}
                    value={effectiveAccountId}
                    onChange={handleAccountChange}
                  />
                </View>

                <AppInput
                  label="UPI payment snippet"
                  placeholder="Paste GPay, PhonePe, or Paytm text"
                  multiline
                  numberOfLines={2}
                  maxLength={1500}
                  value={snippet}
                  onChangeText={handleSnippetChange}
                />

                <Row>
                  <UpiQuietLink label="Paste clipboard" onPress={handlePastePress} />
                  <UpiQuietLink label="Clear" onPress={clearAll} />
                </Row>
              </View>
            </UpiSectionTransition>
          )}
        </View>
      ) : snippet.trim() ? (
        <UpiSectionTransition index={0}>
          <View style={styles.stageFlow}>
            <UpiErrorOrb3D message="Couldn’t find a UPI amount. Copy a GPay, PhonePe, or Paytm payment snippet with ₹ or Rs." />
            <TextInput
              accessibilityLabel="UPI payment snippet"
              placeholder="Paste GPay, PhonePe, or Paytm text"
              placeholderTextColor={c.secondary}
              maxLength={1500}
              value={snippet}
              onChangeText={handleSnippetChange}
              style={[
                typeTokens.body,
                styles.minimalInput,
                { color: c.ink, borderColor: c.edge, backgroundColor: c.metal },
              ]}
            />
            <View style={styles.centerRow}>
              <UpiQuietLink label="Clear" onPress={clearAll} />
            </View>
          </View>
        </UpiSectionTransition>
      ) : (
        <View style={styles.stageFlow}>
          <UpiEmptyScanner3D />
          <TextInput
            accessibilityLabel="UPI payment snippet"
            placeholder="Or paste a UPI message here..."
            placeholderTextColor={c.secondary}
            maxLength={1500}
            value={snippet}
            onChangeText={handleSnippetChange}
            style={[
              typeTokens.hint,
              styles.minimalInput,
              { color: c.ink, borderColor: c.edge, backgroundColor: c.metal },
            ]}
          />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  stageFlow: {
    gap: 16,
  },
  eyebrow: {
    letterSpacing: 0.9,
    textAlign: 'center',
  },
  centerRow: {
    alignItems: 'center',
  },
  adjustPill: {
    minHeight: 48,
    minWidth: 112,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adjustDrawer: {
    padding: 16,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: 14,
  },
  inlineToggle: {
    minHeight: 32,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  minimalInput: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    textAlign: 'center',
  },
  footerStack: {
    paddingTop: 10,
    gap: 2,
  },
});
