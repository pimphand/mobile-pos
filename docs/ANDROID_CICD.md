# Android CI/CD — Signed Release APK

## 1. Overview

GitHub Actions builds a **signed Release APK** from the existing native Android
Gradle project (`android/`) on every version tag (`v*`) or manually via
`workflow_dispatch`. No local Android SDK needed. The APK is uploaded as the
`react-native-signed-release-apk` artifact (30-day retention) and is
independently installable — the JS bundle (Hermes) is packaged by Gradle, no
Metro server or Expo Go required.

Workflow file: `.github/workflows/build-android-release.yml`

**Project reality — read before changing anything.** This repo is an **Expo CNG
(Continuous Native Generation)** project: `expo ~58.0`, `react-native 0.88.1`,
`expo-router`, `expo-modules-autolinking`. `android/` is **gitignored** and
regenerated in CI with `expo prebuild --platform android --clean --no-install`
using only the dependencies already in `package.json`. There is **no EAS
Build, no new Expo dependency, no architecture change**. The signing and
`./gradlew assembleRelease` steps are pure native Gradle, identical to a
React Native CLI pipeline. The `expo prebuild` step cannot be removed: without
it CI has no `android/` directory at all.

## 2. Workflow explanation

| Step | What it does |
|---|---|
| Checkout | `actions/checkout@v4` |
| Set up Node.js | `actions/setup-node@v4`, Node 20, `npm` cache on `package-lock.json` |
| Set up JDK | `actions/setup-java@v4`, Temurin 17 (matches Gradle 9.4.1 + RN 0.88) |
| Set up Android SDK | `android-actions/setup-android@v3` |
| Resolve API base URL | `inputs.api_base_url` or `EXPO_PUBLIC_API_BASE_URL` secret; must end with `/api` (required by `app.config.ts`) |
| Validate signing secrets | Fails fast if any `ANDROID_*` secret is missing |
| Install dependencies | `npm ci` (lockfile, reproducible) |
| Generate native project | `expo prebuild --platform android --clean --no-install` (regenerates gitignored `android/`) |
| Restore keystore | Base64-decodes `ANDROID_KEYSTORE_BASE64` to `$RUNNER_TEMP/release.keystore` (`chmod 600`) |
| Configure release signing | Injects env-based `signingConfigs.release` into the generated `android/app/build.gradle` and points the `release` buildType at it (same model as the committed template) |
| Assemble | `cd android && ./gradlew assembleRelease --no-daemon --stacktrace` |
| Verify | `apksigner verify --print-certs`; fails when no APK exists or when the debug certificate is detected |
| Upload | `actions/upload-artifact@v4`, name `react-native-signed-release-apk`, `retention-days: 30` |
| Cleanup | Deletes the temporary keystore (`if: always()`) |

Guards: `permissions: contents: read`; `concurrency: release-apk-${{ github.ref }}`;
triggers are only `workflow_dispatch` + `v*` tags (never `pull_request`), so fork
PRs cannot reach signing secrets. Secrets are passed via `env`, never echoed.

Expected output: `android/app/build/outputs/apk/release/app-release.apk`
(no product flavors exist in this project — only `debug`/`release` buildTypes).

## 3. JDK and Android SDK requirements

- **Node.js 20** (CI). Local dev runs 22 fine; RN 0.88 / Expo 58 support both.
- **Java 17 (Temurin)** — required by Gradle 9.4.1 and the Android Gradle Plugin.
  Java 8/11 will fail; Java 21 is untested here.
- **Android SDK** (CI: `android-actions/setup-android@v3`): platform, build-tools
  (provides `apksigner`), platform-tools (`adb`). Versions resolve from the
  Expo/RN version catalog at prebuild time.
- **Gradle 9.4.1** via the checked-in wrapper (`android/gradle/wrapper/`).
  Always invoke `./gradlew`, never a system Gradle.

## 4. Generate an Android release keystore

Do this **once** on your machine (JDK required). Substitute your own values —
never commit the resulting file:

```bash
keytool -genkeypair -v \
  -storetype JKS \
  -keystore pos-kasir-release.keystore \
  -alias pos-kasir \
  -keyalg RSA -keysize 2048 -validity 10000
```

Record exactly: keystore password, key alias, key password. Back them up in a
password manager (see §13). Generate **one** keystore and reuse it for all
future releases of this app — a new keystore means a new app identity for
updates.

## 5. Base64-encode the keystore

macOS:

```bash
base64 -i pos-kasir-release.keystore | tr -d '\n' | pbcopy
```

Linux:

```bash
base64 -w0 pos-kasir-release.keystore | xclip -selection clipboard
# without xclip:
base64 -w0 pos-kasir-release.keystore > release.keystore.base64
```

Windows (PowerShell):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("pos-kasir-release.keystore")) | Set-Clipboard
```

## 6. GitHub Secrets setup

Repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Single-line Base64 from §5 |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias (e.g. `pos-kasir`) |
| `ANDROID_KEY_PASSWORD` | Key password |
| `EXPO_PUBLIC_API_BASE_URL` | API base, must end with `/api` (e.g. `https://pos.example.com/api`) |

`.gitignore` already excludes `*.keystore`, `*.jks`, `*.key`, `*.apk`, `*.aab`,
and `.env*.local`. Never paste secret values into code, logs, or issues.

## 7. Manual build

1. GitHub → **Actions** → **Build Android Release APK** → **Run workflow**.
2. Optionally fill `api_base_url` (overrides the secret for that run).
3. Wait for all steps to turn green.
4. Download the APK from the run's **Artifacts** section
   (`react-native-signed-release-apk`).

## 8. Automatic Git tag build

```bash
git tag v1.0.0
git push origin v1.0.0
```

Pushing any `v*` tag starts the same pipeline. Each tag ref gets its own
concurrency group so duplicate builds for the same ref are prevented.

## 9. Download the APK

Run page → **Artifacts** → `react-native-signed-release-apk` → unzip →
`app-release.apk`. Artifacts are retained for **30 days**.

## 10. Install with ADB

```bash
adb devices
adb install -r app-release.apk
# update path for versionCode bumps:
adb install -r --version-code <n> app-release.apk  # if needed
adb logcat | grep -i pos  # troubleshoot
```

Uninstall: `adb uninstall id.pos.kasir`. The package name is
`id.pos.kasir` (`app.config.ts` → `android.package`).

## 11. Signing verification

```bash
APKSIGNER=$(ls -d "$ANDROID_HOME"/build-tools/*/apksigner | sort -V | tail -1)
"$APKSIGNER" verify --print-certs app-release.apk
```

A release APK must **not** show `CN=Android Debug`. CI enforces this and fails
the run if the debug certificate is detected.

## 12. Common build errors

| Symptom | Cause / fix |
|---|---|
| `EXPO_PUBLIC_API_BASE_URL wajib diisi` / must end with `/api` | Secret/input missing or malformed. Set `EXPO_PUBLIC_API_BASE_URL` ending in `/api`. |
| `Missing secret ANDROID_*` | One of the four signing secrets is unset — see §6. |
| `Decoded keystore is empty` | `ANDROID_KEYSTORE_BASE64` is empty or multiline-broken. Re-encode per §5 as a single line. |
| `Keystore was tampered with, or password was incorrect` | Wrong `ANDROID_KEYSTORE_PASSWORD`, or wrong file decoded. Re-check secret values. |
| `Cannot recover key` / ` Kepler: Failed to read key` | Wrong `ANDROID_KEY_ALIAS` or `ANDROID_KEY_PASSWORD`. |
| `Could not locate signingConfigs.debug block` | Generated `build.gradle` template changed. Update the patch step's regex to the new template. |
| `No APK found` | `assembleRelease` failed upstream — read the Gradle log above this step. |
| `apksigner not found` | build-tools missing from the runner image. Pin or report `android-actions/setup-android` version. |
| `Unsupported class file major version` | Wrong JDK (must be 17). Check the Set up JDK step. |
| `SDK location not found` | `setup-android` step skipped/failed; `ANDROID_HOME` unset. |
| `Task :app:bundleReleaseJsAndAssets FAILED` | JS bundle error (syntax, missing env). Run `npx tsc --noEmit` and a local `export` to reproduce. |
| Hermes/NDK errors | NDK version comes from the RN version catalog; don't override `ndkVersion` manually. |
| Minify/R8 warnings-as-errors | Check `android/app/proguard-rules.pro` keep rules for new native modules. |

## 13. Key backup and rotation

- Store the `.keystore` file + all three credentials in **two** independent
  secure locations (password manager + offline backup). Losing them means you
  can never publish an update under the same app identity (`id.pos.kasir`).
- **Rotation** = new keystore (new identity). Only do this if compromised:
  1. Generate a new keystore (§4), re-encode (§5), update the four secrets (§6).
  2. Note that existing installs **cannot** upgrade to the new signature —
     users must uninstall/reinstall; Play Store treats it as a new app unless
     Play App Signing handles the migration.
- Never delete the old keystore until no supported client runs the old
  signature. Never upload keystores as workflow artifacts (CI only uploads
  `*.apk`).
