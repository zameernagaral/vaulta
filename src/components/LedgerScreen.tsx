import { useLedger } from '../services/navigation';
import { shift } from '../services/summary';
import { Label, Row, Skeleton } from './ui';
import { RecordsFeed } from './Records';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { ScrollView, Text, View } from 'react-native';
import { type, useColors } from '../theme/tokens';
import { LedgerRows } from './LedgerRows';
import { AppButton, ScreenShell } from './kit';

export function LedgerScreen({
  name,
}: {
  name: 'Records' | 'Accounts' | 'Categories' | 'Budgets' | 'Analysis';
}) {
  const c = useColors();
  const fab = name === 'Records' || name === 'Accounts';
  const ledger = useLedger(),
    { cache, status } = ledger;
  const period = cache.period;
  const header = (
    <View style={{ gap: 8 }}>
      {name !== 'Categories' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AppButton
            label="Previous month"
            onPress={() => ledger.selectMonth(shift(period, -1))}
            icon={<SymbolView name={{ android: 'chevron_left' }} tintColor={c.ink} />}
          />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Label>
              {new Date(period + '-01T12:00:00').toLocaleDateString('en-IN', {
                month: 'long',
                year: 'numeric',
              })}
            </Label>
            {status === 'Syncing…' && <Label small>{status}</Label>}
          </View>
          <AppButton
            label="Next month"
            onPress={() => ledger.selectMonth(shift(period, 1))}
            icon={<SymbolView name={{ android: 'chevron_right' }} tintColor={c.ink} />}
          />
        </View>
      )}
      {!!status && status !== 'Syncing…' && (
        <Row>
          <Label small>{status}</Label>
          <AppButton label="Retry" onPress={() => void ledger.sync()} />
        </Row>
      )}
    </View>
  );
  return (
    <ScreenShell tab>
      <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text accessibilityRole="header" style={[type.title, { flex: 1, color: c.ink }]}>
          {name}
        </Text>
        {name === 'Records' && cache.ready && (
          <AppButton
            label="Search"
            onPress={() => router.push('/search')}
            icon={<SymbolView name={{ android: 'search' }} tintColor={c.ink} />}
          />
        )}
        <AppButton
          label="Settings"
          onPress={() => router.push('/settings')}
          icon={<SymbolView name={{ android: 'settings' }} tintColor={c.ink} />}
        />
      </View>
      {cache.ready && name === 'Records' ? (
        <RecordsFeed header={header} />
      ) : (
        <ScrollView
          contentContainerStyle={{ gap: 16, paddingTop: 16, paddingBottom: fab ? 88 : 24 }}
        >
          {header}
          {!cache.ready ? (
            status === 'Syncing…' ? (
              <Skeleton />
            ) : (
              <Label>Reconnect to load this month.</Label>
            )
          ) : (
            <>
              {name === 'Budgets' && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  <AppButton
                    label="Bills and goals"
                    onPress={() => router.push('/recurring-goals')}
                  />
                  <AppButton
                    label="Impulse vault"
                    onPress={() => router.push('/impulse-vault')}
                  />
                  <AppButton label="Burn rate" onPress={() => router.push('/burn-rate')} />
                  <AppButton
                    label="Savings jars"
                    onPress={() => router.push('/liquid-jars')}
                  />
                </ScrollView>
              )}
              <LedgerRows name={name} />
            </>
          )}
        </ScrollView>
      )}
      {fab && cache.ready && (
        <View style={{ position: 'absolute', right: 0, bottom: 16 }}>
          <AppButton
            fab
            label="Add transaction"
            onPress={() => router.push('/quick-add')}
            icon={<SymbolView name={{ android: 'add' }} tintColor={c.canvas} />}
          />
        </View>
      )}
    </ScreenShell>
  );
}
