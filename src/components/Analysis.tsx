import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useColors } from '../theme/tokens';
import { localDate } from '../services/model';
import type { Summary } from '../services/summary';
import { AppCard, EmptyState } from './kit';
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
    isAccount = mode === 'Account Analysis';
  const values = new Map<string, number>();
  for (const { data: t } of s.records) {
    if (isAccount) {
      values.set(
        t.accountId,
        (values.get(t.accountId) ?? 0) + (t.type === 'income' ? 1 : -1) * t.amountPaise,
      );
      if (t.toAccountId)
        values.set(t.toAccountId, (values.get(t.toAccountId) ?? 0) + t.amountPaise);
    } else if (t.type === (mode.startsWith('Income') ? 'income' : 'expense')) {
      const id = isFlow ? localDate(new Date(t.occurredAt)) : s.resolve(t.categoryId!);
      values.set(id, (values.get(id) ?? 0) + t.amountPaise);
    }
  }
  const rows = [...values].sort(([a, x], [b, y]) => (isFlow ? a.localeCompare(b) : y - x));
  const total = rows.reduce((sum, [, v]) => sum + Math.abs(v), 0);
  const max = Math.max(1, ...rows.map(([, n]) => Math.abs(n)));
  const leaks = [...s.spent].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const shades = [c.secondary, c.edge, c.ink];
  let offset = 0;
  return (
    <>
      <Choices wrap items={modes.map((m) => [m, m])} value={mode} onChange={setMode} />
      {!rows.length ? (
        <EmptyState
          title={'No data for ' + s.period}
          message="Log an entry or choose another month."
        />
      ) : (
        <AppCard>
          <Label heading>{mode}</Label>
          {!isFlow && !isAccount && (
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
          {rows.map(([id, n], i) => (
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
                  <View style={{ width: 16, height: 8, backgroundColor: shades[i % 3] }} />
                  <Label small>{((100 * n) / total).toFixed(1)}%</Label>
                </Row>
              )}
            </View>
          ))}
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
    </>
  );
}
