import { useSession } from '../src/services/navigation';
import { EmptyState, ScreenShell } from '../src/components/kit';

export default function Lock() {
  const { signOut } = useSession();
  return (
    <ScreenShell>
      <EmptyState
        title="Vaulta locked"
        message="Sign in again to continue."
        action={{ label: 'Sign out', onPress: signOut }}
      />
    </ScreenShell>
  );
}
