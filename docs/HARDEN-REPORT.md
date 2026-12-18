# Vaulta hardening · 19 December 2026

**Source and Android export reviewed. Signed package and Play clearance pending.** Scope was the working tree based on `1f15934`. No deployment or production data changes. No unresolved Critical or High findings in the material inspected.

## A · Security and release

- **High, fixed.** Expo accepted a password-bearing DSN until after bundling. `app.config.js` now checks supplied public names and values against the shared Zod schema, restricts Expo’s project root to this directory and reports only invalid field names. Startup still requires all six Firebase fields.
- **Secrets.** `gitleaks detect` found no history leaks. Disk and decoded Hermes scans each flagged the same [public Firebase web key](https://firebase.google.com/docs/projects/api-keys). All six fields matched the registered web app and the key has API restrictions. No private key, service role or hardcoded auth token was identified. Semgrep ran 110 rules across 125 files with zero findings or parse errors.
- **Auth and storage.** Firebase persistence uses SecureStore only. UID-scoped SQLite contains ledger and pending writes in plaintext within app storage. Sign-out preserves pending edits. Enabled foreign keys and disabled Android backups. Tested v0 → v1, rollback, retry, reopen, isolation, wipe and refusal of newer schemas.
- **Access and deletion.** Deployed default Firestore rules matched the checkout. Emulator tests denied cross-user and anonymous access, rejected stale deletion authorization and wrong passwords, and verified multi-batch removal across nine collections plus Auth deletion. UI tests covered password entry and confirmation. Deletion across services is non-atomic and may require retry.
- **Privacy.** Removed purchase titles from new lock-screen reminders. Updated clipboard and diagnostic disclosures. Sentry loads only with a public DSN. JS reports exclude messages, URLs, user data and breadcrumbs. Native capture is disabled to keep the filter effective. No DSN or live delivery test in this run.
- **Android.** Temporary prebuild confirmed [API 36](https://support.google.com/googleplay/android-developer/answer/11926878), local version code 1 for the first build and manifest removal directives for unused activity, Wi-Fi, SMS, storage, camera, audio, location, overlay, exact alarm, ad ID and push permissions. EAS preview builds APK and production builds AAB. Increment the code for subsequent releases.

## B · Stability and performance

- `npx expo-doctor` passed 20/20. `npx tsc --noEmit` passed. `npm test` passed 206/206 in 33 suites. `npm run test:rules` passed 6/6.
- Both FlatLists use stable IDs and memoized rows. Search now filters a snapshot without reading SQLite on every keystroke. No runtime image fetches to cache. Local launcher and splash PNGs are 1024 × 1024. Reviewed Router splash handoff, session skeleton, subscriptions, timers and gyro cleanup. No device profiling performed.
- `npm audit --omit=dev` reported 25 Moderate findings and zero High or Critical. Temporary Expo ESLint defaults reported 194 errors on both HEAD and the working tree, matching by file and rule. The repository has no configured lint script. Metro warned about Sentry’s optional Expo Router lookup but completed the export.

## Remaining release checks

The inspected Hermes SHA-256 was `89c3b736abf3045f4047576e202e90f0c134277d9829a0a0069321d8fbdfa593`. No signed APK/AAB or local Android SDK was available. During `/deploy`, verify the six public fields in EAS, scan the unpacked signed artifact including native resources and bytecode, check signing and merged permissions, then test cold start, offline upgrade, device lock and disposable-account deletion on Android.

The personal APK remains the PRD release path. For Play, the hosted privacy policy, web deletion request and submitted Data Safety form are outstanding. [Store review worksheet](STORE_LISTING.md) records the gaps.
