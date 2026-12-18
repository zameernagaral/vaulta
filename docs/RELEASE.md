# Vaulta Android releases

| Profile | Artifact | EAS environment and update channel |
| --- | --- | --- |
| preview | APK for personal sideload | preview |
| production | AAB for Google Play | production |

## Building and versioning

Use the existing Android package `com.zameerabdulkalamnagaral.vaulta` and preserve the signing keystore across upgrades. Log in with `npx eas-cli login` and link the checkout to the intended Expo project with `npx eas-cli init`. If the CLI requests manual config changes, add its actual project ID to `expo.extra.eas.projectId` in app.json. Verify the link with `npx eas-cli project:info`.

Populate all six Firebase web fields from .env.example in the selected EAS environment before building. The ignored local .env stays on the developer machine. Add the public Sentry DSN only for builds intended to send JS diagnostics.

For a user-visible version bump, change `expo.version` in app.json and align the npm version with `npm version <version> --no-git-tag-version`. The checked-in Android version code starts at 1. EAS manages the remote counter and increments it for production builds. If migrating an existing Play listing, initialize the remote counter using `npx eas-cli build:version:set` with the highest code already uploaded. Record the actual code from the build details.

Build the selected profile with `npx eas-cli build -p android --profile preview` or `npx eas-cli build -p android --profile production`. Verify the signed artifact and exercise the [hardening report’s device checks](HARDEN-REPORT.md). For Play, complete the [store worksheet](STORE_LISTING.md).

## Over-the-air updates

OTA requires a binary built with expo-updates. Before the first OTA-capable binary, install the compatible dependency with `npx expo install expo-updates`, then run `npx eas-cli update:configure` in the linked checkout. Verify the resolved Expo config contains the project's updates URL and runtime version. Use the fingerprint runtime policy for native compatibility. Build and install a fresh binary for each target profile. [Expo Update setup](https://docs.expo.dev/eas-update/getting-started/)

For a compatible JS or asset fix, pass typecheck and tests, then publish the same reviewed commit to each environment in order. Pushes to `main` also auto-publish to the `preview` channel via `.github/workflows/ota-preview.yml` once `EXPO_TOKEN` is set in GitHub Actions secrets. Verify the preview update on Android before publishing to production. Record the update group and runtime for each release.

```sh
npx eas-cli update --platform android --channel preview --environment preview --message "Describe the fix"
npx eas-cli update --platform android --channel production --environment production --message "Describe the fix"
```

## Rollback

Run `npx eas-cli update:rollback`. Select the affected branch and Android runtime, then select a known-good update or the embedded build update. Verify on an installed device after it downloads the rollback and relaunches. Keep SQLite changes backward-compatible because a code rollback preserves device data. [Expo rollback guide](https://docs.expo.dev/eas-update/rollbacks/)

For a native regression, halt a staged Play rollout if active and build a corrected binary with a higher version code. For sideload upgrades, install a corrected APK signed with the original keystore. Uninstalling clears local data, including unsynced entries.
