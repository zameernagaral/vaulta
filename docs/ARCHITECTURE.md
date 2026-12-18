# Vaulta — Technical Architecture

## Stack & Commands (Track 2: Cloud-Synced Personal Mobile App)

| Layer | Choice |
|---|---|
| **Framework** | Expo SDK (Managed) + Expo Router + TypeScript (strict) |
| **Styling & Motion** | `StyleSheet` / NativeWind + `react-native-reanimated` + `react-native-gesture-handler` |
| **Charts & 3D** | `react-native-svg` and native bars, Reanimated `perspective`/`rotateX`/`rotateY`, `expo-sensors` gyroscope and Reanimated coin landing |
| **Auth & Database** | Firebase Spark Plan (`₹0`) — Firebase Auth (Email/Password) + Cloud Firestore with a per-user SQLite cache and pending write queue |
| **Native APIs** | `expo-secure-store`, `expo-haptics`, `expo-sensors`, `expo-notifications`, `expo-local-authentication`, `expo-sharing`, `expo-file-system` |
| **Validation & Monitoring** | `zod` (strict `EXPO_PUBLIC_*` env & form validation), optional `@sentry/react-native` gated by `EXPO_PUBLIC_SENTRY_DSN` |
| **Build & Release** | EAS Build (`preview` profile -> local `.apk` sideload, `₹0`) |

- `DEV_CMD`: `npx expo start --dev-client` (or `npx expo start --android`)
- `TEST_CMD`: `npm test` (Jest / Vitest unit tests for parser, Safe-to-Spend math, budgets, Firestore rules)
- `TYPECHECK_CMD`: `npx tsc --noEmit`
- `LINT_CMD`: `npx expo lint`
- `BUILD_CMD`: `eas build --platform android --profile preview`

## System & Data-Flow Diagram

```mermaid
flowchart LR
  UI["Vaulta Android App (Expo Router + Reanimated 3D)"]
  Store["Local Offline Cache (SQLite ledger + expo-secure-store session)"]
  Auth["Firebase Auth (Email/Password)"]
  DB["Cloud Firestore (/users/{uid}/**)"]
  Rules["Firestore Security Rules (uid == request.auth.uid)"]
  Device["Native APIs (Haptics, Gyroscope, Biometrics, Local Notifs, CSV/JSON Share)"]

  UI <--> Device
  UI --> Auth
  Auth -->|ID Token| Store
  UI <--> Store
  Store <-->|Auto-Sync when Online| Rules
  Rules <--> DB
```

## Security & Quota Guardrails (`₹0` Spark Plan)
- **Public configuration** — Expo checks supplied values before bundling. Zod requires six Firebase web fields at startup. An optional public `EXPO_PUBLIC_SENTRY_DSN` enables filtered JavaScript error reports. Never supply private credentials.
- **Firestore Rules:** `match /users/{userId}/{document=**} { allow read, write: if request.auth != null && request.auth.uid == userId; }` — default deny everywhere else.
- **Spark Quota Protection:** Cache monthly aggregates in client state; query transactions bounded by `monthKey` (`YYYY-MM`) index; avoid unbounded collection listeners.

## Firestore Data Model (All under `/users/{uid}/`)

| Collection | Key Fields & Indexes | Notes |
|---|---|---|
| `profile/settings` | `currency` (`INR`), `theme`, `biometricLock`, `dailyReminderTime`, `streakCount`, `lastLogDate`, `seededAt` | Single doc; triggers first-login seeding if absent |
| `accounts/{id}` | `name`, `type`, `openingBalance`, `balance`, `accentTheme`, `sortOrder`, `isArchived`, `deletedAt`, `updatedAt` | Soft delete/archive preserves ledger integrity |
| `categories/{id}` | `name`, `kind` (`expense`\|`income`), `icon`, `color`, `usageCount`, `isSystem`, `deletedAt` | Optional `redirect` resolves reassigned categories across months. Sorted by effective usage for the top six |
| `transactions/{id}` | `type` (`expense`\|`income`\|`transfer`), `amountPaise`, `accountId`, `toAccountId?`, `categoryId?`, `note`, `occurredAt`, `monthKey` (`YYYY-MM`), `recurringId?`, `deletedAt` | Composite index: `(monthKey, occurredAt desc)` & `(accountId, occurredAt desc)`. Money stored in integer paise (`₹1 = 100`) to avoid float drift |
| `budgets/{monthKey_categoryId}` | `monthKey`, `categoryId`, `limitPaise`, `updatedAt` | Unique composite doc ID; supports 1-tap copy from previous month |
| `recurring/{id}` | `title`, `type`, `amountPaise`, `accountId`, `categoryId`, `dayOfMonth`, `lastPaidMonth`, `isActive` | Drives local reminder scheduling & 1-tap Mark Paid |
| `goals/{id}` | `title`, `targetPaise`, `savedPaise`, `targetDate?`, `color`, `icon`, `updatedAt` | Drives Savings Goals progress jars |

## Data Service Contract (Typed Repository Layer)
- `authRepo`: `signIn`, `signUp`, `signOut`, `resetPassword`, `deleteAccountAndData`
- `accountRepo`: `subscribeAccounts`, `createAccount`, `updateAccount`, `archiveAccount`, `seedDefaultAccounts`
- `txRepo`: `subscribeMonthTransactions`, `createTransaction` (atomic batch updating account balance + category `usageCount` + streak), `updateTransaction`, `softDeleteTransaction`
- `budgetRepo`: `subscribeMonthBudgets`, `upsertBudget`, `copyPreviousMonthBudgets`
- `recurringRepo` / `goalRepo` / `categoryRepo`: CRUD + `markRecurringPaid`, `reassignCategoryAndDelete`
- `exportService`: `exportTransactionsCsv`, `exportFullBackupJson` -> `expo-sharing`

## Firebase setup and verification

1. Enable Email/Password in Firebase Authentication and create the default Cloud Firestore database. Register a Web app for the JavaScript SDK.
2. Fill the six fields in the ignored `.env` from the Web app configuration using `.env.example` as the template. Never add service account JSON or private credentials. The app rejects empty and dummy fields on startup.
3. Verify the target project and review existing rules before publishing. Sign in with `npx firebase login`, then run `npx firebase deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID` for that project. Wait for indexes to finish building.
4. Run `npx expo start --clear` and open Expo Go. Sign up online once to seed seven accounts and seventeen categories. Try `180 snacks upi lite` offline, reopen the app, then reconnect and verify one entry.
5. Run `npm test` and `npx tsc --noEmit`. Run `npm run test:rules` with Java installed for isolated Auth and Firestore tests against demo-vaulta. No live credentials are required for tests.

### Sync and deletion

- Auth uses SecureStore persistence. SQLite holds ledger data and pending changes scoped by UID. Signing out preserves pending changes. Only the authenticated UID can read its ledger through the app.
- Cache version 1 stores a month of records per loaded month plus shared catalogs. The client reads pages of 50 with document ID as the tie-breaker. Synchronization runs on sign-in, reconnect, foreground, save or Retry. A revision conflict retains local edits and stops the queue for reconciliation.
- Settings → Delete account requires a connection, current password and confirmation. The client locks Firestore writes, deletes all eight non-profile collections in batches of 100, removes profile/settings and the lock, clears this device’s cache, then deletes the Firebase Auth user. These services cannot commit atomically. Retry interrupted deletion in Settings. Other offline devices cannot be remotely cleared by this client.


## Mobile behavior

- The five tabs share a selected month. Analysis excludes transfers from spending and income. Account Analysis shows net movement including both sides of transfers. Spending Leaks ranks the three largest expense categories.
- Device lock is a local SecureStore preference. Android handles verification and device credential fallback. Local bill reminders are opt-in per device. Sign-out clears scheduled reminders.
- A recurring payment updates the bill and its deterministic monthly transaction together. Category deletion keeps a redirect so cached history and limits can be grouped under the replacement. JSON preserves the original IDs and redirects.
- Export requires a connection and a drained write queue. CSV contains non-deleted transactions in paise. JSON includes all months and all nine ledger collections, including IOUs and impulses. Neither includes Firebase session credentials.
