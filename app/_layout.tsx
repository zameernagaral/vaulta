import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { router } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Skeleton } from '../src/components/ui';
import { Stack } from 'expo-router';
import { useFirebaseSession } from '../src/services/session';

import { ErrorBoundary, ScreenShell } from '../src/components/kit';
import { config } from '../src/services/env';
import { AccessContext } from '../src/services/navigation';
import { useColors } from '../src/theme/tokens';

export default function Root() {
  if (!config.success) {
    const fields = new Set(config.error.issues.map((issue) => issue.path.join('.')));
    throw new Error(
      ['Firebase configuration required. Fill .env and restart Expo.', ...fields].join('\n'),
    );
  }
  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SessionRoutes />
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

function SessionRoutes() {
  const c = useColors();
  const session = useFirebaseSession();
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const data = response?.notification?.request?.content?.data;
    if (
      session?.access === 'active' &&
      data?.screen === 'bills' &&
      data.uid === session.ledger?.cache.uid
    ) {
      Notifications.clearLastNotificationResponse();
      router.push('/recurring-goals');
    }
  }, [response, session?.access, session?.ledger]);
  if (!session)
    return (
      <ScreenShell>
        <Skeleton />
      </ScreenShell>
    );
  const { access } = session;
  const destination = access === 'signedOut' ? '(auth)' : access === 'locked' ? 'lock' : '(tabs)';
  return (
    <AccessContext.Provider value={session}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.canvas } }}>
        <Stack.Screen name="index" />
        <Stack.Protected redirectTo={destination} guard={access === 'signedOut'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected redirectTo={destination} guard={access === 'locked'}>
          <Stack.Screen name="lock" />
        </Stack.Protected>
        <Stack.Protected redirectTo={destination} guard={access === 'active'}>
          <Stack.Screen name="(tabs)" />
          {['quick-add', 'editor', 'search', 'recurring-goals', 'settings'].map((name) => (
            <Stack.Screen
              key={name}
              name={name}
              options={{
                presentation: 'transparentModal',
                animation: 'slide_from_bottom',
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
          ))}
        </Stack.Protected>
      </Stack>
    </AccessContext.Provider>
  );
}
