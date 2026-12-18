import { BottomSheet } from '../src/components/BottomSheet';
import { Label } from '../src/components/ui';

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
        Card tilt uses motion readings on this device. Optional local reminders show a general bill
        message without amounts or names. You can stop each reminder in Bills and goals.
      </Label>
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
