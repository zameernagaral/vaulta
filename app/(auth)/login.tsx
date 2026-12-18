import { router } from 'expo-router';
import { useContext } from 'react';
import { ScrollView, Text } from 'react-native';
import { AppButton, EmptyState, ScreenShell } from '../../src/components/kit';
import { AccessContext } from '../../src/services/navigation';
import { type, useColors } from '../../src/theme/tokens';

export default function Login() {
  const { preview } = useContext(AccessContext);
  const c = useColors();
  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 16 }}>
        <Text style={[type.title, { color: c.champagne }]}>Vaulta</Text>
        <EmptyState
          title="Your private ledger, synced offline and on."
          message="Sign-in is not connected yet."
        />
        <AppButton label="Create account" onPress={() => router.push('/signup')} />
        <AppButton label="Reset password" onPress={() => router.push('/reset')} />
        {__DEV__ && <AppButton label="Preview shell" onPress={() => preview('active')} />}
      </ScrollView>
    </ScreenShell>
  );
}
