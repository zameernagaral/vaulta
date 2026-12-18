import { Stack } from 'expo-router';
import { useColors } from '../../src/theme/tokens';

export const unstable_settings = { anchor: 'login' };

export default function AuthStack() {
  const c = useColors();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.canvas } }} />
  );
}
