import { useState } from 'react';
import { Text, View } from 'react-native';
import { BottomSheet } from '../src/components/BottomSheet';
import { PolicyRow, PolicyText, PrivacyShield3D } from '../src/components/PrivacyModels3D';
import { config } from '../src/services/env';
import { type, useColors } from '../src/theme/tokens';

type Key = 'keep' | 'never' | 'control';

export default function Privacy() {
  const c = useColors();
  const [open, setOpen] = useState<Key | null>(null);
  const sentry = config.success && config.data?.EXPO_PUBLIC_SENTRY_DSN;
  const toggle = (k: Key) => setOpen((cur) => (cur === k ? null : k));
  return (
    <BottomSheet title="Privacy Policy" expanded>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <PrivacyShield3D />
        <Text style={[type.body, { color: c.secondary, textAlign: 'center' }]}>
          Your money data is yours. No ads, no tracking.
        </Text>
      </View>
      <View>
        <PolicyRow
          title="What we keep"
          summary="Your account and ledger"
          open={open === 'keep'}
          onToggle={() => toggle('keep')}
        >
          <PolicyText>
            Firebase handles your email and password, and Firestore stores your ledger and
            preferences under your account. Your session stays in Android secure storage.
          </PolicyText>
          <PolicyText>
            An offline copy of your ledger lives on this phone and is cleared when you sign out
            (unless unsynced offline changes are waiting). Quick Entry and UPI Quick-Fill only read
            your clipboard when you tap a paste or check button. Saved entries sync to your cloud
            ledger.
          </PolicyText>
          <PolicyText>
            Optional Auto-Capture uses Android Notification Access (only after you grant permission
            and turn it on) to read payment notifications from trusted UPI and bank SMS apps on
            your device. Captured text is parsed locally and can be cleared anytime from
            Auto-Capture or by signing out.
          </PolicyText>
          {sentry ? (
            <PolicyText>
              This build sends crash reports to Sentry. They hold the app version, time and code
              location only, with no messages, account details or ledger content.
            </PolicyText>
          ) : null}
        </PolicyRow>
        <PolicyRow
          title="What we never do"
          summary="No ads, raw SMS reads or fingerprint access"
          open={open === 'never'}
          onToggle={() => toggle('never')}
        >
          <PolicyText>
            Vaulta does not request Android SMS inbox permissions or use ads or tracking tools.
            Android handles device verification, so Vaulta never receives your fingerprint. Card
            tilt uses motion readings on this device only.
          </PolicyText>
        </PolicyRow>
        <PolicyRow
          title="Your control"
          summary="Export or delete anytime"
          open={open === 'control'}
          onToggle={() => toggle('control')}
        >
          <PolicyText>
            You choose where exported files go. Anyone with access to them can read them.
          </PolicyText>
          <PolicyText>
            Delete account in Settings removes your Firebase account, cloud ledger and this phone’s
            cached data. Delete exported files separately and clear app data on other devices.
          </PolicyText>
        </PolicyRow>
      </View>
    </BottomSheet>
  );
}
