import { BottomSheet } from '../src/components/BottomSheet';
import { Label } from '../src/components/ui';
import { config } from '../src/services/env';

export default function Privacy() {
  return (
    <BottomSheet title="Privacy Policy" expanded>
      <Label heading>Your account</Label>
      <Label>
        Firebase Authentication handles your email and password. Vaulta stores your session in
        Android secure storage. Firestore stores your ledger and preferences under your account.
      </Label>
      <Label heading>On this phone</Label>
      <Label>
        Vaulta keeps an offline copy of your ledger and pending edits in SQLite. Signing out leaves
        that copy on this phone. Android handles device verification. Vaulta never receives your
        fingerprint.
      </Label>
      <Label>
        Card tilt uses motion readings on this device. Local reminders can appear on the lock
        screen. Manage them in Android notification settings.
      </Label>
      <Label>
        Quick Entry and UPI Quick-Fill can read clipboard text to suggest a payment. Vaulta
        processes shared and copied text on this phone. Entries you save sync to Firestore
        and can include names, UPI IDs and notes.
      </Label>
      {config.success && config.data?.EXPO_PUBLIC_SENTRY_DSN && (
        <Label>
          This build sends JavaScript error reports to Sentry for troubleshooting. Reports
          include the app version, time and code locations. Vaulta removes messages, account
          details and ledger content before sending.
        </Label>
      )}
      <Label heading>Sharing and deletion</Label>
      <Label>
        Vaulta does not read SMS or use ads or tracking tools. You choose where exported files go.
        Anyone with access to those files can read them.
      </Label>
      <Label>
        Delete account in Settings removes your Firebase account, cloud ledger and this phone’s
        cached data. Delete exported files separately and clear app data on any other devices.
      </Label>
    </BottomSheet>
  );
}
