# Vaulta · Play review draft

The PRD specifies a personal preview APK. No Play submission has been made in this audit.

## Before any Play submission

- Publish a [privacy policy](https://support.google.com/googleplay/android-developer/answer/10144311) on a public, accessible page. Include the developer identity and contact, processing purposes, providers, security, retention and deletion. Verify the URL signed out. Settings → Privacy Policy currently opens local text only.
- Provide a working [web deletion request](https://support.google.com/googleplay/android-developer/answer/13327111) for Vaulta users without the app. Explain verification, what is deleted and what is retained. In the app, Settings → Delete account requires a connection, the current password and final confirmation.
- Verify both URLs and the [Data Safety form](https://support.google.com/googleplay/android-developer/answer/10787469) against the signed production AAB and provider settings. Both URLs and the form are pending.

## Data Safety worksheet

| Data to review | Destination and use |
| --- | --- |
| Email, user ID, password and security metadata | Firebase Authentication handles required sign-in, account management and abuse prevention. Check [Firebase retention](https://firebase.google.com/support/privacy) for IP and account records. |
| Financial information and purchase history | Firestore syncs user-entered accounts, entries, transfers, budgets, goals, recurring items, debts and contemplated purchases for app functionality. |
| Names, payment identifiers, other user content and preferences | Optional IOU names, UPI IDs and notes can be saved in the ledger. Firestore also stores preferences. Clipboard and shared text are parsed locally. |
| Crash logs and diagnostics | Disabled in the audited build. With a public Sentry DSN, review JavaScript error metadata, provider logs and retention before release. |

Verify required versus optional fields, encryption in transit and provider processing terms before answering sharing questions. No ads or analytics were found. Motion readings and biometric verification stay on the device. Users choose destinations for plaintext exports.

Account deletion clears the current device’s ledger and queue, Firestore ledger and Firebase Auth account. A failed deletion may require retry. Other devices’ local copies, exported files and provider retention periods need separate treatment.
