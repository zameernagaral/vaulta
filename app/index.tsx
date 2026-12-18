import { Redirect } from 'expo-router';
import { useContext } from 'react';
import { AccessContext } from '../src/services/navigation';

export default function Index() {
  const { access } = useContext(AccessContext);
  return (
    <Redirect
      href={
        access === 'active' ? '/(tabs)/records' : access === 'locked' ? '/lock' : '/(auth)/login'
      }
    />
  );
}
