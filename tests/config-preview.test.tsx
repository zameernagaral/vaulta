import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

jest.mock('../src/services/env', () => {
  const { publicEnv } = jest.requireActual('../src/services/env');
  return { config: publicEnv.safeParse({ EXPO_PUBLIC_FIREBASE_API_KEY: '' }) };
});

test('missing Firebase config keeps the warning and allows explicit development preview', async () => {
  await renderRouter('app');
  expect(await screen.findByText('Firebase configuration required')).toBeTruthy();
  expect(screen.queryByText('No entries')).toBeNull();
  await fireEvent.press(screen.getByText('Preview shell'));
  expect(await screen.findByText('No entries')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Settings'));
  await fireEvent.press(await screen.findByText('Exit preview'));
  expect(await screen.findByText('Firebase configuration required')).toBeTruthy();
});
