# Vaulta — Seed Data, UI Copy & Privacy Notice

## Brand Voice & Microcopy (Direct, Calm, Zero Clichés)
- **App Name:** Vaulta
- **Login Tagline:** `Your private ledger, synced offline and on.`
- **Safe-to-Spend Pill:** `Safe today: ₹{amount}` | Over-budget state: `Over daily pace by ₹{amount}`
- **Quick-Add Smart Input Placeholder:** `Try "180 snacks upi lite" or "1200 petrol cash"`
- **Empty States:**
  - Records: `No entries for {Month}. Tap + to log your first expense or income.`
  - Budgets: `No budgets set for {Month}. Copy last month's limits or set your first category cap.`
  - Recurring: `No recurring bills yet. Add rent, recharge, or subscriptions for 1-tap logging.`
  - Goals: `No savings jars yet. Create a target for your Emergency or Gadget Fund.`
- **Streak Badge:** `{n}-day streak` (subtle muted gold pill; zero childish confetti or spam).

## First-Login Seeded Accounts (7 Accounts, INR `₹`)
Seeded once into `/users/{uid}/accounts` when `profile/settings.seededAt` is missing:
1. `Cash` (type: `cash`, theme: `obsidian-matte`, opening: `₹0`)
2. `Savings` (type: `bank`, theme: `brushed-gold`, opening: `₹0`)
3. `UPI Lite` (type: `wallet`, theme: `slate-titanium`, opening: `₹0`)
4. `Amazon Pay` (type: `wallet`, theme: `carbon-amber`, opening: `₹0`)
5. `Payzapp Wallet` (type: `wallet`, theme: `cobalt-steel`, opening: `₹0`)
6. `Indian Bank EF` (type: `emergency`, theme: `emerald-vault`, opening: `₹0`)
7. `Investment` (type: `investment`, theme: `graphite-platinum`, opening: `₹0`)

## First-Login Seeded Categories
- **Expense (12):** Food & Dining, Snacks & Tea, Groceries, Transport & Fuel, Bills & Recharge, Shopping, Health & Pharmacy, Entertainment, Subscriptions, Travel, Gifts & Family, Other Expense.
- **Income (5):** Salary, Freelance, Refund & Cashback, Dividends & Interest, Other Income.

## In-App Privacy & Data Control Notice (Shown in Settings)
- **Data Ownership:** Vaulta is a private personal finance app. Your transactions, accounts, budgets, and goals are stored in your personal Firebase project under `/users/{uid}/` and protected by per-user Firestore Security Rules.
- **On-Device Storage:** Authentication tokens are encrypted via Android Keystore (`expo-secure-store`). Offline cache stays on your device for instant access without internet.
- **Zero Tracking:** Vaulta contains no ads, no third-party analytics trackers, and no bank SMS scraping. Optional crash reporting (`Sentry`) only runs if you explicitly configure `EXPO_PUBLIC_SENTRY_DSN`.
- **Full Control:** You can export all data anytime as CSV or JSON, or permanently delete your account and wipe all cloud + local records from Settings -> Danger Zone.
