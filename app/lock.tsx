import { useEffect, useRef, useState } from 'react';
import { useSession } from '../src/services/navigation';
import { ScreenShell, AppButton, EmptyState } from '../src/components/kit';
export default function Lock() {
  const { unlock, signOut } = useSession();
  const [message, setMessage] = useState('Verify with your device lock.');
  const started = useRef(false);
  function verify() {
    void unlock().catch(() => setMessage('Try again with your fingerprint or device PIN.'));
  }
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      verify();
    }
  }, [unlock]);
  return (
    <ScreenShell>
      <EmptyState
        title="Vaulta locked"
        message={message}
        action={{ label: 'Try again', onPress: verify }}
      />
      <AppButton label="Sign out" onPress={signOut} />
    </ScreenShell>
  );
}
