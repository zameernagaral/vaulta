import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { BottomSheet } from '../src/components/BottomSheet';
import { ExportStack3D } from '../src/components/ExportModels3D';
import { AppButton } from '../src/components/kit';
import { Choices } from '../src/components/ui';
import {
  exportLedger,
  SharingUnavailable,
  type ExportFormat,
  type ExportRange,
} from '../src/services/export';
import { useSession } from '../src/services/navigation';
import { useColors } from '../src/theme/tokens';

const RANGES = [
  ['month', 'This month'],
  ['quarter', '3 months'],
  ['all', 'All time'],
] as const;

/** One decision (range), one button. Backup is a quiet secondary path. */
export default function ExportScreen() {
  const { ledger } = useSession();
  const c = useColors();
  const reduced = useReducedMotion();
  const [format, setFormat] = useState<ExportFormat>('csv');
  const [range, setRange] = useState<ExportRange>('month');
  const [busy, setBusy] = useState(false);
  const [pulse, setPulse] = useState(0);
  const [message, setMessage] = useState('');
  const [done, setDone] = useState<number | null>(null);
  const csv = format === 'csv';

  async function run() {
    if (!ledger || busy) return;
    setBusy(true);
    setMessage('');
    setDone(null);
    try {
      setDone(await exportLedger(ledger, format, range));
      setPulse((n) => n + 1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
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

  return (
    <BottomSheet
      title="Export"
      footer={
        message ? (
          <Text accessibilityRole="alert" style={{ color: c.coral, paddingBottom: 8 }}>
            {message}
          </Text>
        ) : undefined
      }
    >
      <ExportStack3D
        label={format === 'report' ? 'REPORT' : csv ? 'CSV' : 'JSON'}
        pulse={pulse}
        busy={busy}
      />

      <Choices
        wrap
        items={[
          ['report', 'Full Report (Sheets)'],
          ['csv', 'Transactions CSV'],
          ['json', 'JSON Backup'],
        ]}
        value={format}
        onChange={(id) => {
          Haptics.selectionAsync().catch(() => {});
          setFormat(id as ExportFormat);
          setDone(null);
        }}
      />

      {csv && (
        <Choices
          wrap
          items={RANGES}
          value={range}
          onChange={(id) => {
            Haptics.selectionAsync().catch(() => {});
            setRange(id as ExportRange);
            setDone(null);
          }}
        />
      )}

      {done !== null && (
        <Animated.Text
          entering={reduced ? undefined : FadeIn.duration(200)}
          accessibilityLiveRegion="polite"
          style={{ color: c.champagne, textAlign: 'center', fontWeight: '700' }}
        >
          ✓ {done} {done === 1 ? 'entry' : 'entries'} exported
        </Animated.Text>
      )}

      <AppButton
        label={
          busy
            ? 'Preparing…'
            : format === 'report'
              ? 'Export full Google Sheets report'
              : csv
                ? 'Export spreadsheet'
                : 'Export full backup'
        }
        disabled={busy || !ledger}
        onPress={run}
      />
    </BottomSheet>
  );
}
