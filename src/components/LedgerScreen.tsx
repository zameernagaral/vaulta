import { LedgerTopBar } from './LedgerTopBar';
import { useLedger } from '../services/navigation';
import { shift } from '../services/summary';
import { Label, Row, Skeleton } from './ui';
import { RecordsFeed } from './Records';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Alert, RefreshControl, ScrollView, View } from 'react-native';
import { useColors } from '../theme/tokens';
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
  const header = status === 'Syncing…' ? (
    <Label small>{status}</Label>
  ) : status ? (
    <Row>
      <Label small>{status}</Label>
      <AppButton label="Retry" onPress={() => void ledger.sync()} />
      {ledger.conflict && (
        <AppButton
          label="Discard"
          onPress={() =>
            Alert.alert(
              'Discard stuck edit?',
              'This permanently removes the conflicting local edit from the sync queue.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Discard', style: 'destructive', onPress: () => ledger.discardStuck() },
              ],
            )
          }
        />
      )}
    </Row>
  ) : null;
  return (
    <ScreenShell tab>
      <LedgerTopBar
        title={name}
        onBack={
          name === 'Accounts' || name === 'Categories'
            ? () => router.navigate('/(tabs)/manage')
            : undefined
        }
        month={name === 'Categories' ? undefined : {
          period,
          previous: () => ledger.selectMonth(shift(period, -1)),
          next: () => ledger.selectMonth(shift(period, 1)),
        }}
        onSearch={name === 'Records' && cache.ready ? () => router.push('/search') : undefined}
      />
      {cache.ready && name === 'Records' ? (
        <RecordsFeed header={header} />
      ) : (
        <ScrollView
          contentContainerStyle={{ gap: 16, paddingTop: 16, paddingBottom: fab ? 88 : 24 }}
          refreshControl={
            <RefreshControl
              refreshing={status === 'Syncing…'}
              onRefresh={() => void ledger.sync()}
              tintColor={c.champagne}
            />
          }
        >
          {header}
          {!cache.ready ? (
            status === 'Syncing…' ? (
              <Skeleton />
            ) : (
              <Label>Reconnect to load this month.</Label>
            )
          ) : (
            <LedgerRows name={name} />
          )}
        </ScrollView>
      )}
      {fab && cache.ready && (
        <View style={{ position: 'absolute', right: 0, bottom: 16 }}>
          <AppButton
            fab
            label="Add transaction"
            onPress={() => router.push('/quick-add')}
            icon={<SymbolView name={{ ios: 'plus', android: 'add' }} tintColor={c.canvas} />}
          />
        </View>
      )}
    </ScreenShell>
  );
}
