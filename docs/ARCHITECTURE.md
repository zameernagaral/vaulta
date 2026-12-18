# Vaulta — Technical Architecture

## Stack & Commands (Track 2: Cloud-Synced Personal Mobile App)

| Layer | Choice |
|---|---|
| **Framework** | Expo SDK (Managed) + Expo Router + TypeScript (strict) |
| **Styling & Motion** | `StyleSheet` / NativeWind + `react-native-reanimated` + `react-native-gesture-handler` |
| **Charts & 3D** | `react-native-gifted-charts` (SVG) + Reanimated 3D `perspective`/`rotateX`/`rotateY` + `expo-sensors` gyroscope + lightweight Lottie coin-drop micro-animation |
| **Auth & Database** | Firebase Spark Plan (`₹0`) — Firebase Auth (Email/Password) + Cloud Firestore with offline persistence enabled |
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
  Store["Local Offline Cache (Firestore Persistence + expo-secure-store)"]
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
- **Zero private secrets in APK:** Only `EXPO_PUBLIC_FIREBASE_*` client keys validated via Zod at startup (fail loudly if missing).
- **Firestore Rules:** `match /users/{userId}/{document=**} { allow read, write: if request.auth != null && request.auth.uid == userId; }` — default deny everywhere else.
- **Spark Quota Protection:** Cache monthly aggregates in client state; query transactions bounded by `monthKey` (`YYYY-MM`) index; avoid unbounded collection listeners.

## Firestore Data Model (All under `/users/{uid}/`)

| Collection | Key Fields & Indexes | Notes |
|---|---|---|
| `profile/settings` | `currency` (`INR`), `theme`, `biometricLock`, `dailyReminderTime`, `streakCount`, `lastLogDate`, `seededAt` | Single doc; triggers first-login seeding if absent |
| `accounts/{id}` | `name`, `type`, `openingBalance`, `balance`, `accentTheme`, `sortOrder`, `isArchived`, `deletedAt`, `updatedAt` | Soft delete/archive preserves ledger integrity |
| `categories/{id}` | `name`, `kind` (`expense`\|`income`), `icon`, `color`, `usageCount`, `isSystem`, `deletedAt` | Sorted by `usageCount desc` for Hick's Law top-6 |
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
