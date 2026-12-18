# Android APK (Trusted Web Activity)

This folder contains the Bubblewrap project that wraps the PWA at
`https://tcgc-gwa-calculator.vercel.app/` into an installable Android app.

- **Package ID:** `ph.edu.tcgc.gwacalculator`
- **App name:** TCGC GWA Calculator
- **Minimum Android:** 7.0 (API 24)
- **Download:** [latest APK](https://github.com/johncelvicditchon-dev18/tcgc-gwa-calculator/releases/latest/download/tcgc-gwa-calculator.apk)

The app is a Trusted Web Activity: it opens the live PWA full-screen without a
browser address bar (verified through Digital Asset Links) and still receives
PWA updates automatically through the service worker.

## Files

- `twa-manifest.json` — app configuration (package ID, colors, signing key alias, versions). Keep `manifest-checksum.txt` in sync with it.
- `app/` — generated Android project.
- `keystore/` — **not committed**. Holds the release keystore and its passwords (`tcgc-gwa-release.keystore`, `credentials.txt`). Back this folder up: every future APK must be signed with the same key or Android will refuse to install it as an update.
- `../../.well-known/assetlinks.json` — Digital Asset Links file at the site root. It must contain the SHA-256 fingerprint of the release certificate. Re-check it whenever the signing key changes.

## Rebuilding the APK

Requirements: Node.js 18+, JDK 17, Android SDK (platform 36, build-tools 36.1.0), and `@bubblewrap/cli`.

```powershell
cd android
$env:BUBBLEWRAP_KEYSTORE_PASSWORD = '<store password>'
$env:BUBBLEWRAP_KEY_PASSWORD = '<key password>'
npx @bubblewrap/cli build
```

The signed APK is written to `android/app-release-signed.apk`.

## Publishing a new release

1. Increase `appVersionCode` and `appVersion` in `twa-manifest.json`, then regenerate `manifest-checksum.txt` (SHA-1 of the manifest file).
2. Rebuild the APK.
3. Create a GitHub Release tagged `vX.Y.Z` and attach the APK renamed to `tcgc-gwa-calculator.apk`. The in-app **Download APK for Android** button always points to the latest release asset.
4. Confirm `https://tcgc-gwa-calculator.vercel.app/.well-known/assetlinks.json` is live.

```powershell
gh release create vX.Y.Z .\app-release-signed.apk#tcgc-gwa-calculator.apk --title "TCGC GWA Calculator vX.Y.Z (Android APK)" --notes "Android APK for TCGC GWA Calculator."
```
