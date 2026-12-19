import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  CheckinHeroCard,
  CheckinKeycapPresetGrid,
  CheckinSectionTransition,
  CheckinSuccessBanner,
} from '../src/components/DailyCheckin3D';
import { AppButton } from '../src/components/kit';
import { Label, Problem } from '../src/components/ui';
import {
  DEFAULT_CHECKIN_TIME,
  formatCheckinTime,
  summarizeCheckin,
} from '../src/services/checkin';
import { useLedger } from '../src/services/navigation';
import { checkinReminderHelp, setCheckinReminder } from '../src/services/reminders';

export default function DailyCheckinScreen() {
  const ledger = useLedger();
  const checkin = summarizeCheckin(ledger.cache);

  const [selectedTime, setSelectedTime] = useState<string>(
    checkin.time ?? DEFAULT_CHECKIN_TIME,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [celebrationCount, setCelebrationCount] = useState(0);

  const openQuickAdd = useCallback(
    () => router.push({ pathname: '/quick-add', params: { source: 'checkin' } }),
    [],
  );

  async function enableAt(time: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setStatusNote('');
    try {
      await setCheckinReminder(ledger.cache.uid, time, true);
      ledger.setDailyReminderTime(time);
      setSelectedTime(time);
      setCelebrationCount((n) => n + 1);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setStatusNote(`Scheduled nightly at ${formatCheckinTime(time)}.`);
    } catch (err) {
      setError(
        'Notifications are blocked or unavailable. Allow Daily check-in in Android Settings.',
      );
      checkinReminderHelp(err);
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (busy) return;
    setBusy(true);
    setError('');
    setStatusNote('');
    try {
      await setCheckinReminder(ledger.cache.uid, null, false);
      ledger.setDailyReminderTime(null);
      void Haptics.selectionAsync().catch(() => {});
      setStatusNote('Nightly check-in paused.');
    } catch (err) {
      setError('Could not cancel the daily check-in. Try again.');
      checkinReminderHelp(err);
    } finally {
      setBusy(false);
    }
  }

  async function pickPreset(next: string) {
    if (busy) return;
    void Haptics.selectionAsync().catch(() => {});
    setSelectedTime(next);
    if (checkin.enabled) {
      await enableAt(next);
    }
  }

  return (
    <BottomSheet
      title="10 PM Check-In"
      footer={
        <View style={{ gap: 6, paddingTop: 8 }}>
          <Problem text={error} />
          <AppButton
            silent
            disabled={busy}
            label={
              checkin.enabled
                ? 'Turn off check-in'
                : `Enable ${formatCheckinTime(selectedTime)} check-in`
            }
            onPress={() => (checkin.enabled ? disable() : enableAt(selectedTime))}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Log now"
            disabled={busy}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              openQuickAdd();
            }}
            style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            <Label small tone="champagne">
              Log now →
            </Label>
          </Pressable>
        </View>
      }
    >
      <CheckinSectionTransition index={0}>
        <CheckinHeroCard
          checkin={checkin}
          selectedTime={selectedTime}
          celebrationTrigger={celebrationCount}
          onPreviewPress={openQuickAdd}
        />
      </CheckinSectionTransition>

      <CheckinSectionTransition index={1}>
        <CheckinKeycapPresetGrid
          value={selectedTime}
          disabled={busy}
          onChange={pickPreset}
        />
      </CheckinSectionTransition>

      <CheckinSuccessBanner text={statusNote} active={checkin.enabled} />

      {!ledger.online && (
        <Label small>Offline · Scheduled on this phone, syncs when online.</Label>
      )}
    </BottomSheet>
  );
}
