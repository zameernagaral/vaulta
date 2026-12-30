import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { SettingsGear3D, SettingsRow } from '../src/components/SettingsModels3D';
import { lockHelp } from '../src/services/deviceSettings';
import { Choices, Label } from '../src/components/ui';
import { getAutoCaptureState, subscribeAutoCaptureState } from '../src/services/autoCapture';
import { summarizeCheckin } from '../src/services/checkin';
import Animated, { FadeInDown, FadeOutUp, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Switch, Text } from 'react-native';
import { DeleteAccountPanel } from '../src/components/DeleteAccountPanel';
import { BottomSheet } from '../src/components/BottomSheet';
import { useSession } from '../src/services/navigation';
import { useColors } from '../src/theme/tokens';
import { router, usePreventRemove } from 'expo-router';

export default function Settings() {
  const { ledger, signOut, erase, toggleLock, lockEnabled, theme } = useSession();
  const checkin = useMemo(() => (ledger ? summarizeCheckin(ledger.cache) : null), [ledger]);
  const [autoTick, setAutoTick] = useState(0);
  useEffect(() => subscribeAutoCaptureState(() => setAutoTick((n) => n + 1)), []);
  const autoCapture = useMemo(
    () => (ledger ? getAutoCaptureState(ledger.cache.uid) : null),
    [ledger, autoTick],
  );
  const [deleting, setDeleting] = useState(false);
  const [more, setMore] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errorTick, setErrorTick] = useState(0);
  const c = useColors();
  const reduced = useReducedMotion();
  usePreventRemove(busy, () => {});
  async function run(remove: boolean) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (remove) await erase(password);
      else await signOut();
    } catch {
      setErrorTick((n) => n + 1);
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
      <SettingsGear3D size={48} />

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
            Haptics.selectionAsync().catch(() => {});
            ledger.setTheme(choice);
            setMessage('');
          } catch {
            setMessage('Open your ledger and let it finish loading before changing the theme.');
          }
        }}
      />

      <SettingsRow
        index={0}
        label="Device lock"
        right={
          <Switch
            accessibilityLabel="Device lock"
            value={lockEnabled}
            disabled={busy}
            trackColor={{ true: c.champagne, false: c.edge }}
            thumbColor={c.canvas}
            onValueChange={async () => {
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
        }
      />
      <SettingsRow
        index={1}
        label="Auto-capture"
        value={
          autoCapture?.queue.length
            ? `${autoCapture.queue.length} to review`
            : autoCapture?.mode === 'review'
              ? 'Review first'
              : autoCapture?.mode === 'auto'
                ? 'Full Auto'
                : 'Smart Auto'
        }
        disabled={busy}
        onPress={() => router.push('/auto-capture')}
      />
      <SettingsRow
        index={2}
        label="Daily check-in"
        value={checkin?.enabled ? checkin.formattedTime : undefined}
        right={
          checkin?.enabled ? undefined : (
            <Text style={{ color: c.secondary, fontSize: 15 }}>
              <Text>Set up 10 PM check-in</Text>  ›
            </Text>
          )
        }
        disabled={busy}
        onPress={() => router.push('/daily-checkin')}
      />
      <SettingsRow
        index={2}
        label="Preview shortcuts"
        disabled={busy}
        onPress={() => router.push('/app-shortcuts')}
      />
      <SettingsRow
        index={3}
        label="Data & privacy"
        value={more ? 'Hide' : undefined}
        right={more ? undefined : <Text style={{ color: c.secondary, fontSize: 15 }}>›</Text>}
        disabled={busy}
        onPress={() => {
          setMore(!more);
          setDeleting(false);
        }}
      />
      {more && !deleting && (
        <Animated.View
          entering={reduced ? undefined : FadeInDown.duration(160)}
          exiting={reduced ? undefined : FadeOutUp.duration(120)}
          layout={reduced ? undefined : LinearTransition.duration(180)}
        >
          <SettingsRow index={4} label="Export data" value="CSV or backup" disabled={busy} onPress={() => router.push('/export')} />
          <SettingsRow index={5} label="Restore & Import" value="JSON or CSV" disabled={busy} onPress={() => router.push('/import')} />
          <SettingsRow index={6} label="Sync status" value="Diagnostics" disabled={busy} onPress={() => router.push('/sync-inspector')} />
          <SettingsRow index={7} label="Privacy Policy" disabled={busy} onPress={() => router.push('/privacy')} />
          <SettingsRow
            index={8}
            danger
            label="Delete account"
            disabled={busy}
            onPress={() => {
              setPassword('');
              setDeleting(true);
            }}
          />
        </Animated.View>
      )}
      {!deleting && (
        <SettingsRow
          index={8}
          label="Sign out"
          disabled={busy}
          onPress={() =>
            Alert.alert('Sign out?', 'Unsynced offline edits will stay on this device.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Sign out', style: 'destructive', onPress: () => void run(false) },
            ])
          }
        />
      )}
      {deleting && (
        <DeleteAccountPanel
          online={!!ledger?.online}
          busy={busy}
          password={password}
          onPassword={setPassword}
          errorTick={errorTick}
          onCancel={() => {
            setPassword('');
            setDeleting(false);
          }}
          onExport={() => {
            setDeleting(false);
            router.push('/export');
          }}
          onConfirm={() =>
            Alert.alert('Last check', 'Delete everything permanently?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete permanently', style: 'destructive', onPress: () => run(true) },
            ])
          }
        />
      )}
      <Label small>
        Vaulta v{Constants.expoConfig?.version ?? 'unknown'} · INR
      </Label>
    </BottomSheet>
  );
}
