# Vaulta — Build Checklist (v19)

- [x] **Step 1 — `/plan`**: Pre-code PRD, Architecture (Mermaid + Firestore model), User Flows, Seed Content, Refs, Git `main` + `dev`.
- [x] **Step 2 — `/design`**: Approved Brushed Gold visual identity (`docs/DESIGN.md`), 5-tab mobile shell spec, 3D card & Quick-Add craft, `docs/design/mql.json`.
- [x] **Step 3 — `/scaffold`**: Expo Router + TypeScript repo, strict Zod `EXPO_PUBLIC_*` env validation, 5-tab AppShell, two-layer tactile UI kit, test harness.
- [x] **Step 4 — `/data` (Firebase backend)**: Firebase Auth (`expo-secure-store`) + offline-first Firestore repos, strict `firestore.rules`, first-login seeding, expense parser, Safe-to-Spend & budget math, offline cache, deletion, Jest and emulator tests. Live Firestore rules and indexes verified.
- [x] **Step 5 — `/build-ui`**: Zero-mock dynamic 5 tabs + Quick-Add bottom sheet (Smart Input + haptic keypad + coin-drop), 3D gyroscope cards, Recurring & Goals, Analysis charts, Settings + CSV/JSON export. Android Expo Go Gate 1 confirmed Records and Quick Entry open after the Auth reload fix. Visual and tactile audit pending in Step 8.
- [x] **`/native`** — Android bill reminders and permission recovery, device lock, sharing, protected links, themed launcher and splash, synced theme, privacy policy, version and account deletion. Expo Doctor 20/20, TypeScript clean, Jest 36/36 and temporary Android prebuild passed. Verify on a physical device with the preview APK.
- [SKIPPED - single-user personal Android app; in-app Settings covers preferences, export & data deletion] **Step 6 — `/admin`**: Control Plane.
- [SKIPPED - all 5 core slices planned in v1; run /feature later for v1.1 additions] **Step 7 — `/feature`**: Optional extra vertical slice.
- [ ] **Step 8 — `/critique`**: Single-pass Art Director visual polish, Anti-AI-Slop & Copy Humanizer check, 60fps 3D/haptic craft & behavioral UX audit.
- [ ] **Step 9 — `/harden`**: Firestore Security Rules audit, secret/env scan, offline resilience & edge-case tests, optional Sentry hook, `docs/HARDEN-REPORT.md`.
- [ ] **Step 10 — `/deploy`**: Human-driven EAS `preview` `.apk` build & Android sideload release guide (`₹0`, one step at a time).
