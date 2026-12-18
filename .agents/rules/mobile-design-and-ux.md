---
trigger: model_decision
description: "Apply ONLY in React Native / Expo mobile app repos (`app.json`, `eas.json`) during /design, /build-ui, /critique, /tweak, or when creating mobile screens, gestures, animations, and app copy."
---
# Anti-AI-Slop Mobile Craft Law
-Use ONE consistent Expo Router navigation shell (Bottom Tabs + Native Stack) wrapped in `<ScreenShell>` (SafeAreaView, StatusBar, KeyboardAvoidingView). NEVER port web-style top navbars or cramped 3-column desktop grids to mobile.
-Respect thumb-zone ergonomics: primary actions sit in the lower third (bottom bar, FAB, or bottom sheet). Every pressable control must be >=48x48dp with subtle haptic feedback (`expo-haptics`) on key state changes.
-Use `react-native-reanimated` (UI-thread GPU animations) and `FlashList`/`FlatList` with memoized rows for smooth 60fps scrolling. Handle keyboard overlap and dynamic font scaling without clipping text.
-HUMAN COPY ONLY: Short, scannable labels (1–3 words for tabs/buttons). Zero AI-slop phrasing ("elevate", "seamless", "unlock", "revolutionize").