import { act, render, screen } from '@testing-library/react-native';
import { CoinLanding } from '../src/components/CoinLanding';

const mockNavigation = { isFocused: jest.fn(() => true) };
const mockBack = jest.fn();
const mockPulse = jest.fn(async () => {});
let mockReduced = false;
const mockSpring = jest.fn(() => 1);
jest.mock('expo-router', () => ({
  useNavigation: () => mockNavigation,
  router: { canGoBack: () => true, back: () => mockBack() },
}));
jest.mock('expo-haptics', () => ({
  AndroidHaptics: { Confirm: 'confirm', Long_Press: 'long-press' },
  performAndroidHapticsAsync: () => mockPulse(),
}));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: () => void) => fn() }));
// Drive the UI-thread completion callback on Jest's clock.
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useReducedMotion: () => mockReduced,
  useSharedValue: (value: number) => require('react').useRef({ value }).current,
  useAnimatedStyle: (style: () => object) => style(),
  Easing: { in: (f: unknown) => f, out: (f: unknown) => f, inOut: (f: unknown) => f, quad: 0, cubic: 0, linear: 0 },
  withSequence: (...a: unknown[]) => a[a.length - 1],
  cancelAnimation: jest.fn(),
  withTiming: (end: number, config: { duration: number }, done?: (ok: boolean) => void) => {
    if (done) setTimeout(() => done(true), config.duration);
    return end;
  },
  withSpring: () => mockSpring(),
}));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockReduced = false;
});
afterEach(() => jest.useRealTimers());

test('contact springs the check once and sync does not restart the close timer', async () => {
  await render(<CoinLanding amount="₹180" offline overBudget={false} />);
  expect(screen.getByText('₹180')).toBeTruthy();
  expect(screen.getByText('Saved offline')).toBeTruthy();
  await act(() => jest.advanceTimersByTime(519));
  expect(mockPulse).not.toHaveBeenCalled();
  expect(mockSpring).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(1));
  expect(mockSpring).toHaveBeenCalledTimes(1);
  expect(mockPulse).toHaveBeenCalledTimes(1);
  await screen.rerender(<CoinLanding amount="₹180" offline={false} overBudget={false} />);
  await act(() => jest.advanceTimersByTime(899));
  expect(mockBack).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(1));
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(mockPulse).toHaveBeenCalledTimes(1);
});

test('crossing the budget gives two taps 90ms apart', async () => {
  await render(<CoinLanding amount="₹180" offline overBudget />);
  await act(() => jest.advanceTimersByTime(609));
  expect(mockPulse).toHaveBeenCalledTimes(1);
  await act(() => jest.advanceTimersByTime(1));
  expect(mockPulse).toHaveBeenCalledTimes(2);
});

test('reduced motion shows static confirmation and leaving cancels pending feedback', async () => {
  mockReduced = true;
  await render(<CoinLanding amount="₹180" offline={false} overBudget />);
  await act(() => jest.advanceTimersByTime(0));
  expect(screen.getByText('Saved')).toBeTruthy();
  expect(mockPulse).toHaveBeenCalledTimes(1);
  await screen.unmount();
  jest.advanceTimersByTime(900);
  expect(mockSpring).not.toHaveBeenCalled();
  expect(mockPulse).toHaveBeenCalledTimes(1);
  expect(mockBack).not.toHaveBeenCalled();
});
