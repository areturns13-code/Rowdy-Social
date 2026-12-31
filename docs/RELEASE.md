# Rowdy Social — Android APK + Mac app

No iPhone build yet. Both builds below are **unsigned** (no paid
Apple Developer / Google Play signing yet) — they install and run,
with the one-time warnings noted.

## Android APK

Two ways:

1. **GitHub Actions (no computer setup):** repo → Actions → **Release**
   → Run workflow → download the `Rowdy-Social-android-apk` artifact.
   Or push a tag like `v1.0.0` and get a GitHub Release with the APK.
2. **EAS (Expo cloud):** `npm run build:android:apk`
   (eas.json `preview` profile, `buildType: apk`).
3. **Local:** `npm run build:android:local`
   (Expo prebuild + Gradle `assembleDebug`; needs Java 17 + Android SDK).

Install: copy `Rowdy-Social-android.apk` to the phone, tap it, allow
"install unknown apps" if Android asks. The APK is debug-signed so it
installs directly; a Play Store release needs a signed app-bundle
(eas.json `production` profile) and a Play Console account.

## Mac app

Electron wrapper (`desktop/`) around the same `website/` UI.

1. **GitHub Actions:** Actions → **Release** → Run workflow →
   download the `Rowdy-Social-mac` artifact (.dmg + .zip, arm64 + x64).
2. **Local on a Mac:** `npm run build:mac`
   (installs Electron in `desktop/`, builds dmg + zip to `desktop/dist/`).

Install: open the .dmg, drag **Rowdy Social** to Applications.
First launch: **right-click the app → Open** (unsigned / not notarized,
so Gatekeeper blocks a normal double-click the first time).
Real signing + notarization needs an Apple Developer account ($99/year);
then set a signing identity in `desktop/package.json` (`mac.identity`)
instead of `null`.

## Honest status

- Config + workflow are in the repo and tested; the actual APK/dmg
  binaries are produced by GitHub Actions (or a local Mac/Android setup),
  not committed to the repo.
- App data is device-local unless a backend is connected (see README).
- Kids Safe must not launch publicly without the safety work in
  `docs/SAFETY.md`, on any platform.

## Alpha / Beta / Pre-release / Release channels

| Channel | Workflow | Tag example | GitHub result |
|---|---|---|---|
| Alpha | `.github/workflows/alpha.yml` | `v1.0.0-alpha.1` | Pre-release |
| Beta | `.github/workflows/beta.yml` | `v1.0.0-beta.1` | Pre-release |
| Pre-release | `.github/workflows/prerelease.yml` | `v1.0.0-rc.1` | Pre-release |
| Release (stable) | `.github/workflows/release.yml` | `v1.0.0` | Latest release |

Each channel builds the same Android APK + Mac dmg/zip (unsigned).
Run any of them manually from Actions → workflow name → Run workflow,
or push the matching tag. Manual alpha/beta/prerelease runs publish a
pre-release named e.g. `v1.0.0-alpha.<run number>`.
