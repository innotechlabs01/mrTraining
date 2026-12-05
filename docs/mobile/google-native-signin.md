# Google native sign-in (Firebase) — T-001.16

Native Google sign-in on `apps/mobile` using **`@react-native-google-signin/google-signin`** +
**`@react-native-firebase/auth`** (both already installed). No Clerk. Firebase is the source of
truth; the resulting Firebase ID token is sent to `apps/api` (`POST /api/v1/auth/register-with-code`,
`RequireAuth` validates the token against `firebase_uid`).

This documents what is wired in code vs. what must be done **manually in Firebase Console /
Apple Developer**. **Nothing here is runtime-verified** — no device/emulator build was run; no
Firebase project, OAuth client, or app-store signing key was created. Real-device validation
(QA stage / coordinator) is still required (see board `T-001.6`).

## What the code does

- `src/infrastructure/auth/socialAuth.ts`
  - `GoogleSignin.configure({ webClientId })`
  - `GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })`
  - `GoogleSignin.signIn()` → `idToken` (+ `accessToken` via `getTokens()`, best-effort)
  - `GoogleAuthProvider.credential(idToken, accessToken)` → `signInWithCredential(getAuth(), credential)`
- `src/features/auth/presentation/screens/signin/SocialAuthButtons.tsx` ("Continuar con Google")
  - resolves **`webClientId`** = `process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, fallback
    `app.config.js` `extra.googleWebClientId`; shows an error if empty; then calls
    `POST /api/v1/auth/register-with-code` and routes to `AthleteTabs` on `coachId`.
- `app.config.js`
  - `@react-native-firebase/app` plugin (+ `@react-native-firebase/crashlytics` + `@react-native-firebase/perf` for QA)
  - `googleServicesFile` (QA wired; non-QA needs base files + plugin wiring, see manual steps):
    - Android: QA → `./google-services.qa.json`; base (non-QA) name `google-services.json`
    - iOS: QA → `./GoogleService-Info.qa.plist`; base (non-QA) name `GoogleService-Info.plist`
  - `extra.googleWebClientId` ← `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
- `apps/mobile/.env.qa` — `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=` (value injected; `.env.qa` is the
  QA source; can also be an EAS secret `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`).

## Required Firebase / console values

| Value | Source | Notes |
|---|---|---|
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Firebase Console → Authentication → Sign-in method → **Google** → "Web SDK configuration" → **Web client ID** | It is the **Web** OAuth client ID (`*.apps.googleusercontent.com`), **not** the Android/iOS client ID. Set in `.env.qa` / `.env` or EAS secret. **Not a secret**, but not committed with a real value. |
| Android `google-services.json` | Firebase Console → Project settings → Android app → download | `apps/mobile/google-services.json` (base; `.gitignore` has a `!google-services.json` opt-in for a **real** downloaded file; **never fabricate**). |
| Android QA `google-services.qa.json` | Firebase Console (QA app, package `com.innotechlabssas.mrtraining.qa`) | `apps/mobile/google-services.qa.json` (tracked); used by `APP_VARIANT=qa`. |
| iOS `GoogleService-Info.plist` | Firebase Console → iOS app → download | `apps/mobile/GoogleService-Info.plist` (base, non-QA; **never fabricate**). |
| iOS QA `GoogleService-Info.qa.plist` | Firebase Console (QA iOS app, bundle `com.innotechlabssas.mrtraining.qa`) | `apps/mobile/GoogleService-Info.qa.plist` (tracked). |

Firebase `google-services.json` / `GoogleService-Info.plist` contain non-secret client config, but
this repo gitignores base `google-services.json` (`!google-services.json` exception allows opting in
with a **real** downloaded file); QA variants are tracked. `expo prebuild` copies `googleServicesFile`.

## Android — Firebase Console steps (manual)

1. **Firebase project** → add Android app. Packages: base `com.innotechlabssas.mrtraining`, dev
   `com.innotechlabssas.mrtraining.dev`, QA `com.innotechlabssas.mrtraining.qa` (QA file provided).
2. **Download `google-services.json`** → `apps/mobile/google-services.json` (must match the built
   package; **never** hand-edit package name). QA uses `apps/mobile/google-services.qa.json`.
3. **Register SHA-1 + SHA-256 fingerprints** (Firebase Console → Project settings → your Android
   app → **Add fingerprint**). **Both SHA-1 and SHA-256** are required for Google sign-in.
   Fingerprints depend on the **signing keystore**; add every key you ship with:
   - **Local debug keystore** `apps/mobile/android/app/debug.keystore`, alias `androiddebugkey`,
     storepass `android`. Extracted here with `keytool -list -v` (**not** a release key, **not**
     runtime-verified against Firebase):
     - `keytool -list -v -keystore android/app/debug.keystore -alias androiddebugkey -storepass android -keypass android`
     - **SHA-1:** `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`
     - **SHA-256:** `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`
   - **Release keystore:** `keytool -list -v -keystore <release>.jks -alias <alias> -storepass <pw> -keypass <pw>`
     → copy `SHA1:` + `SHA256:`. **EAS-managed keystore** (`APP_VARIANT=qa`/EAS Build): run
     `eas credentials` (Android → keystore) to read `SHA-1`/`SHA-256`. **Google Play App Signing:**
     add **both** your upload-key SHA-1/SHA-256 **and** the Play Console "App signing key"
     SHA-1/SHA-256.
4. **Authentication → Sign-in method → Google → Enable**. Copy the auto-created **Web OAuth client
   ID** into `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. (OAuth consent screen + authorized domains as
   required by Firebase.)
5. Re-download `google-services.json` after adding fingerprints. Rebuild native (`expo prebuild` +
   clean build); `google-services` plugin applies `googleServicesFile`.
6. Native module requires `minSdkVersion` 26 (set in `app.json` `expo-build-properties`).

## iOS — Firebase Console + Apple Developer steps (manual)

1. **Firebase project** → add iOS app. Bundles: `com.innotechlabssas.mrtraining`, QA
   `com.innotechlabssas.mrtraining.qa`. Download **`GoogleService-Info.plist`** →
   `apps/mobile/GoogleService-Info.plist`; QA → `apps/mobile/GoogleService-Info.qa.plist`.
2. `GoogleService-Info.plist` must contain `API_KEY`, `GOOGLE_APP_ID`, `GCM_SENDER_ID`,
   `PROJECT_ID`, `STORAGE_BUCKET`, `BUNDLE_ID`, `PLIST_VERSION`, **`CLIENT_ID`**,
   **`REVERSED_CLIENT_ID`**, `IS_SIGNIN_ENABLED`. (The currently tracked
   `GoogleService-Info.qa.plist` **lacks `REVERSED_CLIENT_ID`/`CLIENT_ID`**; re-download a complete
   plist from Firebase Console once an iOS OAuth client exists.)
3. **iOS OAuth client** in Firebase Console; **Apple Developer** → create an App ID; **Sign in with
   Apple** is not required for Google-only, but Google Sign-In needs the iOS OAuth client +
   **URL scheme** `REVERSED_CLIENT_ID` (`com.googleusercontent.apps.*`) in `Info.plist`
   (`CFBundleURLTypes`). `expo prebuild` adds it from `googleServicesFile`; add manually if absent.
4. **Authentication → Sign-in method → Google → Enable**; copy **Web OAuth client ID** into
   `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
5. `ios.useFrameworks=dynamic` (set for QA in `app.config.js`); `expo prebuild` + `pod install`;
   rebuild. `googleServicesFile` copies `GoogleService-Info.plist` into the Xcode project.

## Verification done here (not runtime)

- `npx tsc --noEmit` — clean
- `npx jest --ci --watchman=false` — all suites pass (incl. `socialAuth`, `SocialAuthButtons`,
  `firebaseMonitoringConfig`, `iosFirebaseConfig`, `androidConfig`)
- `keytool` SHA-1/SHA-256 for local debug keystore (above)
- `expo config` (QA) shows `@react-native-firebase/app`, `googleServicesFile`
  `./google-services.qa.json` + `./GoogleService-Info.qa.plist`, `extra.googleWebClientId`

**Not verified:** real Firebase project state, OAuth clients, app-store/EAS signing keys,
device emulator/simulator, Google account chooser, `register-with-code` against a live `apps/api`.
