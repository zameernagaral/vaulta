import { displayMoney, isDiscreet, setDiscreet, toggleDiscreet } from '../src/services/discreet';

jest.mock('expo-secure-store', () => ({
  getItem: jest.fn(() => null),
  setItemAsync: jest.fn(async () => {}),
}));

afterEach(() => {
  setDiscreet(false);
});

test('Discreet Mode masks rupee amounts and toggles cleanly', () => {
  expect(isDiscreet()).toBe(false);
  expect(displayMoney(125000)).toBe('₹1,250');

  expect(toggleDiscreet()).toBe(true);
  expect(isDiscreet()).toBe(true);
  expect(displayMoney(125000)).toBe('₹••••');

  expect(toggleDiscreet()).toBe(false);
  expect(displayMoney(125000)).toBe('₹1,250');
});
