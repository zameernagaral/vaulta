import { useCallback, useEffect, useMemo, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  CashbackBevelKeycap,
  CashbackCardTransition,
  CashbackEmptyOrbit3D,
  CashbackMagneticBridge3D,
  CashbackModeTransition,
  CashbackNetHero3D,
  CashbackSavingsMeter,
  CashbackSegmentedTabs,
  CashbackSnapBanner,
} from '../src/components/CashbackVault3D';
import { AppInput, EmptyState } from '../src/components/kit';
import { Amount, Choices, Label, Problem, Row } from '../src/components/ui';
import {
  bestExpenseMatchForCashback,
  createLinkedCashback,
  isCashbackAccount,
  linkCashbackToExpense,
  suggestExpensesForCashback,
} from '../src/services/cashback';
import { localDate } from '../src/services/model';
import { useLedger, useSession } from '../src/services/navigation';
import { entryView, money, paise } from '../src/services/summary';
import { radius, type as typeTokens, useColors } from '../src/theme/tokens';

type HubTab = 'ready' | 'linked' | 'expenses';
type UndoAction = { cashbackId: string; previousExpenseId: string | null };

export default function CashbackLinkScreen() {
  const c = useColors();
  const ledger = useLedger();
  const session = useSession();
  const { expenseId: paramExpenseId, cashbackId: paramCashbackId } = useLocalSearchParams<{
    expenseId?: string;
    cashbackId?: string;
  }>();

  const s = useMemo(() => entryView(ledger.cache), [ledger, session]);

  const [activeExpenseId, setActiveExpenseId] = useState(paramExpenseId ?? '');
  const [activeCashbackId, setActiveCashbackId] = useState(paramCashbackId ?? '');
  const [selectedTab, setSelectedTab] = useState<HubTab | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllExpenses, setShowAllExpenses] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeTick, setNoticeTick] = useState(0);
  const [celebratedPaise, setCelebratedPaise] = useState(0);
  const [lastAction, setLastAction] = useState<UndoAction | null>(null);

  useEffect(() => {
    setActiveExpenseId(paramExpenseId ?? '');
    setSearchQuery('');
  }, [paramExpenseId]);

  useEffect(() => {
    setActiveCashbackId(paramCashbackId ?? '');
    setSearchQuery('');
  }, [paramCashbackId]);

  const preferredWalletId = useMemo(
    () =>
      s.active.find((a) => isCashbackAccount(a.data.name))?.id ?? s.active[0]?.id ?? '',
    [s.active],
  );
  const [walletId, setWalletId] = useState(preferredWalletId);

  useEffect(() => {
    if (!walletId || !s.active.some((a) => a.id === walletId)) {
      setWalletId(preferredWalletId);
    }
  }, [walletId, preferredWalletId, s.active]);

  const cashbackCategoryId = useMemo(() => {
    const incomeCats = s.categories.filter((cat) => cat.data.kind === 'income');
    return (
      incomeCats.find((cat) => /cashback|refund/i.test(cat.data.name))?.id ??
      incomeCats[0]?.id ??
      ''
    );
  }, [s.categories]);

  const recordMap = useMemo(() => new Map(s.records.map((r) => [r.id, r])), [s.records]);

  const linkedExpenses = useMemo(
    () =>
      [...s.cashback.byExpense.values()]
        .map((link) => ({ link, row: recordMap.get(link.expenseId) }))
        .filter((item): item is { link: typeof item.link; row: NonNullable<typeof item.row> } =>
          Boolean(item.row),
        ),
    [recordMap, s.cashback.byExpense],
  );

  const expenses = useMemo(
    () => s.records.filter((r) => r.data.type === 'expense'),
    [s.records],
  );

  const bestMatchByCashback = useMemo(() => {
    const map = new Map<string, ReturnType<typeof bestExpenseMatchForCashback>>();
    for (const cb of s.cashback.unlinkedCandidates) {
      map.set(cb.id, bestExpenseMatchForCashback(cb.data, s.records, s.cashback.byExpense));
    }
    return map;
  }, [s.cashback.byExpense, s.cashback.unlinkedCandidates, s.records]);

  const activeCashbackRow = activeCashbackId ? recordMap.get(activeCashbackId) : undefined;
  const activeSuggestions = useMemo(() => {
    if (!activeCashbackRow || activeCashbackRow.data.type !== 'income') return [];
    return suggestExpensesForCashback(
      activeCashbackRow.data.amountPaise,
      s.records,
      s.cashback.byExpense,
      activeCashbackRow.data,
    );
  }, [activeCashbackRow, s.cashback.byExpense, s.records]);

  const walletChoices = useMemo(
    () => s.active.map((a) => [a.id, a.data.name] as [string, string]),
    [s.active],
  );

  // Hick's Law smart default tab: focus on the most relevant queue first.
  const defaultTab: HubTab =
    s.cashback.unlinkedCandidates.length > 0
      ? 'ready'
      : s.cashback.byExpense.size > 0
        ? 'linked'
        : 'expenses';
  const hubTab = selectedTab ?? defaultTab;

  const showNotice = useCallback((text: string, celebrate = 0, undo: UndoAction | null = null) => {
    setNotice(text);
    setCelebratedPaise(celebrate);
    setLastAction(undo);
    setNoticeTick((t) => t + 1);
  }, []);

  const handleLink = useCallback(
    (cashbackId: string, expenseId: string | null, isUndo = false) => {
      setError('');
      setNotice('');
      const previousExpenseId = s.cashback.byCashback.get(cashbackId)?.expenseId ?? null;
      const cbAmount = recordMap.get(cashbackId)?.data.amountPaise ?? 0;
      try {
        linkCashbackToExpense(ledger, cashbackId, expenseId);
        const undoPayload = isUndo ? null : { cashbackId, previousExpenseId };
        if (expenseId) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          showNotice(
            isUndo ? 'Cashback link restored' : 'Cashback linked · net spend updated',
            cbAmount,
            undoPayload,
          );
        } else {
          void Haptics.selectionAsync().catch(() => {});
          showNotice(isUndo ? 'Link undone' : 'Cashback unlinked', 0, undoPayload);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not update cashback link.');
      }
    },
    [ledger, recordMap, s.cashback.byCashback, showNotice],
  );

  const handleUndo = useCallback(() => {
    if (!lastAction) return;
    const { cashbackId, previousExpenseId } = lastAction;
    setLastAction(null);
    handleLink(cashbackId, previousExpenseId, true);
  }, [handleLink, lastAction]);

  const handleCreateAndLink = useCallback(
    (expenseId: string) => {
      Keyboard.dismiss();
      setError('');
      setNotice('');
      const amountPaise = paise(amountInput);
      if (!(amountPaise > 0)) {
        setError('Enter a positive cashback amount.');
        return;
      }
      if (!walletId || !s.active.some((a) => a.id === walletId)) {
        setError('Select an active cashback wallet.');
        return;
      }
      if (!cashbackCategoryId) {
        setError('Add an income category first.');
        return;
      }
      try {
        createLinkedCashback(ledger, {
          amountPaise,
          accountId: walletId,
          categoryId: cashbackCategoryId,
          expenseId,
          note: noteInput.trim() || `${s.account(walletId)} cashback`,
          monthKey: s.period,
        });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setAmountInput('');
        setNoteInput('');
        showNotice('Cashback logged & linked', amountPaise, null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not log cashback.');
      }
    },
    [amountInput, cashbackCategoryId, ledger, noteInput, s, showNotice, walletId],
  );

  const matchesSearch = useCallback(
    (exp: {
      data: { categoryId: string | null; accountId: string | null; note: string; amountPaise: number };
    }) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return [
        s.category(exp.data.categoryId),
        s.account(exp.data.accountId),
        exp.data.note,
        money(exp.data.amountPaise),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    },
    [s, searchQuery],
  );

  const activeExpenseRow = activeExpenseId ? recordMap.get(activeExpenseId) : undefined;
  const isExpenseModeValid = Boolean(activeExpenseRow && activeExpenseRow.data.type === 'expense');

  const renderBackLink = (onBack: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back to all cashbacks"
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        setError('');
        setNotice('');
        setSearchQuery('');
        onBack();
      }}
      style={styles.backLink}
    >
      <Text style={[typeTokens.hint, { color: c.secondary, fontWeight: '600' }]}>
        ← All cashbacks
      </Text>
    </Pressable>
  );

  const renderExpenseMode = (expenseId: string) => {
    const expenseRow = recordMap.get(expenseId);
    if (!expenseRow || expenseRow.data.type !== 'expense') {
      return (
        <EmptyState
          title="Expense not found"
          message="This expense may have been deleted or belongs to another month."
          action={{ label: 'Back to overview', onPress: () => setActiveExpenseId('') }}
        />
      );
    }

    const link = s.cashback.byExpense.get(expenseId);
    const appliedPaise = link?.appliedPaise ?? 0;
    const typedPaise = paise(amountInput);
    const previewAdded = Number.isSafeInteger(typedPaise) && typedPaise > 0 ? typedPaise : 0;
    const bridgeCashbackPaise = appliedPaise + previewAdded;
    const bridgeNetPaise = Math.max(0, expenseRow.data.amountPaise - bridgeCashbackPaise);

    const fivePercentRupees = String(
      Math.max(100, Math.round(expenseRow.data.amountPaise * 0.05)) / 100,
    );
    const linkedRows = (link?.cashbackIds ?? [])
      .map((cbId) => recordMap.get(cbId))
      .filter((r): r is NonNullable<typeof r> => Boolean(r));
    const otherUnlinkedIncomes = s.records.filter(
      (r) =>
        r.data.type === 'income' &&
        !s.cashback.byCashback.has(r.id) &&
        !s.cashback.unlinkedCandidates.some((u) => u.id === r.id),
    );
    const linkableIncomes = [...s.cashback.unlinkedCandidates, ...otherUnlinkedIncomes];

    return (
      <>
        {renderBackLink(() => setActiveExpenseId(''))}

        {/* Single 3D visual stage replacing redundant summary cards */}
        <CashbackCardTransition index={0} triggerKey={`exp_${expenseId}`}>
          <CashbackMagneticBridge3D
            expenseLabel={s.category(expenseRow.data.categoryId)}
            expensePaise={expenseRow.data.amountPaise}
            cashbackLabel={walletId ? s.account(walletId) : 'Cashback'}
            cashbackPaise={bridgeCashbackPaise}
            netPaise={bridgeNetPaise}
            isPreview={previewAdded > 0}
          />
        </CashbackCardTransition>

        {/* Minimalist log & link form */}
        <CashbackCardTransition index={1} triggerKey={`exp_${expenseId}`}>
          <View style={styles.sectionBlock}>
            <Label heading>Log & link cashback</Label>
            <View style={styles.presetGrid}>
              {(
                [
                  ['5%', fivePercentRupees],
                  ['₹25', '25'],
                  ['₹50', '50'],
                  ['₹100', '100'],
                ] as const
              ).map(([presetLabel, presetVal]) => (
                <CashbackBevelKeycap
                  key={presetLabel}
                  label={presetLabel}
                  hintLabel={`Set cashback amount ${presetLabel}`}
                  active={amountInput === presetVal}
                  style={{ flex: 1 }}
                  onPress={() => {
                    setError('');
                    setAmountInput(presetVal);
                  }}
                />
              ))}
            </View>
            <AppInput
              label="Cashback amount (₹)"
              value={amountInput}
              onChangeText={(v) => {
                setError('');
                setAmountInput(v);
              }}
              keyboardType="decimal-pad"
              placeholder="e.g. 50"
            />
            <Choices
              items={walletChoices}
              value={walletId}
              onChange={(v) => {
                setError('');
                setWalletId(v);
              }}
            />
            <AppInput
              label="Note (optional)"
              value={noteInput}
              onChangeText={setNoteInput}
              placeholder="e.g. Amazon Pay 5% reward"
              maxLength={500}
            />
          </View>
        </CashbackCardTransition>

        {linkedRows.length > 0 && (
          <View style={styles.sectionBlock}>
            <Text style={[typeTokens.tab, styles.sectionEyebrow, { color: c.secondary }]}>
              Linked cashbacks
            </Text>
            {linkedRows.map((cb) => {
              const info = s.cashback.byCashback.get(cb.id);
              return (
                <View key={cb.id} style={[styles.cleanRow, { borderBottomColor: c.raised }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Label>{s.account(cb.data.accountId)}</Label>
                    <Label small>
                      {[
                        cb.data.note || s.category(cb.data.categoryId),
                        info && info.excessPaise > 0
                          ? `${money(info.appliedPaise)} applied`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Label>
                  </View>
                  <Amount value={cb.data.amountPaise} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Unlink ${money(cb.data.amountPaise)} cashback`}
                    onPress={() => handleLink(cb.id, null)}
                    style={styles.quietAction}
                  >
                    <Text style={[typeTokens.hint, { color: c.coral, fontWeight: '600' }]}>
                      Unlink
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        {linkableIncomes.length > 0 && (
          <View style={styles.sectionBlock}>
            <Text style={[typeTokens.tab, styles.sectionEyebrow, { color: c.secondary }]}>
              Link existing cashback
            </Text>
            {linkableIncomes.map((cb) => (
              <View key={cb.id} style={[styles.cleanRow, { borderBottomColor: c.raised }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Label>{s.account(cb.data.accountId)}</Label>
                  <Label small>
                    {[
                      cb.data.note || s.category(cb.data.categoryId),
                      localDate(new Date(cb.data.occurredAt)),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Label>
                </View>
                <Amount value={cb.data.amountPaise} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Link ${money(cb.data.amountPaise)} cashback to expense`}
                  onPress={() => handleLink(cb.id, expenseId)}
                  style={styles.quietAction}
                >
                  <Text style={[typeTokens.hint, { color: c.champagne, fontWeight: '700' }]}>
                    Link
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </>
    );
  };

  const renderCashbackMode = (cashbackId: string) => {
    const cbRow = recordMap.get(cashbackId);
    if (!cbRow || cbRow.data.type !== 'income') {
      return (
        <EmptyState
          title="Cashback not found"
          message="This entry may have been deleted or belongs to another month."
          action={{ label: 'Back to overview', onPress: () => setActiveCashbackId('') }}
        />
      );
    }

    const currentLink = s.cashback.byCashback.get(cashbackId);
    const linkedExpense = currentLink ? recordMap.get(currentLink.expenseId) : undefined;
    const suggestions = activeSuggestions;
    const filteredSuggestions = suggestions.filter(matchesSearch);
    const previewTargetExpense = linkedExpense
      ? {
          label: s.category(linkedExpense.data.categoryId),
          amountPaise: linkedExpense.data.amountPaise,
          netPaise:
            s.cashback.byExpense.get(linkedExpense.id)?.netPaise ?? linkedExpense.data.amountPaise,
        }
      : suggestions[0]
        ? {
            label: s.category(suggestions[0].data.categoryId),
            amountPaise: suggestions[0].data.amountPaise,
            netPaise: Math.max(0, suggestions[0].netPaise - cbRow.data.amountPaise),
          }
        : null;

    return (
      <>
        {renderBackLink(() => setActiveCashbackId(''))}

        {previewTargetExpense && (
          <CashbackCardTransition index={0} triggerKey={`cb_bridge_${cashbackId}`}>
            <CashbackMagneticBridge3D
              expenseLabel={previewTargetExpense.label}
              expensePaise={previewTargetExpense.amountPaise}
              cashbackLabel={s.account(cbRow.data.accountId)}
              cashbackPaise={cbRow.data.amountPaise}
              netPaise={previewTargetExpense.netPaise}
              isPreview={!linkedExpense}
            />
          </CashbackCardTransition>
        )}

        {linkedExpense && (
          <View style={[styles.cleanRow, { borderBottomColor: c.raised }]}>
            <Label tone="champagne">
              {`Linked · ${s.category(linkedExpense.data.categoryId)}`}
            </Label>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove cashback link"
              onPress={() => handleLink(cashbackId, null)}
              style={styles.quietAction}
            >
              <Text style={[typeTokens.hint, { color: c.coral, fontWeight: '600' }]}>Unlink</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.sectionBlock}>
          <Label heading>Choose expense</Label>
          {suggestions.length > 3 && (
            <AppInput
              label="Search expenses"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Category, note, or wallet"
            />
          )}

          {suggestions.length === 0 ? (
            <CashbackEmptyOrbit3D
              title="No expenses this month"
              message="Log an expense first to link this cashback."
            />
          ) : filteredSuggestions.length === 0 ? (
            <EmptyState
              title="No matching expenses"
              message="Try a different search."
              action={{ label: 'Clear search', onPress: () => setSearchQuery('') }}
            />
          ) : (
            filteredSuggestions.map((exp, idx) => {
              const isCurrent = currentLink?.expenseId === exp.id;
              const projectedNet = isCurrent
                ? exp.netPaise
                : Math.max(0, exp.netPaise - cbRow.data.amountPaise);
              return (
                <CashbackCardTransition
                  key={exp.id}
                  index={idx + 1}
                  triggerKey={`sug_${cashbackId}_${searchQuery}`}
                >
                  <View style={[styles.minimalItem, { borderBottomColor: c.raised }]}>
                    <Row>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={styles.titleRow}>
                          <Label>{s.category(exp.data.categoryId)}</Label>
                          {idx === 0 && !isCurrent && exp.matchReason && (
                            <Text style={[typeTokens.tab, { color: c.champagne }]}>
                              {`· ${exp.matchReason}`}
                            </Text>
                          )}
                        </View>
                        <Label small>
                          {[
                            s.account(exp.data.accountId),
                            exp.data.note,
                            localDate(new Date(exp.data.occurredAt)),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Label>
                      </View>
                      <Amount value={exp.data.amountPaise} />
                    </Row>
                    <CashbackSavingsMeter grossPaise={exp.data.amountPaise} netPaise={projectedNet} />
                    <Row>
                      <Label small tone="champagne">
                        {isCurrent
                          ? `Linked · Net ${money(exp.netPaise)}`
                          : `Net after link: ${money(projectedNet)}`}
                      </Label>
                      {!isCurrent && (
                        <CashbackBevelKeycap
                          tone={idx === 0 ? 'primary' : 'neutral'}
                          silent
                          label="Link"
                          hintLabel={`Link cashback to ${s.category(exp.data.categoryId)} ${money(exp.data.amountPaise)}`}
                          onPress={() => handleLink(cashbackId, exp.id)}
                        />
                      )}
                    </Row>
                  </View>
                </CashbackCardTransition>
              );
            })
          )}
        </View>
      </>
    );
  };

  const renderHub = () => {
    const filteredExpenses = expenses.filter(matchesSearch);
    const visibleExpenses =
      searchQuery.trim() || showAllExpenses ? filteredExpenses : filteredExpenses.slice(0, 8);

    return (
      <>
        <CashbackNetHero3D
          netExpensePaise={s.cashback.netExpensePaise}
          grossExpensePaise={s.cashback.grossExpensePaise}
          totalLinkedPaise={s.cashback.totalLinkedPaise}
          linkedCount={s.cashback.linkedCount}
          unlinkedCount={s.cashback.unlinkedCandidates.length}
        />

        {s.records.length === 0 ? (
          <CashbackEmptyOrbit3D
            title="No entries for this month"
            message="Log an expense or wallet cashback in Records to track true net spend."
          />
        ) : (
          <>
            {/* Strict Hick's Law: 3 clean choices */}
            <CashbackSegmentedTabs
              value={hubTab}
              onChange={(next) => {
                setSearchQuery('');
                setSelectedTab(next);
              }}
              items={[
                ['ready', `Ready (${s.cashback.unlinkedCandidates.length})`],
                ['linked', `Linked (${linkedExpenses.length})`],
                ['expenses', 'Log new'],
              ]}
            />

            {hubTab === 'ready' && (
              <View style={styles.sectionBlock}>
                {s.cashback.unlinkedCandidates.length === 0 ? (
                  <EmptyState
                    title="No unlinked cashbacks"
                    message="All wallet cashbacks this month are linked."
                  />
                ) : (
                  <>
                    <Text style={[typeTokens.tab, styles.sectionEyebrow, { color: c.secondary }]}>
                      Ready to link
                    </Text>
                    {s.cashback.unlinkedCandidates.map((cb, idx) => {
                      const best = bestMatchByCashback.get(cb.id) ?? null;
                      const bestCat = best ? s.category(best.data.categoryId) : '';
                      return (
                        <CashbackCardTransition key={cb.id} index={idx} triggerKey={`hub_ready`}>
                          <View style={[styles.minimalItem, { borderBottomColor: c.raised }]}>
                            <Row>
                              <View style={{ flex: 1, gap: 2 }}>
                                <Label>{s.account(cb.data.accountId)}</Label>
                                <Label small>
                                  {[
                                    cb.data.note || s.category(cb.data.categoryId),
                                    localDate(new Date(cb.data.occurredAt)),
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </Label>
                              </View>
                              <Amount value={cb.data.amountPaise} />
                            </Row>

                            {best && (
                              <Text style={[typeTokens.hint, { color: c.champagne }]}>
                                {`Best match: ${bestCat}${best.matchReason ? ` (${best.matchReason})` : ''}`}
                              </Text>
                            )}

                            <View style={styles.readyActions}>
                              {best && (
                                <CashbackBevelKeycap
                                  tone="primary"
                                  silent
                                  style={{ flex: 1 }}
                                  label={`Quick link · ${bestCat}`}
                                  hintLabel={`Quick link ${money(cb.data.amountPaise)} cashback to ${bestCat}`}
                                  onPress={() => handleLink(cb.id, best.id)}
                                />
                              )}
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Choose expense"
                                onPress={() => {
                                  void Haptics.selectionAsync().catch(() => {});
                                  setError('');
                                  setNotice('');
                                  setActiveCashbackId(cb.id);
                                }}
                                style={[
                                  styles.quietPickBtn,
                                  !best && {
                                    flex: 1,
                                    borderWidth: 1,
                                    borderColor: c.edge,
                                    borderRadius: radius.control,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    typeTokens.hint,
                                    { color: c.secondary, fontWeight: '600' },
                                  ]}
                                >
                                  Choose expense
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        </CashbackCardTransition>
                      );
                    })}
                  </>
                )}
              </View>
            )}

            {hubTab === 'linked' && (
              <View style={styles.sectionBlock}>
                {linkedExpenses.length === 0 ? (
                  <CashbackEmptyOrbit3D
                    title="No cashbacks linked yet"
                    message="Switch to Ready or Log new to tie a cashback to an expense."
                  />
                ) : (
                  <>
                    <Text style={[typeTokens.tab, styles.sectionEyebrow, { color: c.secondary }]}>
                      Linked cashbacks
                    </Text>
                    {linkedExpenses.map(({ link, row }, idx) => (
                      <CashbackCardTransition key={row.id} index={idx} triggerKey="hub_linked">
                        <View style={[styles.minimalItem, { borderBottomColor: c.raised }]}>
                          <Row>
                            <View style={{ flex: 1, gap: 2 }}>
                              <Label>{s.category(row.data.categoryId)}</Label>
                              <Label small>
                                {[s.account(row.data.accountId), row.data.note]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </Label>
                            </View>
                            <Label tone="champagne">{`Net ${money(link.netPaise)}`}</Label>
                          </Row>
                          <CashbackSavingsMeter
                            grossPaise={row.data.amountPaise}
                            netPaise={link.netPaise}
                          />
                          <Row>
                            <Label small>
                              {`Gross ${money(row.data.amountPaise)} · −${money(link.appliedPaise)}`}
                            </Label>
                            <View style={styles.quietRow}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Manage"
                                onPress={() => {
                                  void Haptics.selectionAsync().catch(() => {});
                                  setError('');
                                  setNotice('');
                                  setActiveExpenseId(row.id);
                                }}
                                style={styles.quietAction}
                              >
                                <Text
                                  style={[
                                    typeTokens.hint,
                                    { color: c.champagne, fontWeight: '600' },
                                  ]}
                                >
                                  Manage
                                </Text>
                              </Pressable>
                              {link.cashbackIds.length === 1 && (
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel="Unlink"
                                  onPress={() => handleLink(link.cashbackIds[0], null)}
                                  style={styles.quietAction}
                                >
                                  <Text
                                    style={[
                                      typeTokens.hint,
                                      { color: c.secondary, fontWeight: '600' },
                                    ]}
                                  >
                                    Unlink
                                  </Text>
                                </Pressable>
                              )}
                            </View>
                          </Row>
                        </View>
                      </CashbackCardTransition>
                    ))}
                  </>
                )}
              </View>
            )}

            {hubTab === 'expenses' && (
              <View style={styles.sectionBlock}>
                {expenses.length > 4 && (
                  <AppInput
                    label="Search expenses"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Category, note, or wallet"
                  />
                )}
                {expenses.length === 0 ? (
                  <EmptyState
                    title="No expenses this month"
                    message="Log an expense first to tie a cashback to it."
                  />
                ) : visibleExpenses.length === 0 ? (
                  <EmptyState
                    title="No matching expenses"
                    message="Try a different search."
                    action={{ label: 'Clear search', onPress: () => setSearchQuery('') }}
                  />
                ) : (
                  <>
                    {visibleExpenses.map((exp, idx) => {
                      const link = s.cashback.byExpense.get(exp.id);
                      const netPaise = link?.netPaise ?? exp.data.amountPaise;
                      return (
                        <CashbackCardTransition
                          key={exp.id}
                          index={idx}
                          triggerKey={`hub_exp_${searchQuery}`}
                        >
                          <View style={[styles.cleanRow, { borderBottomColor: c.raised }]}>
                            <View style={{ flex: 1, gap: 2 }}>
                              <Label>{s.category(exp.data.categoryId)}</Label>
                              <Label small>
                                {[
                                  s.account(exp.data.accountId),
                                  exp.data.note,
                                  localDate(new Date(exp.data.occurredAt)),
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </Label>
                            </View>
                            <Amount value={netPaise} />
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Log cashback for ${s.category(exp.data.categoryId)}`}
                              onPress={() => {
                                void Haptics.selectionAsync().catch(() => {});
                                setError('');
                                setNotice('');
                                setActiveExpenseId(exp.id);
                              }}
                              style={styles.quietAction}
                            >
                              <Text
                                style={[
                                  typeTokens.hint,
                                  { color: c.champagne, fontWeight: '700' },
                                ]}
                              >
                                Log →
                              </Text>
                            </Pressable>
                          </View>
                        </CashbackCardTransition>
                      );
                    })}
                    {!searchQuery.trim() && filteredExpenses.length > 8 && (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setShowAllExpenses(!showAllExpenses)}
                        style={styles.showMoreBtn}
                      >
                        <Text style={[typeTokens.hint, { color: c.champagne, fontWeight: '600' }]}>
                          {showAllExpenses
                            ? 'Show fewer'
                            : `Show all ${filteredExpenses.length} expenses`}
                        </Text>
                      </Pressable>
                    )}
                  </>
                )}
              </View>
            )}
          </>
        )}
      </>
    );
  };

  const modeKey = activeExpenseId
    ? `exp_${activeExpenseId}`
    : activeCashbackId
      ? `cb_${activeCashbackId}`
      : 'hub';

  return (
    <BottomSheet
      title="Cashback Linking"
      expanded
      footer={
        isExpenseModeValid ? (
          <View style={{ gap: 6, paddingTop: 8 }}>
            <Problem text={error} />
            <CashbackBevelKeycap
              tone="primary"
              silent
              label="✓ Log & link cashback"
              hintLabel="✓ Log & link cashback"
              disabled={!ledger.cache.ready}
              onPress={() => handleCreateAndLink(activeExpenseId)}
            />
          </View>
        ) : undefined
      }
    >
      <CashbackSnapBanner
        message={notice}
        triggerKey={noticeTick}
        celebratedPaise={celebratedPaise}
        onUndo={lastAction ? handleUndo : undefined}
      />
      {!isExpenseModeValid && <Problem text={error} />}
      <CashbackModeTransition modeKey={modeKey}>
        {activeExpenseId
          ? renderExpenseMode(activeExpenseId)
          : activeCashbackId
            ? renderCashbackMode(activeCashbackId)
            : renderHub()}
      </CashbackModeTransition>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  backLink: {
    minHeight: 48,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  sectionBlock: {
    gap: 10,
  },
  sectionEyebrow: {
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  presetGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  minimalItem: {
    paddingVertical: 14,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cleanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  readyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  quietPickBtn: {
    minHeight: 48,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  quietAction: {
    minHeight: 48,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  showMoreBtn: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
