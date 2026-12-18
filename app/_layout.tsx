import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Skeleton } from '../src/components/ui';
import { Stack } from 'expo-router';
import { useFirebaseSession } from '../src/services/session';

import { ErrorBoundary, ScreenShell } from '../src/components/kit';
import { config } from '../src/services/env';
import { AccessContext, useSession } from '../src/services/navigation';
import { extractSharedSnippetFromUrl } from '../src/services/upi';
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
  const session = useFirebaseSession();
  const response = Notifications.useLastNotificationResponse();
  const incomingUrl = Linking.useURL();
  const handledUrl = useRef<string | null>(null);
  useEffect(() => {
    const data = response?.notification?.request?.content?.data;
    if (session?.access !== 'active' || data?.uid !== session.ledger?.cache.uid) return;
    if (data?.screen === 'bills') {
      Notifications.clearLastNotificationResponse();
      router.push('/recurring-goals');
    } else if (data?.screen === 'impulse-vault') {
      Notifications.clearLastNotificationResponse();
      router.push('/impulse-vault');
    }
  }, [response, session?.access, session?.ledger]);
  useEffect(() => {
    if (session?.access !== 'active' || !incomingUrl || handledUrl.current === incomingUrl) return;
    const snippet = extractSharedSnippetFromUrl(incomingUrl);
    if (!snippet) return;
    handledUrl.current = incomingUrl;
    router.push({ pathname: '/upi-quick-fill', params: { text: snippet } });
  }, [incomingUrl, session?.access]);
  if (!session)
    return (
      <ScreenShell>
        <Skeleton />
      </ScreenShell>
    );
  return (
    <AccessContext.Provider value={session}>
      <SessionStack />
    </AccessContext.Provider>
  );
}

function SessionStack() {
  const c = useColors();
  const { access } = useSession();
  const destination = access === 'signedOut' ? '(auth)' : access === 'locked' ? 'lock' : '(tabs)';
  return (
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
        {['quick-add', 'upi-quick-fill', 'cashback-link', 'impulse-vault', 'burn-rate', 'no-spend-heatmap', 'editor', 'search', 'recurring-goals', 'ious', 'settings', 'privacy'].map((name) => (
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
  );
}
