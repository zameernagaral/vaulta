import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { ScrollView, Text, View } from 'react-native';
import { type, useColors } from '../theme/tokens';
import { LedgerRows } from './LedgerRows';
import { AppButton, ScreenShell } from './kit';

export function LedgerScreen({
  name,
  title,
  message,
}: {
  name: string;
  title: string;
  message: string;
}) {
  const c = useColors();
  const fab = name === 'Records' || name === 'Accounts';
  return (
    <ScreenShell tab>
      <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text accessibilityRole="header" style={[type.title, { flex: 1, color: c.ink }]}>
          {name}
        </Text>
        {name === 'Records' && (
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
      <ScrollView contentContainerStyle={{ gap: 16, paddingTop: 16, paddingBottom: fab ? 88 : 24 }}>
        <LedgerRows name={name} title={title} message={message} />
        {name === 'Budgets' && (
          <AppButton label="Bills and goals" onPress={() => router.push('/recurring-goals')} />
        )}
      </ScrollView>
      {fab && (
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
