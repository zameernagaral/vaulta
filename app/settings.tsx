import { useContext } from 'react';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton, EmptyState } from '../src/components/kit';
import { AccessContext } from '../src/services/navigation';

export default function Settings() {
  const { preview } = useContext(AccessContext);
  return (
    <BottomSheet title="Settings">
      <EmptyState title="Appearance" message="Vaulta follows your phone’s light or dark theme." />
      {__DEV__ && (
        <>
          <AppButton label="Preview lock" onPress={() => preview('locked')} />
          <AppButton label="Exit preview" onPress={() => preview('signedOut')} />
        </>
      )}
    </BottomSheet>
  );
}
