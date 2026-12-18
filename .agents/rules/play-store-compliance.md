---
trigger: model_decision
description: "Apply ONLY in React Native / Expo mobile app repos (`app.json`, `eas.json`) during /plan, /native, /harden, /release, or when adding Android permissions, accounts, analytics, or Play Store metadata."
---
# Google Play Policy & Privacy Gate
-Request ONLY Android permissions strictly required by a live feature (block unused default permissions via `android.blockedPermissions` in `app.json`).
-Target Android 16 (API 36) for new Play Store submissions and output signed `.aab` bundles (never `.apk`) for production tracks.
-If the app collects ANY user data or has accounts: provide a hosted Privacy Policy URL, an in-app Data/Account Deletion button, and an accurate Play Console Data Safety summary.
-Zero fake reviews, zero misleading screenshots, zero dark patterns, and zero hidden subscription traps.