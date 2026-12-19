import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton, AppCard, AppInput } from '../src/components/kit';
import { Choices, Label, Problem } from '../src/components/ui';
import { readClipboardText } from '../src/services/clipboard';
import {
  applyImportForActiveMonth,
  previewCsvImport,
  previewJsonBackup,
  type ImportPreview,
} from '../src/services/importer';
import { useLedger } from '../src/services/navigation';
import { useColors } from '../src/theme/tokens';

export default function ImportScreen() {
  const c = useColors();
  const ledger = useLedger();
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [raw, setRaw] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<{ imported: number; skipped: number } | null>(null);
  const [error, setError] = useState('');

  async function pasteFromClipboard() {
    const clip = await readClipboardText();
    if (!clip.trim()) {
      setError('Clipboard is empty. Copy a Vaulta JSON backup or MyMoney CSV first.');
      return;
    }
    setRaw(clip);
    setError('');
    setPreview(null);
    setResult(null);
  }

  function runPreview() {
    try {
      const next =
        format === 'json'
          ? previewJsonBackup(raw)
          : previewCsvImport(
              raw,
              ledger.cache.list('accounts').map((a) => ({ id: a.id, name: a.data.name })),
              ledger.cache
                .list('categories')
                .filter((cat) => !cat.data.redirect)
                .map((cat) => ({ id: cat.id, name: cat.data.name, kind: cat.data.kind })),
            );
      setPreview(next);
      setError('');
      setResult(null);
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : 'Could not parse input.');
    }
  }

  function runImport() {
    if (!preview) return;
    try {
      const stats = applyImportForActiveMonth(ledger, preview);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setResult(stats);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed.');
    }
  }

  return (
    <BottomSheet title="Restore & Import">
      <Choices
        items={[
          ['csv', 'MyMoney / Vaulta CSV'],
          ['json', 'Vaulta JSON Backup'],
        ]}
        value={format}
        onChange={(v) => {
          setFormat(v as 'csv' | 'json');
          setPreview(null);
          setResult(null);
        }}
      />

      <AppButton label="Paste from clipboard" onPress={() => void pasteFromClipboard()} />

      <AppInput
        label={format === 'json' ? 'Paste Vaulta JSON backup' : 'Paste CSV rows'}
        value={raw}
        onChangeText={(v) => {
          setRaw(v);
          setPreview(null);
          setResult(null);
        }}
        multiline
      />

      <AppButton label="Dry-run preview" disabled={!raw.trim()} onPress={runPreview} />

      {preview && (
        <AppCard>
          <View style={{ gap: 6 }}>
            <Label heading>Preview ready</Label>
            <Label>
              {preview.entries.length} valid entries found ({preview.entries.filter((e) => e.data.monthKey === ledger.cache.period).length} in {ledger.cache.period})
            </Label>
            {preview.warnings.map((w, i) => (
              <Label key={i} small>
                {w}
              </Label>
            ))}
          </View>
        </AppCard>
      )}

      <Problem text={error} />

      {result && (
        <Text style={{ color: c.champagne, fontWeight: '700', textAlign: 'center' }}>
          ✓ Imported {result.imported} {result.imported === 1 ? 'entry' : 'entries'} ({result.skipped} skipped)
        </Text>
      )}

      {preview && (
        <AppButton
          label={`Import into ${ledger.cache.period}`}
          disabled={preview.entries.length === 0}
          onPress={runImport}
        />
      )}
    </BottomSheet>
  );
}
