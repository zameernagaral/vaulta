import { useContext } from 'react';
import { AccessContext } from '../src/services/navigation';
import { EmptyState, ScreenShell } from '../src/components/kit';

export default function Lock() {
  const { preview } = useContext(AccessContext);
  return (
    <ScreenShell>
      <EmptyState
        title="Vaulta locked"
        message="Device authentication is not connected yet."
        action={
          __DEV__ ? { label: 'Exit preview', onPress: () => preview('signedOut') } : undefined
        }
      />
    </ScreenShell>
  );
}
