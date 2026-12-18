# Vaulta

Vaulta is an offline-first Android expense manager for tracking INR spending, budgets and account balances. After the first online sign-in and sync, you can record expenses offline and sync pending edits on reconnect.

## Stack

Expo SDK 58, React Native, Expo Router and TypeScript power the app. Firebase Authentication handles sign-in. SQLite caches the ledger per user, SecureStore persists the session, and Firestore stores synced records.

```mermaid
flowchart LR
  App[Vaulta on Android] --> Auth[Firebase Authentication]
  Auth --> Session[SecureStore session]
  App <--> Cache[SQLite ledger and pending edits]
  Cache <--> Sync[Ledger sync]
  Sync <--> Rules[Owner-scoped Firestore rules]
  Rules <--> Cloud[Cloud Firestore]
```

## Local setup

1. Use Node.js 24.11.1 and run `npm ci`.
2. Copy `.env.example` to `.env`. Fill the six Firebase web app fields for a project with Email/Password sign-in and Firestore enabled. Apply that project's owner-scoped rules and indexes as described in [Architecture](docs/ARCHITECTURE.md).
3. Run `npx expo start` and open the project on Android with a compatible Expo Go client. Sign in online once and wait for the ledger to load.
4. Run `npm run typecheck` and `npm test`. With Java installed, run `npm run test:rules` for isolated Auth and Firestore emulator tests.

For packaging, updates and recovery, see the [Android release guide](docs/RELEASE.md).
