import { AppState } from 'react-native';
import { lockHelp } from '../src/services/deviceSettings';
import { useEffect, useRef, useState } from 'react';
import { useSession } from '../src/services/navigation';
import { ScreenShell, AppButton, EmptyState } from '../src/components/kit';
export default function Lock() {
  const { unlock, signOut } = useSession();
  const [message, setMessage] = useState('Verify with your device lock.');
  const [failed, setFailed] = useState(false);
  const started = useRef(false);
  const verifying = useRef(false);
  function verify() {
    if (verifying.current) return;
    verifying.current = true;
    void unlock()
      .catch(() => {
        setMessage('Try again with your fingerprint or device PIN.');
        setFailed(true);
      })
      .finally(() => {
        verifying.current = false;
      });
  }
  useEffect(() => {
    function onActive(state: string | null | undefined) {
      if (state === 'background') {
        started.current = false;
        return;
      }
      if (state !== 'active' || started.current) return;
      started.current = true;
      verify();
    }
    const subscription = AppState.addEventListener('change', onActive);
    onActive(AppState.currentState);
    return () => subscription.remove();
  }, [unlock]);
  return (
    <ScreenShell>
      <EmptyState
        title="Vaulta locked"
        message={message}
        action={{ label: 'Try again', onPress: verify }}
      />
      {failed && <AppButton label="Device lock help" onPress={lockHelp} />}
      <AppButton
        label="Sign out"
        onPress={() => signOut().catch(() => setMessage('Could not sign out. Try again.'))}
      />
    </ScreenShell>
  );
}
