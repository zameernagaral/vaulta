import { exportLedger } from '../src/services/export';
import { Label, Row } from '../src/components/ui';
import { view } from '../src/services/summary';
import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton, AppInput, EmptyState } from '../src/components/kit';
import { useSession } from '../src/services/navigation';
import { useColors } from '../src/theme/tokens';
import { usePreventRemove } from 'expo-router';

export default function Settings() {
  const { ledger, signOut, erase, toggleLock, lockEnabled } = useSession();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const c = useColors();
  usePreventRemove(busy, () => {});
  async function share(csv: boolean) {
    if (!ledger || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await exportLedger(ledger, csv);
    } catch {
      setMessage('Reconnect and finish syncing before exporting. Check sharing permissions.');
    } finally {
      setBusy(false);
    }
  }
  async function run(remove: boolean) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (remove) await erase(password);
      else await signOut();
    } catch {
      setMessage(
        remove
          ? 'Deletion incomplete. Check your password and connection, then retry. Some data may already have been removed.'
          : 'Could not sign out. Try again.',
      );
    } finally {
      setPassword('');
      setBusy(false);
    }
  }
  return (
    <BottomSheet
      title="Settings"
      footer={
        message ? (
          <Text accessibilityRole="alert" style={{ color: c.coral }}>
            {message}
          </Text>
        ) : undefined
      }
    >
      {!!ledger && <Label small>{view(ledger.cache).streak}-day streak · INR</Label>}
      <AppButton
        label={lockEnabled ? 'Disable device lock' : 'Enable device lock'}
        onPress={() =>
          toggleLock().catch(() =>
            setMessage('Set up Android screen security and authenticate to continue.'),
          )
        }
      />
      <Label heading>Export all months</Label>
      <Row>
        <AppButton disabled={busy} label="Export CSV" onPress={() => share(true)} />
        <AppButton disabled={busy} label="Export JSON" onPress={() => share(false)} />
      </Row>

      <EmptyState
        title="Privacy and data"
        message="Your records sync to your Firebase account. Vaulta does not scan SMS or run ads. Shared exports contain your financial data. Only share with a trusted destination."
      />
      <EmptyState
        title="Private ledger"
        message="Vaulta caches your ledger on this device. Signing out keeps offline changes for your next session."
      />
      <AppButton label="Sign out" disabled={busy} onPress={() => run(false)} />
      <EmptyState
        title="Delete account"
        message="Permanently erase your Firebase account, cloud ledger and this device’s cached data, including unsynced changes. This cannot be undone."
      />
      <AppInput
        label="Current password"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      {!ledger?.online && (
        <Text style={{ color: c.secondary }}>Reconnect to delete your account.</Text>
      )}

      <AppButton
        label="Delete account"
        disabled={busy || !ledger?.online || !password}
        onPress={() =>
          Alert.alert('Erase all data?', 'This action is permanent.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete permanently', style: 'destructive', onPress: () => run(true) },
          ])
        }
      />
    </BottomSheet>
  );
}
