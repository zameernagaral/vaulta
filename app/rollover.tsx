import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton, AppCard, EmptyState } from '../src/components/kit';
import { Amount, Choices, Label, Problem, Row } from '../src/components/ui';
import { useLedger } from '../src/services/navigation';
import { summarizeRollover, sweepRolloverToJar } from '../src/services/rollover';
import { entryView, money } from '../src/services/summary';
import { useColors } from '../src/theme/tokens';

export default function RolloverScreen() {
  const c = useColors();
  const ledger = useLedger();
  const s = useMemo(() => entryView(ledger.cache), [ledger.cache]);
  const summary = useMemo(() => summarizeRollover(s), [s]);
  const goals = ledger.cache.list('goals');
  const [goalId, setGoalId] = useState(goals[0]?.id ?? '');
  const [share, setShare] = useState<'100' | '50'>('100');
  const [donePaise, setDonePaise] = useState<number | null>(null);
  const [error, setError] = useState('');

  const sweepPaise =
    share === '50'
      ? Math.floor(summary.totalUnspentPaise / 2)
      : summary.totalUnspentPaise;

  function handleSweep() {
    try {
      sweepRolloverToJar(ledger, goalId, sweepPaise);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDonePaise(sweepPaise);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sweep rollover.');
    }
  }

  return (
    <BottomSheet title="Budget Rollover">
      {summary.totalUnspentPaise <= 0 ? (
        <EmptyState
          title="No unspent budget yet"
          message="Set category budgets and stay under limit to sweep leftover rupees into a Savings Jar."
        />
      ) : goals.length === 0 ? (
        <EmptyState
          title="Create a Savings Jar first"
          message="Add a goal jar so you can sweep unspent monthly budget straight into savings."
          action={{
            label: 'Open Savings Jars',
            onPress: () => router.push('/liquid-jars'),
          }}
        />
      ) : (
        <View style={{ gap: 16 }}>
          <AppCard>
            <View style={{ gap: 8 }}>
              <Label small>UNSPENT IN {summary.period}</Label>
              <Amount value={summary.totalUnspentPaise} hero align="left" />
              <View style={{ gap: 4, paddingTop: 4 }}>
                {summary.items.slice(0, 5).map((item) => (
                  <Row key={item.categoryId}>
                    <Label small>{item.name}</Label>
                    <Amount value={item.unspentPaise} />
                  </Row>
                ))}
              </View>
            </View>
          </AppCard>

          <View style={{ gap: 8 }}>
            <Label small>Amount to sweep</Label>
            <Choices
              items={[
                ['100', `100% (${money(summary.totalUnspentPaise)})`],
                ['50', `50% (${money(Math.floor(summary.totalUnspentPaise / 2))})`],
              ]}
              value={share}
              onChange={(v) => setShare(v as '100' | '50')}
            />
          </View>

          <View style={{ gap: 8 }}>
            <Label small>Target Savings Jar</Label>
            <Choices
              wrap
              items={goals.map((g) => [g.id, g.data.title] as const)}
              value={goalId}
              onChange={setGoalId}
            />
          </View>

          <Problem text={error} />
          {donePaise !== null && (
            <Text style={{ color: c.champagne, fontWeight: '700', textAlign: 'center' }}>
              ✓ Swept {money(donePaise)} into your Savings Jar
            </Text>
          )}

          <AppButton
            label={`Sweep ${money(sweepPaise)} to Jar`}
            disabled={!goalId || sweepPaise <= 0}
            onPress={handleSweep}
          />
        </View>
      )}
    </BottomSheet>
  );
}
