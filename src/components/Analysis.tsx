import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import { useColors } from '../theme/tokens';
import { localDate } from '../services/model';
import { money, type Summary } from '../services/summary';
import { AppButton, AppCard, EmptyState } from './kit';
import { HeatmapCubeEmblem3D, HeatmapMiniGrid } from './NoSpendHeatmap';
import { WrappedDeckEmblem3D } from './MoneyWrapped3D';
import { Choices, Amount, Label, Row } from './ui';

const modes = [
  'Expense Overview',
  'Income Overview',
  'Expense Flow',
  'Income Flow',
  'Account Analysis',
];
export function Analysis({ s }: { s: Summary }) {
  const [mode, setMode] = useState(modes[0]);
  const c = useColors(),
    isFlow = mode.endsWith('Flow'),
    isAccount = mode === 'Account Analysis',
    isExpenseMode = mode.startsWith('Expense');
  const values = new Map<string, number>();
  if (!isFlow && !isAccount && isExpenseMode) {
    for (const [id, n] of s.spent) {
      if (n > 0) values.set(id, n);
    }
  } else {
    for (const { id: txId, data: t } of s.records) {
      if (isAccount) {
        values.set(
          t.accountId,
          (values.get(t.accountId) ?? 0) + (t.type === 'income' ? 1 : -1) * t.amountPaise,
        );
        if (t.toAccountId)
          values.set(t.toAccountId, (values.get(t.toAccountId) ?? 0) + t.amountPaise);
      } else if (t.type === (mode.startsWith('Income') ? 'income' : 'expense')) {
        const netAmount =
          t.type === 'expense'
            ? (s.cashback.byExpense.get(txId)?.netPaise ?? t.amountPaise)
            : s.cashback.byCashback.has(txId)
              ? s.cashback.byCashback.get(txId)!.excessPaise
              : t.amountPaise;
        if (netAmount <= 0) continue;
        const key = isFlow ? localDate(new Date(t.occurredAt)) : s.resolve(t.categoryId!);
        values.set(key, (values.get(key) ?? 0) + netAmount);
      }
    }
  }
  const rows = [...values].sort(([a, x], [b, y]) => (isFlow ? a.localeCompare(b) : y - x));
  const total = rows.reduce((sum, [, v]) => sum + Math.abs(v), 0);
  const max = Math.max(1, ...rows.map(([, n]) => Math.abs(n)));
  const leaks = [...s.spent]
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const shades = [c.secondary, c.edge, c.ink];
  let offset = 0;
  return (
    <>
      <Choices wrap items={modes.map((m) => [m, m])} value={mode} onChange={setMode} />
      {isExpenseMode && s.cashback.totalLinkedPaise > 0 && (
        <AppCard>
          <Row>
            <Label tone="champagne">
              {`Net spend after ${money(s.cashback.totalLinkedPaise)} cashback`}
            </Label>
            <AppButton label="Manage" onPress={() => router.push('/cashback-link')} />
          </Row>
        </AppCard>
      )}
      {isExpenseMode &&
        s.cashback.totalLinkedPaise === 0 &&
        s.cashback.unlinkedCandidates.length > 0 && (
          <AppCard>
            <Row>
              <Label small>
                {`${s.cashback.unlinkedCandidates.length} wallet cashback ready to link`}
              </Label>
              <AppButton label="Link cashback" onPress={() => router.push('/cashback-link')} />
            </Row>
          </AppCard>
        )}
      {!rows.length ? (
        <EmptyState
          title={'No data for ' + s.period}
          message="Log an entry or choose another month."
        />
      ) : (
        <AppCard>
          <Label heading>{mode}</Label>
          {!isFlow && !isAccount && total > 0 && (
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Svg width={152} height={152} viewBox="0 0 152 152">
                {rows.map(([id, n], i) => {
                  const arc = (2 * Math.PI * 60 * n) / total;
                  const start = offset;
                  offset += arc;
                  return (
                    <Circle
                      key={id}
                      cx={76}
                      cy={76}
                      r={60}
                      stroke={shades[i % 3]}
                      fill="none"
                      strokeWidth={21}
                      transform="rotate(-90 76 76)"
                      strokeDasharray={[Math.max(0, arc - 3), 2 * Math.PI * 60]}
                      strokeDashoffset={-start}
                    />
                  );
                })}
              </Svg>
              <Amount hero value={total} />
            </View>
          )}
          {rows.map(([id, n], i) => {
            const saved = isExpenseMode && !isFlow && !isAccount ? (s.cashback.byCategory.get(id) ?? 0) : 0;
            return (
              <View key={id} style={{ gap: 4 }}>
                <Row>
                  <Label>{isFlow ? id : isAccount ? s.account(id) : s.category(id)}</Label>
                  <Amount value={n} />
                </Row>
                {isFlow || isAccount ? (
                  <View
                    style={{
                      height: 8,
                      borderRadius: 4,
                      width: ((Math.abs(n) / max) * 100 + '%') as `${number}%`,
                      backgroundColor: c.secondary,
                    }}
                  />
                ) : (
                  <Row>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ width: 16, height: 8, backgroundColor: shades[i % 3] }} />
                      <Label small>{((100 * n) / total).toFixed(1)}%</Label>
                    </View>
                    {saved > 0 && <Label tone="champagne">{`−${money(saved)} cashback`}</Label>}
                  </Row>
                )}
              </View>
            );
          })}
        </AppCard>
      )}
      {!!leaks.length && (
        <AppCard>
          <Label heading>Top 3 Spending Leaks</Label>
          <Label small>Largest expenses by category</Label>
          {leaks.map(([id, n], i) => (
            <Row key={id}>
              <Label>
                {i + 1}. {s.category(id)}
              </Label>
              <Amount value={n} />
            </Row>
          ))}
        </AppCard>
      )}
      <AppCard>
        <Row>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <HeatmapCubeEmblem3D
              size={38}
              noSpendRatePct={s.heatmap.noSpendRatePct}
              animate={s.heatmap.elapsedDays > 0}
            />
            <View style={{ gap: 2, flex: 1 }}>
              <Label heading>No-spend heatmap</Label>
              <Label small>
                {s.heatmap.elapsedDays > 0
                  ? `${s.heatmap.noSpendCount} of ${s.heatmap.elapsedDays} days ₹0 · Best ${s.heatmap.bestNoSpendStreak}d`
                  : 'Month has not started'}
              </Label>
            </View>
          </View>
          <AppButton
            label="Open"
            hintLabel="Open monthly no-spend day heatmap"
            onPress={() => router.push('/no-spend-heatmap')}
          />
        </Row>
        <HeatmapMiniGrid heatmap={s.heatmap} />
      </AppCard>
      <AppCard>
        <Row>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <WrappedDeckEmblem3D size={38} animate />
            <View style={{ gap: 2, flex: 1 }}>
              <Label heading>Monthly Wrapped</Label>
              <Label small>
                {s.wrapped.topCategory
                  ? `Top: ${s.wrapped.topCategory.name} · ${s.wrapped.noSpendStreak.bestDays}d ₹0 streak`
                  : '4-card monthly recap'}
              </Label>
            </View>
          </View>
          <AppButton
            label="Open"
            hintLabel="Open Monthly Money Wrapped recap"
            onPress={() => router.push('/money-wrapped')}
          />
        </Row>
      </AppCard>
    </>
  );
}
