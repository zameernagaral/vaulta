# Vaulta — User Flows & Acceptance Criteria

## Auth & Screen Routing Matrix (Single-User Personal App)

| State / Route | Accessible Screens | Guard / Redirect Behavior |
|---|---|---|
| **Unauthenticated** | `/(auth)/login`, `/(auth)/signup`, `/(auth)/reset` | Any attempt to open `/(tabs)/*` redirects to `/(auth)/login`. |
| **Authenticated + Biometric Lock On** | Lock overlay (`expo-local-authentication`) | Prompts fingerprint/face unlock on cold start/resume; falls back to PIN/password. |
| **Authenticated (Active)** | `/(tabs)/records`, `/(tabs)/analysis`, `/(tabs)/budgets`, `/(tabs)/accounts`, `/(tabs)/categories` + Modal Sheets (`/quick-add`, `/search`, `/recurring-goals`, `/settings`) | First login seeds default 7 accounts & starter categories once (`profile/settings.seededAt`). |

## Core User Journeys

1. **<4-Second Expense Log (Peak-End + Hick's + Fitts's Law)**
   - Tap thumb-zone `+` FAB -> Quick Entry sheet opens with last-used account pre-selected and top 6 categories visible.
   - Option A (Smart Input): Type/dictate `"180 snacks upi lite"` -> offline parser highlights `₹180`, `Snacks`, `UPI Lite` -> tap Save.
   - Option B (Keypad): Tap `180` on haptic keypad -> tap `Snacks` -> tap Save.
   - Result: Haptic pulse + 3D coin-drop animation -> sheet closes -> balance, Safe-to-Spend pill, and budget ring update instantly (works offline, syncs when online).
2. **Account-to-Account Transfer**
   - From Accounts tab (3D wallet card) or Quick Entry -> switch to `Transfer` -> pick `From` (e.g., Savings) and `To` (e.g., UPI Lite) -> enter amount -> Save atomically updates both balances without inflating Expense/Income totals.
3. **Monthly Budget Setup & Threshold Warning**
   - Open Budgets tab -> tap **"Copy budgets from previous month"** (or set per category).
   - When logging pushes a category past **80%**, progress bar shifts to amber; crossing **100%** triggers coral alert + distinct double-haptic feedback.
4. **Recurring Bill Payment**
   - Local notification reminds on due date -> open Recurring & Bills drawer -> tap **"Mark Paid"** -> logs transaction automatically and marks bill paid for `monthKey`.
5. **Analysis & Backup Export**
   - Switch between 5 Analysis views + inspect **"Top 3 Spending Leaks"** -> open Settings -> tap **Export CSV** or **Export JSON** -> Android share sheet opens via `expo-sharing`.

## Acceptance Criteria (Definition of Done per Slice)

- **Slice 1 (Records & Quick-Add):** Offline parser accurately parses amount + category + account + note across unit test cases; Safe-to-Spend equals `max(0, (monthlyBudget - monthlySpent) / remainingDays)`; swipe-to-edit/delete works smoothly; offline create/edit/delete persists across app restart and syncs online.
- **Slice 2 (3D Accounts Wallet):** 7 default accounts seeded once on first login; 3D gyroscope tilt runs smoothly at 60fps with graceful fallback if gyroscope is unavailable; transfers adjust both accounts atomically and never count as expense/income.
- **Slice 3 (Budgets, Recurring & Goals):** Copy-from-previous-month duplicates limits cleanly; 80% amber and 100% coral + double-haptic trigger accurately; 1-tap Mark Paid prevents double-logging in the same month; Goal jars animate smoothly on contribution.
- **Slice 4 (Categories & Streaks):** Custom Expense/Income categories CRUD works; deleting a category with transactions requires selecting a reassignment target; streak badge updates accurately on daily log.
- **Slice 5 (Analysis & Export):** All 5 views render real Firestore data with zero hardcoded values; Top 3 Spending Leaks ranks top non-essential/highest-spend categories accurately; CSV & JSON export produce valid files shareable via Android share sheet.
