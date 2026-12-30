import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppCard } from '../src/components/kit';
import { Amount, Choices, Label, Row } from '../src/components/ui';
import { displayMoney, useDiscreet } from '../src/services/discreet';
import { useLedger } from '../src/services/navigation';
import { entryView } from '../src/services/summary';
import { buildMultiMonthTrends, type TrendWindow } from '../src/services/trends';
import { type, useColors } from '../src/theme/tokens';

export default function TrendsScreen() {
  const c = useColors();
  const discreet = useDiscreet();
  const ledger = useLedger();
  const [window, setWindow] = useState<TrendWindow>(3);

  const s = useMemo(() => entryView(ledger.cache), [ledger.cache]);
  const allRows = ledger.cache.allTransactions?.() ?? s.records;
  const trends = useMemo(
    () =>
      buildMultiMonthTrends(
        allRows,
        s.accounts,
        s.period,
        window,
        s.category,
        s.resolve,
      ),
    [allRows, s.accounts, s.category, s.period, s.resolve, window],
  );

  const maxBar = Math.max(
    1,
    ...trends.points.map((p) => Math.max(p.incomePaise, p.expensePaise)),
  );

  return (
    <BottomSheet title="Trends & Net Worth">
      <Choices
        items={[
          ['3', '3M'],
          ['6', '6M'],
          ['12', '12M'],
        ]}
        value={String(window)}
        onChange={(v) => setWindow(Number(v) as TrendWindow)}
      />

      <AppCard>
        <View style={{ gap: 6 }}>
          <Label small>CURRENT NET WORTH</Label>
          <Amount value={trends.currentNetWorthPaise} hero align="left" />
          <Text style={[type.hint, { color: trends.netWorthChangePaise >= 0 ? c.champagne : c.coral }]}>
            {trends.netWorthChangePaise >= 0 ? '▲' : '▼'}{' '}
            {displayMoney(Math.abs(trends.netWorthChangePaise), discreet)} over {window} months
          </Text>
        </View>
      </AppCard>

      <AppCard>
        <View style={{ gap: 12 }}>
          <Row>
            <Label heading>Income vs. Expense</Label>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.champagne }} />
                <Label small>Income</Label>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.coral }} />
                <Label small>Expense</Label>
              </View>
            </View>
          </Row>
          {trends.points.some((p) => p.incomePaise === 0 && p.expensePaise === 0) && (
            <Label small>
              Months you have not opened yet show ₹0 until visited online.
            </Label>
          )}
          {trends.points.map((pt) => (
            <View
              key={pt.period}
              accessible
              accessibilityLabel={`${pt.period}: Income ${displayMoney(pt.incomePaise, discreet)}, Expense ${displayMoney(pt.expensePaise, discreet)}`}
              style={{ gap: 4 }}
            >
              <Row>
                <Label small>{pt.period}</Label>
                <Label small>
                  In {displayMoney(pt.incomePaise, discreet)} · Out {displayMoney(pt.expensePaise, discreet)}
                </Label>
              </Row>
              <View style={{ gap: 3 }}>
                <View
                  style={{
                    height: 6,
                    borderRadius: 3,
                    width: `${Math.max(2, Math.round((pt.incomePaise / maxBar) * 100))}%`,
                    backgroundColor: c.champagne,
                  }}
                />
                <View
                  style={{
                    height: 6,
                    borderRadius: 3,
                    width: `${Math.max(2, Math.round((pt.expensePaise / maxBar) * 100))}%`,
                    backgroundColor: c.coral,
                  }}
                />
              </View>
            </View>
          ))}
        </View>
      </AppCard>

      {trends.drifts.length > 0 && (
        <AppCard>
          <View style={{ gap: 8 }}>
            <Label heading>Category Drift Alerts</Label>
            {trends.drifts.map((d) => (
              <Row key={d.categoryId}>
                <View style={{ flex: 1 }}>
                  <Label>{d.name}</Label>
                  <Label small>
                    {displayMoney(d.currentPaise, discreet)} vs {displayMoney(d.averagePriorPaise, discreet)} avg
                  </Label>
                </View>
                <Text style={[type.hint, { color: c.coral, fontWeight: '700' }]}>+{d.deltaPct}%</Text>
              </Row>
            ))}
          </View>
        </AppCard>
      )}
    </BottomSheet>
  );
}
