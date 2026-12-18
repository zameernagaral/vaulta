import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  ShortcutActionKeycaps,
  ShortcutLauncherPreview3D,
  ShortcutSectionTransition,
} from '../src/components/AppShortcuts3D';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton, EmptyState } from '../src/components/kit';
import { Label } from '../src/components/ui';
import type { Entry } from '../src/services/model';
import { useLedger } from '../src/services/navigation';
import { buildShortcutRoute, summarizeShortcutReadiness } from '../src/services/shortcuts';

export default function AppShortcutsScreen() {
  const ledger = useLedger();
  const readiness = useMemo(() => summarizeShortcutReadiness(ledger.cache), [ledger.cache]);
  const [highlighted, setHighlighted] = useState(false);

  const launchShortcut = (type: Entry['type']) => {
    router.push(buildShortcutRoute(type));
  };

  return (
    <BottomSheet
      title="Home Shortcuts"
      footer={
        <View style={{ gap: 8, paddingTop: 8, alignItems: 'center' }}>
          {readiness.ready && !readiness.canTransfer && (
            <AppButton label="Open Accounts" onPress={() => router.push('/(tabs)/accounts')} />
          )}
          <Label small>Hold the Vaulta icon on Android home screen · Drag to pin.</Label>
        </View>
      }
    >
      {!readiness.ready ? (
        <EmptyState
          title="Add a wallet first"
          message="Create an active wallet before logging from Home shortcuts."
          action={{ label: 'Open Accounts', onPress: () => router.push('/(tabs)/accounts') }}
        />
      ) : (
        <>
          <ShortcutSectionTransition index={0}>
            <ShortcutLauncherPreview3D
              readiness={readiness}
              highlighted={highlighted}
              onToggleHighlight={() => setHighlighted((prev) => !prev)}
            />
          </ShortcutSectionTransition>

          <ShortcutSectionTransition index={1}>
            <ShortcutActionKeycaps
              readiness={readiness}
              highlighted={highlighted}
              onSelect={launchShortcut}
            />
          </ShortcutSectionTransition>
        </>
      )}
    </BottomSheet>
  );
}
