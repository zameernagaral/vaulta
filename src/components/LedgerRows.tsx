import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useLedger } from '../services/navigation';
import { shift, view, money, type Summary } from '../services/summary';
import { useColors } from '../theme/tokens';
import { AppCard, AppButton, EmptyState } from './kit';
import { Amount, Label, Choices, editor, Progress, Row, Problem } from './ui';
import { Analysis } from './Analysis';
import { PaceBar, PaceGaugeEmblem3D, PaceOrb3D, paceTone } from './BurnRatePace3D';
import { Wallet } from './Wallet';

function Budgets({ s }: { s: Summary }) {
  const ledger = useLedger();
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const paceByCategory = new Map(s.burnRate.categories.map((p) => [p.id, p]));
  async function copy() {
    setBusy(true);
    setError('');
    try {
      const budgets = await ledger.previousBudgets(shift(s.period, -1));
      if (s.period !== ledger.cache.period) return;
      const limits = new Map<string, number>();
      for (const b of budgets) {
        const id = s.resolve(b.categoryId);
        if (!s.limits.has(id)) limits.set(id, (limits.get(id) ?? 0) + b.limitPaise);
      }
      if (!limits.size) setError('No additional limits to copy.');
      for (const [categoryId, limitPaise] of limits)
        ledger.save(
          'budgets',
          { monthKey: s.period, categoryId, limitPaise },
          s.period + '_' + categoryId,
        );
    } catch {
      setError('Could not load previous limits. Reconnect and retry.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {s.limit ? (
        <AppCard>
          <Row>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                flexGrow: 1,
                flexBasis: 160,
                minWidth: 160,
              }}
            >
              {s.burnRate.overall && (
                <PaceGaugeEmblem3D
                  size={44}
                  status={s.burnRate.overall.status}
                  usedPct={s.burnRate.overall.usedPct}
                  elapsedPct={s.burnRate.clock.elapsedPct}
                  animate
                />
              )}
              <Label small>Month budget</Label>
            </View>
            <AppButton
              label="Pace details"
              hintLabel="Open burn-rate pace breakdown"
              onPress={() => router.push('/burn-rate')}
            />
          </Row>
          <Row>
            <Amount value={s.expense} />
            <Amount value={s.limit} />
          </Row>
          <Progress cap={s.limit} value={s.expense} />
          {s.burnRate.overall && (
            <>
              <Label small tone={paceTone(s.burnRate.overall.status)}>
                {s.burnRate.overall.headline}
              </Label>
              <PaceBar item={s.burnRate.overall} clock={s.burnRate.clock} showLegend />
            </>
          )}
        </AppCard>
      ) : (
        <EmptyState
          title="No budgets set"
          message="Copy last month’s limits or choose a category below."
        />
      )}
      <AppButton label="Copy previous budgets" disabled={busy} onPress={copy} />
      <Problem text={error} />
      {s.categories
        .filter((c) => c.data.kind === 'expense')
        .map(({ id, data }) => {
          const cap = s.limits.get(id),
            used = s.spent.get(id) ?? 0,
            saved = s.cashback.byCategory.get(id) ?? 0,
            pace = paceByCategory.get(id);
          return (
            <AppCard key={id}>
              <Row>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  {pace && (
                    <PaceOrb3D
                      size={40}
                      usedPct={pace.usedPct}
                      elapsedPct={s.burnRate.clock.elapsedPct}
                      status={pace.status}
                    />
                  )}
                  <Label>{data.name}</Label>
                </View>
                <AppButton
                  label={cap ? 'Edit' : 'Set budget'}
                  onPress={() => editor('budgets', '', id)}
                />
              </Row>
              <Row>
                <Amount value={used} />
                {!!cap && <Amount value={cap} />}
              </Row>
              {saved > 0 && <Label small>{`Net after ${money(saved)} cashback`}</Label>}
              {!!cap && <Progress value={used} cap={cap} />}
              {pace && (
                <Label small tone={paceTone(pace.status)}>
                  {`${pace.statusLabel} · ${pace.headline}`}
                </Label>
              )}
            </AppCard>
          );
        })}
    </>
  );
}

function Categories({ s }: { s: Summary }) {
  const [kind, setKind] = useState('expense'),
    c = useColors();
  return (
    <>
      <Choices
        items={[
          ['expense', 'Expense'],
          ['income', 'Income'],
        ]}
        value={kind}
        onChange={setKind}
      />
      <AppButton label="Add category" onPress={() => editor('categories', '', kind)} />
      {s.categories
        .filter((a) => a.data.kind === kind)
        .map(({ id, data }) => (
          <AppCard key={id}>
            <Row>
              <SymbolView
                name={{ android: data.kind === 'income' ? 'payments' : 'sell' }}
                tintColor={c.secondary}
              />
              <Label>{data.name}</Label>
              {!data.isSystem && (
                <AppButton label="Edit" onPress={() => editor('categories', id, kind)} />
              )}
            </Row>
          </AppCard>
        ))}
    </>
  );
}

export function LedgerRows({ name }: { name: string }) {
  const s = view(useLedger().cache);
  switch (name) {
    case 'Analysis':
      return <Analysis s={s} />;
    case 'Accounts':
      return <Wallet s={s} />;
    case 'Categories':
      return <Categories s={s} />;
    case 'Budgets':
      return <Budgets s={s} />;
    default:
      return null;
  }
}
