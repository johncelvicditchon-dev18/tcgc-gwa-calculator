# Project Structure

Tangub City Global College — GWA Calculator is a dependency-free static PWA.
No build step is required: the files in this folder are the deployed site.

```text
GWA CALCULATOR/
├── index.html                  App shell (markup, dialogs, loading screen)
├── manifest.webmanifest        PWA metadata and app icons
├── sw.js                       Service worker: offline cache + automatic updates
├── README.md                   Project overview (user-maintained)
├── .gitignore
├── .well-known/
│   └── assetlinks.json         Digital Asset Links for the Android APK
├── android/                    Bubblewrap Trusted Web Activity project (APK source)
├── docs/
│   └── PROJECT-STRUCTURE.md    This file
└── assets/
    ├── css/
    │   └── styles.css          All styles, responsive layout, animations
    ├── js/
    │   └── app.js              Calculator logic, validation, dialogs, PWA hooks
    ├── images/
    │   ├── tcgc-logo.png       College seal used in the page header
    │   └── preview.png         Preview screenshot
    └── icons/
        ├── icon-192.png        PWA "any" icon (circular; favicon, loader, install dialog)
        ├── icon-512.png        PWA "any" icon (circular; splash / install prompt)
        ├── icon-maskable-512.png  Android adaptive (maskable) icon (full-bleed square)
        ├── apple-touch-icon.png   iOS home screen icon (opaque, circular badge on cream)
        └── source/
            ├── gwa-app-icon.png   1024px master artwork for the current icons
            └── tcgc-app-icon.png  Original badge artwork (previous icon set)
```

## File responsibilities

- **`index.html`** — page structure only; references CSS, JS, manifest, and icons by relative path.
- **`assets/css/styles.css`** — design tokens (`:root` variables), layout, mobile rules, loading screen, dialogs, update banner.
- **`assets/js/app.js`** — one IIFE containing grade/unit and semester GWA/total-unit validation, rendering, semestral GWA and cumulative GWA calculation, custom confirm dialog, loading screen timing, PWA install prompt, and service worker update checks.
- **`sw.js`** — precaches the core app shell for offline use, serves fresh files when online and cached files when offline, cleans old caches on activate, and messages open pages about new versions.
- **`.well-known/assetlinks.json`** — proves the Android APK and the website belong together, so the APK opens full-screen without a browser bar.
- **`android/`** — Bubblewrap project that builds the signed APK; see `android/README.md` for build and release steps.

## Releasing an update

1. Edit the source files.
2. Bump the version in **both** places (they must match):
   - `CACHE_VERSION` in `sw.js` (for example `'tcgc-gwa-v31'` → `'tcgc-gwa-v32'`)
   - `APP_VERSION` in `assets/js/app.js`
3. Commit and push to `main`; Vercel deploys automatically.
4. Installed apps automatically fetch the new service worker, delete old caches, and show the **Update available** banner.

If you add a new file that must work offline, add its relative path to `CORE_ASSETS` in `sw.js`.

## Local preview

Serve the folder over HTTP (not `file://`) to test the service worker:

```powershell
node --version   # Node is only needed for a quick local server, not for the app
npx serve .
# or open the deployed Vercel URL
```

`file://` still opens the calculator, but service worker/offline install features require `http://localhost` or HTTPS.
