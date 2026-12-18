# Vaulta — Product Requirements Document (PRD)

**Summary:** Vaulta is a tactile 3D-inspired personal Android expense manager in INR (`₹`), modeled on MyMoney's full feature set and powered by Firebase (Auth + offline-first Firestore) with behavioral-finance UX.

| Field | Value |
|---|---|
| **Status / Audience** | Personal (single-user private Android app, `₹` INR) |
| **Release Path** | Path A: Personal `.apk` sideload via EAS `preview` profile (`₹0`, no Play Store) |
| **Primary Action** | Log an expense, income, or transfer in `<4s` (smart text or haptic keypad) and immediately view Safe-to-Spend Today, live balances, and budget health |
| **Success Criteria** | Replaces MyMoney completely with offline-first cloud sync, smarter spending psychology, and a 60fps tactile 3D dark-first UI |

## Feature Slices (5 Core Slices)

1. **Records, Smart Quick-Add & Safe-to-Spend**
   - Month switcher (`< Month YYYY >`), Expense / Income / Total KPI bar, and **Safe-to-Spend Today** pill (`remaining monthly budget ÷ days left`).
   - Date-grouped feed (`Today`, `Yesterday`, date headers) with search + multi-filter (account, category, type, date range) and spring swipe-to-edit/delete.
   - Thumb-zone Quick Entry bottom sheet (Expense / Income / Transfer): offline **Smart Natural-Language parser** (e.g., `"180 snacks upi lite"`), top 6 most-used categories first + auto-selected last account, and haptic calculator keypad with coin-drop save feedback.
2. **3D Accounts Wallet & Transfers**
   - Header showing All Accounts net balance, Expense So Far, and Income So Far (`tabular-nums`).
   - Interactive 3D gyroscope-tilting metallic/glass account cards seeded on first login (**Cash, Savings, UPI Lite, Amazon Pay, Payzapp Wallet, Indian Bank EF, Investment**) with live balances, quick transfers, and Add/Edit/Archive.
3. **Budgets, Recurring Bills & Savings Goals**
   - Monthly Budgets tab: Total Budget vs. Spent, animated progress rings/bars with **80% amber** and **100% coral + double-haptic** alerts, 1-tap **"Copy budgets from previous month"**, and Set Budget for unbudgeted categories.
   - Compact **Recurring & Bills** section (due-date local reminders + 1-tap "Mark Paid") and **Savings Goals** progress jars (e.g., Emergency Fund, Gadget Fund).
4. **Categories Management & Weekly Streaks**
   - Split Expense & Income category lists with 3D-styled icons; Add/Edit/Delete custom categories with safe transaction reassignment on delete.
   - Subtle **Under-Budget / Logging Streak** badge in Records/Settings header for positive habit reinforcement.
5. **Analysis Dashboard & Backup Export**
   - 5 analysis views: **Expense Overview** (donut + breakdown), **Income Overview**, **Expense Flow**, **Income Flow**, and **Account Analysis**, plus a **"Top 3 Spending Leaks"** auto-insight card.
   - 1-tap **CSV / JSON Export** in Settings via `expo-sharing`.

## Out of Scope (v1)
- Multi-user shared wallets or social features
- Bank SMS scraping or Open Banking integrations
- Play Store billing, subscriptions, or ads
- Multi-currency FX conversion
- Paid Firebase Storage image/receipt uploads

## Privacy, Security & Compliance Scope (Personal App)
- **Single-user data isolation:** Firestore Security Rules strictly enforce `request.auth.uid == uid` on `/users/{uid}/**`.
- **On-device security:** Auth tokens stored in `expo-secure-store`; optional biometric lock (`expo-local-authentication`).
- **Transparency & Control:** In-app **Privacy & Data Notice**, local notification opt-in, 1-tap full **Export (CSV/JSON)**, and self-serve **Delete Account & Wipe All Data** inside Settings. No third-party ad SDKs or trackers.
