import { router } from 'expo-router';
import { EmptyState, ScreenShell } from '../../src/components/kit';

export default function Reset() {
  return (
    <ScreenShell>
      <EmptyState
        title="Reset password"
        message="Firebase authentication is not connected yet."
        action={{ label: 'Back', onPress: () => router.back() }}
      />
    </ScreenShell>
  );
}
