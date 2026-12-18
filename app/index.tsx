import { Redirect } from 'expo-router';

import { useSession } from '../src/services/navigation';

export default function Index() {
  const { access } = useSession();
  return (
    <Redirect
      href={
        access === 'active' ? '/(tabs)/records' : access === 'locked' ? '/lock' : '/(auth)/login'
      }
    />
  );
}
