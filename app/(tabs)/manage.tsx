import { router } from 'expo-router';
import { Pressable, ScrollView, Text } from 'react-native';
import { LedgerTopBar } from '../../src/components/LedgerTopBar';
import { ScreenShell } from '../../src/components/kit';
import { type, useColors } from '../../src/theme/tokens';

const destinations = [
  ['Accounts', '/accounts'],
  ['Savings Jars', '/liquid-jars'],
  ['Categories', '/categories'],
  ['Tags & Trips', '/tags'],
  ['Auto-Capture', '/auto-capture'],
  ['Settings', '/settings'],
] as const;

export default function Manage() {
  const c = useColors();
  return (
    <ScreenShell tab>
      <LedgerTopBar title="Manage" />
      <ScrollView contentContainerStyle={{ paddingVertical: 16 }}>
        {destinations.map(([label, path]) => (
          <Pressable key={path} accessibilityRole="button" accessibilityLabel={label}
            onPress={() => router.navigate(path)}
            style={({ pressed }) => ({
              minHeight: 56, paddingVertical: 12, alignItems: 'center', flexDirection: 'row',
              borderBottomWidth: 1, borderColor: c.raised, opacity: pressed ? 0.65 : 1,
            })}>
            <Text style={[type.body, { flex: 1, color: c.ink }]}>{label}</Text>
            <Text style={[type.section, { color: c.secondary }]}>›</Text>
          </Pressable>
        ))}
      </ScrollView>
    </ScreenShell>
  );
}
