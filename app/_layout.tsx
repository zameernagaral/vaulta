import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { EmptyState, ErrorBoundary, ScreenShell } from '../src/components/kit';
import { config } from '../src/services/env';
import { AccessContext, type Access } from '../src/services/navigation';
import { useColors } from '../src/theme/tokens';

export default function Root() {
  const c = useColors();
  const [access, setAccess] = useState<Access>('signedOut');
  if (!config.success && (!__DEV__ || access === 'signedOut')) {
    const names = new Set(config.error.issues.map((issue) => issue.path.join('.')));
    return (
      <ScreenShell>
        <ScrollView>
          <EmptyState
            title="Firebase configuration required"
            message={[
              'Fill in these fields in .env or .env.local and restart Expo.',
              ...names,
              ...(__DEV__ ? ['Preview only. Sign-in and saving are unavailable.'] : []),
            ].join('\n')}
            action={__DEV__ ? { label: 'Preview shell', onPress: () => setAccess('active') } : undefined}
          />
        </ScrollView>
      </ScreenShell>
    );
  }
  const destination = access === 'signedOut' ? '(auth)' : access === 'locked' ? 'lock' : '(tabs)';
  return (
    <ErrorBoundary>
      <AccessContext.Provider
        value={{
          access,
          preview: (next) => {
            if (__DEV__) setAccess(next);
          },
        }}
      >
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
    </ErrorBoundary>
  );
}
