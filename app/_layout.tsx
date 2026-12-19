import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { router, Stack, usePathname, useRootNavigationState } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Skeleton } from '../src/components/ui';
import { useFirebaseSession } from '../src/services/session';

import { ErrorBoundary, ScreenShell } from '../src/components/kit';
import { config } from '../src/services/env';
import { initMonitoring } from '../src/services/monitoring';
import { AccessContext, useSession } from '../src/services/navigation';
import { buildShortcutRoute, parseShortcutUrl } from '../src/services/shortcuts';
import { extractSharedSnippetFromUrl } from '../src/services/upi';
import { useColors } from '../src/theme/tokens';

if (config.success) initMonitoring(config.data?.EXPO_PUBLIC_SENTRY_DSN);

export function assertPublicConfig() {
  if (!config.success) {
    const fields = new Set(config.error.issues.map((issue) => issue.path.join('.')));
    throw new Error(
      ['Firebase configuration required. Fill .env and restart Expo.', ...fields].join('\n'),
    );
  }
}

function ConfigGate() {
  assertPublicConfig();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SessionRoutes />
    </GestureHandlerRootView>
  );
}

export default function Root() {
  return (
    <ErrorBoundary>
      <ConfigGate />
    </ErrorBoundary>
  );
}

function SessionRoutes() {
  const session = useFirebaseSession();
  const navReady = !!useRootNavigationState()?.key;
  const pathname = usePathname();
  const response = Notifications.useLastNotificationResponse();
  const incomingUrl = Linking.useURL();
  const handledUrl = useRef<string | null>(null);
  useEffect(() => {
    const data = response?.notification?.request?.content?.data;
    if (!navReady || session?.access !== 'active' || data?.uid !== session.ledger?.cache.uid) return;
    const target =
      data?.screen === 'bills'
        ? '/recurring-goals'
        : data?.screen === 'impulse-vault'
          ? '/impulse-vault'
          : data?.screen === 'money-wrapped'
            ? '/money-wrapped'
            : data?.screen === 'quick-add'
              ? { pathname: '/quick-add' as const, params: { source: 'checkin' } }
              : null;
    if (!target) return;
    const timer = setTimeout(() => {
      Notifications.clearLastNotificationResponse();
      router.push(target);
    }, 0);
    return () => clearTimeout(timer);
  }, [navReady, response, session?.access, session?.ledger]);
  useEffect(() => {
    if (!navReady || session?.access !== 'active' || !incomingUrl || handledUrl.current === incomingUrl) return;
    const shortcut = parseShortcutUrl(incomingUrl);
    if (shortcut) {
      handledUrl.current = incomingUrl;
      if (pathname === '/quick-add') return;
      const timer = setTimeout(() => {
        router.push(buildShortcutRoute(shortcut.type));
      }, 0);
      return () => clearTimeout(timer);
    }
    const snippet = extractSharedSnippetFromUrl(incomingUrl);
    if (!snippet) return;
    handledUrl.current = incomingUrl;
    router.push({ pathname: '/upi-quick-fill', params: { text: snippet } });
  }, [navReady, incomingUrl, pathname, session?.access]);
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
        <Stack.Screen
          name="money-wrapped"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            contentStyle: { backgroundColor: c.canvas },
          }}
        />
        {['quick-add', 'app-shortcuts', 'upi-quick-fill', 'cashback-link', 'impulse-vault', 'burn-rate', 'no-spend-heatmap', 'daily-checkin', 'liquid-jars', 'editor', 'search', 'recurring-goals', 'ious', 'settings', 'export', 'privacy', 'tags', 'sync-inspector', 'rollover', 'trends', 'import', 'account-ledger'].map((name) => (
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
