jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5, NONE: 2 },
  SchedulableTriggerInputTypes: { MONTHLY: 'monthly', DATE: 'date', DAILY: 'daily' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => ({ importance: 5 })),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  useLastNotificationResponse: () => null,
  clearLastNotificationResponse: jest.fn(),
  getAllScheduledNotificationsAsync: async () => [],
}));
// Native gesture bindings require a UI runtime. Exercise the accessible row actions in Jest.
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: require('react-native').View,
  usePanGesture: (config: unknown) => config,
  GestureHandlerRootView: require('react-native').View,
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => require('react-native').View);
jest.mock('expo-clipboard', () => ({
  getStringAsync: jest.fn(async () => ''),
  hasStringAsync: jest.fn(async () => false),
}));
