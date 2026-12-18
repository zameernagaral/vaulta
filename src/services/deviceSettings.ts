import { Alert, Linking } from 'react-native';

export function showDeviceSettings(message: string) {
  Alert.alert('Android settings', message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Open app settings',
      onPress: async () => {
        try {
          await Linking.openSettings();
        } catch {
          Alert.alert(
            'Open Settings manually',
            'Go to Settings → Apps and select Vaulta or Expo Go.',
          );
        }
      },
    },
  ]);
}

export function lockHelp() {
  showDeviceSettings(
    'Vaulta could not verify your identity. Check app access, then make sure a screen lock is set up under Android Settings → Security. Try again when ready.',
  );
}
