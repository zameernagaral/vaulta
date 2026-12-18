jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  useLastNotificationResponse: () => null,
  getAllScheduledNotificationsAsync: async () => [],
}));
// Native gesture bindings require a UI runtime. Exercise the accessible row actions in Jest.
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: require('react-native').View,
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => require('react-native').View);
