import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import { LiquidJarCapsule3D, useLiquidGyroTilt } from '../src/components/LiquidJars3D';
import { AppCard, AppButton, EmptyState } from '../src/components/kit';
import { Amount, Label, Problem, Row, editor } from '../src/components/ui';
import { buildLiquidJarItem } from '../src/services/liquidJars';
import { useLedger } from '../src/services/navigation';
import { view } from '../src/services/summary';
import { reminders, reminderHelp, reminderKey, setReminder } from '../src/services/reminders';

export default function RecurringGoals() {
  const ledger = useLedger(),
    cache = ledger.cache,
    s = view(cache);
  const { liquidTiltDeg, capsuleX, capsuleY } = useLiquidGyroTilt(true);
  const bills = cache.list('recurring'),
    goals = cache.list('goals');
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState(''),
    [scheduled, setScheduled] = useState<string[]>([]);
  useEffect(() => {
    reminders(cache.uid)
      .then(setScheduled)
      .catch(() => setError('Reminders unavailable on this device.'));
  }, [cache.uid]);
  return (
    <BottomSheet title="Bills and goals" expanded>
      <Problem text={error} />
      <Row>
        <Label heading>Monthly bills</Label>
        <AppButton label="Add bill" onPress={() => editor('recurring')} />
      </Row>
      {!bills.length && (
        <EmptyState title="No recurring bills yet" message="Add rent, recharge or subscriptions." />
      )}
      {bills.map(({ id, data: b }) => {
        const paid =
          b.lastPaidMonth === s.period || s.records.some((r) => r.data.recurringId === id);
        const reminder = scheduled.includes(reminderKey(cache.uid, id));
        return (
          <AppCard key={id}>
            <Row>
              <Label heading>{b.title}</Label>
              <Amount value={b.amountPaise} />
            </Row>
            <Label small>
              Due on day {b.dayOfMonth} · {s.account(b.accountId)}
            </Label>
            <Row>
              <AppButton label="Edit" onPress={() => editor('recurring', id)} />
              <AppButton
                disabled={updating}
                label={reminder ? 'Stop reminder' : 'Remind me'}
                onPress={async () => {
                  try {
                    setUpdating(true);
                    await setReminder(cache.uid, id, b.dayOfMonth, !reminder, true);
                    setScheduled(await reminders(cache.uid));
                    setError('');
                  } catch (error) {
                    reminderHelp(error);
                  } finally {
                    setUpdating(false);
                  }
                }}
              />
              <AppButton
                label={paid ? 'Paid' : 'Mark paid'}
                disabled={!s.current || paid}
                onPress={() => {
                  try {
                    const key = 'bill_' + id + '_' + s.period;
                    if (cache.list('transactions').some((r) => r.id === key)) return;
                    ledger.save(
                      'transactions',
                      {
                        accountId: b.accountId,
                        toAccountId: null,
                        categoryId: s.resolve(b.categoryId),
                        amountPaise: b.amountPaise,
                        type: b.type,
                        monthKey: s.period,
                        note: b.title,
                        occurredAt: new Date().toISOString(),
                        recurringId: id,
                        deletedAt: null,
                      },
                      key,
                    );
                    setError('');
                  } catch {
                    setError('Check the bill account and category.');
                  }
                }}
              />
            </Row>
          </AppCard>
        );
      })}
      <Row>
        <Label heading>Savings jars</Label>
        <Row>
          <AppButton label="Open 3D jars" onPress={() => router.push('/liquid-jars')} />
          <AppButton label="Create goal" onPress={() => editor('goals')} />
        </Row>
      </Row>
      {!goals.length && (
        <EmptyState
          title="No savings jars yet"
          message="Create a target for your emergency fund."
        />
      )}
      {goals.map(({ id, data: g }) => {
        const jar = buildLiquidJarItem(id, g);
        return (
          <AppCard key={id}>
            <Label heading>{g.title}</Label>
            <Row>
              <LiquidJarCapsule3D
                size="compact"
                item={jar}
                liquidTiltDeg={liquidTiltDeg}
                capsuleX={capsuleX}
                capsuleY={capsuleY}
              />
              <Amount value={g.savedPaise} />
              <Label small>of</Label>
              <Amount value={g.targetPaise} />
            </Row>
            <Label small>{`${jar.percent}% · ${jar.statusLabel}`}</Label>
            <AppButton label="Edit or contribute" onPress={() => editor('goals', id)} />
          </AppCard>
        );
      })}
    </BottomSheet>
  );
}
