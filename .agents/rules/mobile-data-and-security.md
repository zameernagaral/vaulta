---
trigger: model_decision
description: "Apply ONLY in React Native / Expo mobile app repos (`app.json`, `eas.json`) during /data, /native, /feature, /harden, or when modifying SQLite schemas, Supabase/Firebase queries, auth tokens, or .env configs."
---
# Zero-Mock, Local-First & APK Security Gate
-NEVER hardcode fake items, stats, or mock logins in production screens. All app data must live in real `expo-sqlite` (Track 1) or real Cloud DB with RLS (Track 2/3).
-Store auth tokens and sensitive user keys ONLY in `expo-secure-store` (Android Keystore)—NEVER in `AsyncStorage` or plaintext files.
-Validate `EXPO_PUBLIC_*` env vars at boot (Zod) and fail loudly on dummy values (`changeme`, `your-`, `example`, blank). NEVER put private API keys or service-role secrets in `EXPO_PUBLIC_*`—anything inside an APK can be decompiled and extracted.
-For SQLite: use versioned schema migrations, foreign keys (`PRAGMA foreign_keys = ON`), indexes on filter/sort columns, and a working JSON Export/Import backup flow. For Cloud DB: enforce RLS, cursor pagination, and graceful offline handling.