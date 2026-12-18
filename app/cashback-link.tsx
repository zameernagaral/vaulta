import { useEffect, useMemo, useState } from 'react';
import { Keyboard, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  CashbackCardTransition,
  CashbackEmptyOrbit3D,
  CashbackNetHero3D,
  CashbackSavingsMeter,
  CashbackSnapBanner,
} from '../src/components/CashbackVault3D';
import { AppButton, AppCard, AppInput, EmptyState } from '../src/components/kit';
import { Amount, Choices, Label, Problem, Row } from '../src/components/ui';
import {
  createLinkedCashback,
  isCashbackAccount,
  linkCashbackToExpense,
  suggestExpensesForCashback,
} from '../src/services/cashback';
import { localDate } from '../src/services/model';
import { useLedger, useSession } from '../src/services/navigation';
import { money, paise, view } from '../src/services/summary';

type HubFilter = 'all' | 'ready' | 'linked' | 'expenses';

export default function CashbackLinkScreen() {
  const ledger = useLedger();
  const session = useSession();
  const { expenseId: paramExpenseId, cashbackId: paramCashbackId } = useLocalSearchParams<{
    expenseId?: string;
    cashbackId?: string;
  }>();

  const [activeExpenseId, setActiveExpenseId] = useState(paramExpenseId ?? '');
  const [activeCashbackId, setActiveCashbackId] = useState(paramCashbackId ?? '');
  const [hubFilter, setHubFilter] = useState<HubFilter>('all');
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeTick, setNoticeTick] = useState(0);

  useEffect(() => {
    setActiveExpenseId(paramExpenseId ?? '');
  }, [paramExpenseId]);

  useEffect(() => {
    setActiveCashbackId(paramCashbackId ?? '');
  }, [paramCashbackId]);

  const s = useMemo(() => view(ledger.cache), [ledger, session]);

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

  const showNotice = (text: string) => {
    setNotice(text);
    setNoticeTick((t) => t + 1);
  };

  const handleLink = (cashbackId: string, expenseId: string | null) => {
    setError('');
    setNotice('');
    try {
      linkCashbackToExpense(ledger, cashbackId, expenseId);
      if (expenseId) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        showNotice('Cashback linked · net spend updated');
      } else {
        void Haptics.selectionAsync().catch(() => {});
        showNotice('Cashback unlinked');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update cashback link.');
    }
  };

  const handleCreateAndLink = (expenseId: string) => {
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
      showNotice('Cashback logged & linked');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not log cashback.');
    }
  };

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
    const netPaise = link?.netPaise ?? expenseRow.data.amountPaise;
    const appliedPaise = link?.appliedPaise ?? 0;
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
        <AppButton
          label="← All cashbacks"
          onPress={() => {
            setError('');
            setNotice('');
            setActiveExpenseId('');
          }}
        />
        <CashbackCardTransition index={0} triggerKey={`exp_${expenseId}`}>
          <AppCard>
            <Row>
              <Label heading>{s.category(expenseRow.data.categoryId)}</Label>
              <Label small>{localDate(new Date(expenseRow.data.occurredAt))}</Label>
            </Row>
            <Label small>
              {[s.account(expenseRow.data.accountId), expenseRow.data.note].filter(Boolean).join(' · ')}
            </Label>
            <CashbackSavingsMeter grossPaise={expenseRow.data.amountPaise} netPaise={netPaise} />
            <Row>
              <View style={{ gap: 2 }}>
                <Label small>Gross spend</Label>
                <Amount value={expenseRow.data.amountPaise} />
              </View>
              <View style={{ gap: 2 }}>
                <Label small>Cashback</Label>
                <Label tone={appliedPaise > 0 ? 'champagne' : undefined}>
                  {appliedPaise > 0 ? `−${money(appliedPaise)}` : money(0)}
                </Label>
              </View>
              <View style={{ gap: 2 }}>
                <Label small>Net spend</Label>
                <Label tone="champagne">{money(netPaise)}</Label>
              </View>
            </Row>
          </AppCard>
        </CashbackCardTransition>

        <CashbackCardTransition index={1} triggerKey={`exp_${expenseId}`}>
          <AppCard>
            <Label heading>Log & link cashback</Label>
            <Row>
              {(
                [
                  ['5%', fivePercentRupees],
                  ['₹25', '25'],
                  ['₹50', '50'],
                  ['₹100', '100'],
                ] as const
              ).map(([presetLabel, presetVal]) => (
                <AppButton
                  key={presetLabel}
                  label={presetLabel}
                  hintLabel={`Set cashback amount ${presetLabel}`}
                  onPress={() => {
                    setError('');
                    setAmountInput(presetVal);
                  }}
                />
              ))}
            </Row>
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
            <Label small>Credited to</Label>
            <Choices
              items={s.active.map((a) => [a.id, a.data.name])}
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
            <AppButton
              silent
              label="✓ Log & link cashback"
              disabled={!ledger.cache.ready}
              onPress={() => handleCreateAndLink(expenseId)}
            />
          </AppCard>
        </CashbackCardTransition>

        {linkedRows.length > 0 && (
          <View style={{ gap: 8 }}>
            <Label heading>Linked cashbacks</Label>
            {linkedRows.map((cb, idx) => {
              const info = s.cashback.byCashback.get(cb.id);
              return (
                <CashbackCardTransition key={cb.id} index={idx + 2} triggerKey={`linked_${cb.id}`}>
                  <AppCard>
                    <Row>
                      <View style={{ gap: 2, flex: 1 }}>
                        <Label>{s.account(cb.data.accountId)}</Label>
                        <Label small>
                          {[
                            cb.data.note || s.category(cb.data.categoryId),
                            info && info.excessPaise > 0
                              ? `${money(info.appliedPaise)} applied · ${money(info.excessPaise)} excess`
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Label>
                      </View>
                      <Amount value={cb.data.amountPaise} />
                    </Row>
                    <AppButton
                      silent
                      label="Unlink"
                      hintLabel={`Unlink ${money(cb.data.amountPaise)} cashback`}
                      onPress={() => handleLink(cb.id, null)}
                    />
                  </AppCard>
                </CashbackCardTransition>
              );
            })}
          </View>
        )}

        <View style={{ gap: 8 }}>
          <Label heading>Link existing cashback</Label>
          {linkableIncomes.length === 0 ? (
            <EmptyState
              title="No unlinked cashback entries"
              message="Use the quick presets above to log a new Amazon Pay or Payzapp cashback."
            />
          ) : (
            linkableIncomes.map((cb, idx) => (
              <CashbackCardTransition key={cb.id} index={idx + 2} triggerKey={`unlinked_${cb.id}`}>
                <AppCard>
                  <Row>
                    <View style={{ gap: 2, flex: 1 }}>
                      <Label>{s.account(cb.data.accountId)}</Label>
                      <Label small>
                        {[cb.data.note || s.category(cb.data.categoryId), localDate(new Date(cb.data.occurredAt))]
                          .filter(Boolean)
                          .join(' · ')}
                      </Label>
                    </View>
                    <Amount value={cb.data.amountPaise} />
                  </Row>
                  <AppButton
                    silent
                    label="Link"
                    hintLabel={`Link ${money(cb.data.amountPaise)} cashback to expense`}
                    onPress={() => handleLink(cb.id, expenseId)}
                  />
                </AppCard>
              </CashbackCardTransition>
            ))
          )}
        </View>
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
    const suggestions = suggestExpensesForCashback(
      cbRow.data.amountPaise,
      s.records,
      s.cashback.byExpense,
    );

    return (
      <>
        <AppButton
          label="← All cashbacks"
          onPress={() => {
            setError('');
            setNotice('');
            setActiveCashbackId('');
          }}
        />
        <CashbackCardTransition index={0} triggerKey={`cb_${cashbackId}`}>
          <AppCard>
            <Row>
              <View style={{ gap: 2, flex: 1 }}>
                <Label heading>{s.account(cbRow.data.accountId)}</Label>
                <Label small>
                  {[
                    cbRow.data.note || s.category(cbRow.data.categoryId),
                    localDate(new Date(cbRow.data.occurredAt)),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Label>
              </View>
              <Amount value={cbRow.data.amountPaise} />
            </Row>
            {linkedExpense ? (
              <Row>
                <Label tone="champagne">
                  Linked to {s.category(linkedExpense.data.categoryId)} ({money(linkedExpense.data.amountPaise)})
                </Label>
                <AppButton
                  silent
                  label="Unlink"
                  hintLabel="Remove cashback link"
                  onPress={() => handleLink(cashbackId, null)}
                />
              </Row>
            ) : (
              <Label small>Unlinked cashback · pick the expense that earned it</Label>
            )}
          </AppCard>
        </CashbackCardTransition>

        <Label heading>Choose expense</Label>
        {suggestions.length === 0 ? (
          <CashbackEmptyOrbit3D
            title="No expenses this month"
            message="Log an expense first, then tie this cashback to see net spend."
          />
        ) : (
          suggestions.map((exp, idx) => {
            const isCurrent = currentLink?.expenseId === exp.id;
            const projectedNet = isCurrent
              ? exp.netPaise
              : Math.max(0, exp.netPaise - cbRow.data.amountPaise);
            return (
              <CashbackCardTransition key={exp.id} index={idx + 1} triggerKey={`sug_${cashbackId}`}>
                <AppCard>
                  <Row>
                    <View style={{ gap: 2, flex: 1 }}>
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
                    <Amount value={exp.data.amountPaise} />
                  </Row>
                  <CashbackSavingsMeter grossPaise={exp.data.amountPaise} netPaise={projectedNet} />
                  <Row>
                    <Label tone="champagne">
                      {isCurrent
                        ? `Currently linked · Net ${money(exp.netPaise)}`
                        : `Net after link: ${money(projectedNet)}`}
                    </Label>
                    {!isCurrent && (
                      <AppButton
                        silent
                        label="Link"
                        hintLabel={`Link cashback to ${s.category(exp.data.categoryId)} ${money(exp.data.amountPaise)}`}
                        onPress={() => handleLink(cashbackId, exp.id)}
                      />
                    )}
                  </Row>
                </AppCard>
              </CashbackCardTransition>
            );
          })
        )}
      </>
    );
  };

  const renderHub = () => {
    const linkedExpenses = [...s.cashback.byExpense.values()]
      .map((link) => ({ link, row: recordMap.get(link.expenseId) }))
      .filter((item): item is { link: typeof item.link; row: NonNullable<typeof item.row> } =>
        Boolean(item.row),
      );
    const expenses = s.records.filter((r) => r.data.type === 'expense');

    const showReady =
      (hubFilter === 'all' || hubFilter === 'ready') &&
      s.cashback.unlinkedCandidates.length > 0;
    const showLinked =
      (hubFilter === 'all' || hubFilter === 'linked') && linkedExpenses.length > 0;
    const showExpenses =
      hubFilter === 'expenses' ||
      (hubFilter === 'all' &&
        s.cashback.unlinkedCandidates.length === 0 &&
        linkedExpenses.length === 0);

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
            <Choices
              value={hubFilter}
              onChange={(v) => setHubFilter(v as HubFilter)}
              items={[
                ['all', 'All'],
                ['ready', `Ready (${s.cashback.unlinkedCandidates.length})`],
                ['linked', `Linked (${linkedExpenses.length})`],
                ['expenses', `Log new (${expenses.length})`],
              ]}
            />

            {showReady && (
              <View style={{ gap: 8 }}>
                <Label heading>Ready to link</Label>
                {s.cashback.unlinkedCandidates.map((cb, idx) => (
                  <CashbackCardTransition key={cb.id} index={idx} triggerKey={`hub_${hubFilter}`}>
                    <AppCard>
                      <Row>
                        <View style={{ gap: 2, flex: 1 }}>
                          <Label>{s.account(cb.data.accountId)}</Label>
                          <Label small>
                            {[cb.data.note || s.category(cb.data.categoryId), localDate(new Date(cb.data.occurredAt))]
                              .filter(Boolean)
                              .join(' · ')}
                          </Label>
                        </View>
                        <Amount value={cb.data.amountPaise} />
                      </Row>
                      <AppButton
                        label="Choose expense"
                        onPress={() => {
                          setError('');
                          setNotice('');
                          setActiveCashbackId(cb.id);
                        }}
                      />
                    </AppCard>
                  </CashbackCardTransition>
                ))}
              </View>
            )}

            {hubFilter === 'ready' && s.cashback.unlinkedCandidates.length === 0 && (
              <EmptyState
                title="No unlinked cashbacks"
                message="All Amazon Pay and Payzapp cashbacks this month are already linked."
              />
            )}

            {showLinked && (
              <View style={{ gap: 8 }}>
                <Label heading>Linked cashbacks</Label>
                {linkedExpenses.map(({ link, row }, idx) => (
                  <CashbackCardTransition key={row.id} index={idx} triggerKey={`hub_${hubFilter}`}>
                    <AppCard>
                      <Row>
                        <View style={{ gap: 2, flex: 1 }}>
                          <Label>{s.category(row.data.categoryId)}</Label>
                          <Label small>
                            {[s.account(row.data.accountId), row.data.note].filter(Boolean).join(' · ')}
                          </Label>
                        </View>
                        <Label tone="champagne">{`Net ${money(link.netPaise)}`}</Label>
                      </Row>
                      <CashbackSavingsMeter grossPaise={row.data.amountPaise} netPaise={link.netPaise} />
                      <Row>
                        <Label small>
                          {`Gross ${money(row.data.amountPaise)} · −${money(link.appliedPaise)} cashback`}
                        </Label>
                        <Row>
                          <AppButton
                            label="Manage"
                            onPress={() => {
                              setError('');
                              setNotice('');
                              setActiveExpenseId(row.id);
                            }}
                          />
                          {link.cashbackIds.length === 1 && (
                            <AppButton
                              silent
                              label="Unlink"
                              onPress={() => handleLink(link.cashbackIds[0], null)}
                            />
                          )}
                        </Row>
                      </Row>
                    </AppCard>
                  </CashbackCardTransition>
                ))}
              </View>
            )}

            {hubFilter === 'linked' && linkedExpenses.length === 0 && (
              <CashbackEmptyOrbit3D
                title="No cashbacks linked yet"
                message="Choose a wallet cashback in Ready or tap Log new to tie one to an expense."
              />
            )}

            {showExpenses && (
              <View style={{ gap: 8 }}>
                {hubFilter === 'all' && (
                  <CashbackEmptyOrbit3D
                    title="No cashbacks linked yet"
                    message="Pick an expense below to log an Amazon Pay or Payzapp cashback against it."
                  />
                )}
                {expenses.length === 0 ? (
                  <EmptyState
                    title="No expenses this month"
                    message="Log an expense first to tie a cashback to it."
                  />
                ) : (
                  expenses.slice(0, 8).map((exp, idx) => {
                    const link = s.cashback.byExpense.get(exp.id);
                    const netPaise = link?.netPaise ?? exp.data.amountPaise;
                    return (
                      <CashbackCardTransition key={exp.id} index={idx} triggerKey={`hub_${hubFilter}`}>
                        <AppCard>
                          <Row>
                            <View style={{ gap: 2, flex: 1 }}>
                              <Label>{s.category(exp.data.categoryId)}</Label>
                              <Label small>
                                {[s.account(exp.data.accountId), exp.data.note].filter(Boolean).join(' · ')}
                              </Label>
                            </View>
                            <Amount value={netPaise} />
                          </Row>
                          <AppButton
                            label="Log cashback"
                            onPress={() => {
                              setError('');
                              setNotice('');
                              setActiveExpenseId(exp.id);
                            }}
                          />
                        </AppCard>
                      </CashbackCardTransition>
                    );
                  })
                )}
              </View>
            )}
          </>
        )}
      </>
    );
  };

  return (
    <BottomSheet title="Cashback Linking" expanded>
      <CashbackSnapBanner message={notice} triggerKey={noticeTick} />
      <Problem text={error} />
      {activeExpenseId
        ? renderExpenseMode(activeExpenseId)
        : activeCashbackId
          ? renderCashbackMode(activeCashbackId)
          : renderHub()}
    </BottomSheet>
  );
}
