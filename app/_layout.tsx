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
      <SessionRoutes />
    </ErrorBoundary>
  );
}

function SessionRoutes() {
  const c = useColors();
  const session = useFirebaseSession();
  if (!session) return <ScreenShell />;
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
          {['quick-add', 'search', 'recurring-goals', 'settings'].map((name) => (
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
