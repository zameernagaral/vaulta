import Constants from 'expo-constants';
import { lockHelp } from '../src/services/deviceSettings';
import { exportLedger, SharingUnavailable } from '../src/services/export';
import { Choices, Label, Row } from '../src/components/ui';
import { view } from '../src/services/summary';
import { useMemo, useState } from 'react';
import { Alert, Pressable, Text } from 'react-native';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton, AppInput, EmptyState } from '../src/components/kit';
import { useSession } from '../src/services/navigation';
import { useColors } from '../src/theme/tokens';
import { router, usePreventRemove } from 'expo-router';

export default function Settings() {
  const { ledger, signOut, erase, toggleLock, lockEnabled, theme } = useSession();
  const summary = useMemo(() => (ledger ? view(ledger.cache) : null), [ledger]);
  const checkin = summary?.checkin;
  const [deleting, setDeleting] = useState(false);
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
    } catch (error) {
      setMessage(
        error instanceof SharingUnavailable
          ? 'Sharing is unavailable on this device.'
          : 'Could not export. Check your connection and finish syncing before trying again.',
      );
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
      <Label heading>Appearance</Label>
      <Choices
        wrap
        items={[
          ['automatic', 'System'],
          ['dark', 'Dark'],
          ['light', 'Light'],
        ]}
        value={theme}
        onChange={(choice) => {
          if (
            busy ||
            !ledger ||
            (choice !== 'automatic' && choice !== 'dark' && choice !== 'light')
          )
            return;
          try {
            ledger.setTheme(choice);
            setMessage('');
          } catch {
            setMessage('Open your ledger and let it finish loading before changing the theme.');
          }
        }}
      />
      <Label heading>Device lock</Label>
      <Label small>Use your fingerprint or screen lock when you open Vaulta or return to it.</Label>
      <AppButton
        label={lockEnabled ? 'Disable device lock' : 'Enable device lock'}
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          try {
            await toggleLock();
          } catch {
            lockHelp();
          } finally {
            setBusy(false);
          }
        }}
      />
      <Label heading>Daily check-in</Label>
      <Label small>
        {checkin?.enabled
          ? `Scheduled for ${checkin.formattedTime} daily. Opens straight to Quick Entry.`
          : 'One gentle 10 PM nudge to log today’s cash or UPI.'}
      </Label>
      <AppButton
        label={checkin?.enabled ? `Check-in · ${checkin.formattedTime}` : 'Set up 10 PM check-in'}
        disabled={busy}
        onPress={() => router.push('/daily-checkin')}
      />
      <Label heading>Home shortcuts</Label>
      <Label small>
        Long-press the Vaulta icon to jump straight to + Expense, + Income, or Transfer.
      </Label>
      <AppButton
        label="Preview shortcuts"
        disabled={busy}
        onPress={() => router.push('/app-shortcuts')}
      />
      <Label heading>Export all months</Label>
      <Label small>
        CSV includes transactions. JSON includes your full ledger. Only share with a trusted
        destination.
      </Label>
      <Row>
        <AppButton disabled={busy} label="Export CSV" onPress={() => share(true)} />
        <AppButton disabled={busy} label="Export JSON" onPress={() => share(false)} />
      </Row>

      <Label heading>Account</Label>
      {!!ledger && (
        <Label small>
          {view(ledger.cache).streak}-day streak · INR · Vaulta v
          {Constants.expoConfig?.version ?? 'unknown'}
        </Label>
      )}
      <Pressable
        accessibilityRole="link"
        disabled={busy}
        onPress={() => router.push('/privacy')}
        style={{ minHeight: 48, justifyContent: 'center' }}
      >
        <Text style={{ color: c.champagne, fontSize: 16, textDecorationLine: 'underline' }}>
          Privacy Policy
        </Text>
      </Pressable>
      <Label small>
        Signing out keeps offline changes on this phone and clears scheduled reminders.
      </Label>
      <Row>
        <AppButton label="Sign out" disabled={busy} onPress={() => run(false)} />
        <AppButton
          label={deleting ? 'Cancel deletion' : 'Delete account'}
          disabled={busy}
          onPress={() => {
            setPassword('');
            setDeleting(!deleting);
          }}
        />
      </Row>
      {deleting && (
        <>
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
            label="Review deletion"
            disabled={busy || !ledger?.online || !password}
            onPress={() =>
              Alert.alert('Erase all data?', 'This action is permanent.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete permanently', style: 'destructive', onPress: () => run(true) },
              ])
            }
          />
        </>
      )}
    </BottomSheet>
  );
}
