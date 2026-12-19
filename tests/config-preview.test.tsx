import { render } from '@testing-library/react-native';
import Root, { assertPublicConfig } from '../app/_layout';

jest.mock('../src/services/session', () => ({ useFirebaseSession: jest.fn() }));
jest.mock('../src/services/env', () => {
  const { publicEnv } = jest.requireActual('../src/services/env');
  return { config: publicEnv.safeParse({ EXPO_PUBLIC_FIREBASE_API_KEY: '' }) };
});

test('invalid Firebase config fails loudly before navigation and is caught by ErrorBoundary', async () => {
  expect(() => assertPublicConfig()).toThrow(
    /Firebase configuration required.*EXPO_PUBLIC_FIREBASE_API_KEY/s,
  );
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const view = await render(<Root />);
    expect(view.getByText('Couldn’t open Vaulta')).toBeTruthy();
  } finally {
    spy.mockRestore();
  }
});
