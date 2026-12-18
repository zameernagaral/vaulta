import { router } from 'expo-router';
import { EmptyState, ScreenShell } from '../../src/components/kit';

export default function Signup() {
  return (
    <ScreenShell>
      <EmptyState
        title="Create account"
        message="Firebase authentication is not connected yet."
        action={{ label: 'Back', onPress: () => router.back() }}
      />
    </ScreenShell>
  );
}
