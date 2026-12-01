# Apple native sign-in (Firebase) — T-001.17

Native **Sign in with Apple** on `apps/mobile` using **`@invertase/react-native-apple-authentication`**
(installed, v2.5.1) + **`@react-native-firebase/auth`**. No Clerk. Firebase is the source of
truth; the resulting Firebase ID token is sent to `apps/api` (`POST /api/v1/auth/register-with-code`,
`RequireAuth` validates the token against `firebase_uid`; provider recorded as `apple` in
`user_identities`).

This documents what is wired in code vs. what must be done **manually in Apple Developer +
Firebase Console**. **Nothing here is runtime-verified** — no iOS simulator/device build was run;
no Apple Developer team, Services ID, or Sign in with Apple key was created. Real-device
validation (QA stage / coordinator) is still required (see board `T-001.6`).

## What the code does

- `src/infrastructure/auth/socialAuth.ts` — `signInWithApple()` (iOS verified-code path):
  - guard `appleAuth.isSupported` (iOS 13+; requires Sign in with Apple entitlement) → clear error otherwise
  - `appleAuth.performRequest({ requestedOperation: AppleRequestOperation.LOGIN, requestedScopes: [AppleRequestScope.FULL_NAME, AppleRequestScope.EMAIL] })`
  - requires `appleResponse.identityToken` (Apple-issued JWT; **not** the `authorizationCode` —
    Firebase `apple.com` provider verifies `identityToken` against Apple's public keys; no client-side trust)
  - **nonce**: invertase generates a raw nonce per request (`nonceEnabled`, default `true`);
    `appleResponse.nonce` (raw) is passed as `secret` to `AppleAuthProvider.credential(identityToken, rawNonce)`;
    Firebase hashes it to verify the token's `nonce` claim (anti-replay). No client-generated nonce is stored.
  - `signInWithCredential(getAuth(), credential)` → `{ uid }`
- `src/features/auth/presentation/screens/signin/SocialAuthButtons.tsx` ("Continuar con Apple",
  **iOS only** — `Platform.OS === 'ios'`)
  - then `POST /api/v1/auth/register-with-code` (T-001.13); `coachId` → `AthleteTabs`
  - Apple shares `email`/`fullName` only on the **first** authorization; the app relies on Firebase
    account creation and `register-with-code`, not on re-requesting them later
- **iOS capability wired** (entitlement `com.apple.developer.applesignin` = `["Default"]`):
  - `apps/mobile/app.json` → `expo.ios.entitlements` (**source of truth; survives `expo prebuild`**;
    `apps/mobile/ios/` is generated + gitignored — `apps/mobile/.gitignore` `/ios`)
  - generated `apps/mobile/ios/MRTraining/MRTraining.entitlements` also carries it after `expo prebuild`
- Firebase native wiring (`@react-native-firebase/app`, `googleServicesFile`) — see
  `docs/mobile/google-native-signin.md`; Apple sign-in needs `GoogleService-Info.plist`
  for the same Firebase iOS app (bundle must match; re-download after enabling Apple provider)

## Required Apple Developer + Firebase values (manual, not in repo)

No secrets are committed. `.p8` private key / Service ID values live in **Firebase Console**,
not in the app.

| Value | Source | Notes |
|---|---|---|
| **Sign in with Apple capability** | Apple Developer → Identifiers → App ID → **Sign in with Apple**; matching Xcode capability | Enabled in entitlements `com.apple.developer.applesignin`; App ID must match bundle `com.innotechlabssas.mrtraining[.dev/.qa]` |
| **Apple Team ID** | Apple Developer → Membership | Entered in Firebase Console → Authentication → Apple |
| **Services ID** (Service ID / *Service ID* for Firebase) | Apple Developer → Identifiers → **Services IDs** → new; **Sign in with Apple** enabled on it | e.g. `com.innotechlabssas.mrtraining.auth`; **not** the app bundle ID. Entered in Firebase Console → Authentication → Apple → **Services ID**. Required for Firebase Apple provider verification (and for Android/web `appleAuthAndroid`; iOS native alone does not need it but Firebase does) |
| **Sign in with Apple key** (Key ID + `.p8`) | Apple Developer → **Keys** → + → **Sign in with Apple** | Download `.p8` **once**; enter **Key ID** + paste key contents in Firebase Console → Apple. Revoking the key breaks Firebase token verification; rotate both together |
| **Return / callback URL** | Firebase Console → Authentication → Apple shows **OAuth redirect URI** | `https://<firebase-project-id>.firebaseapp.com/__/auth/handler`; register as **Redirect URL** on the Services ID. **Domains and subdomains** on Services ID may need `<project>.firebaseapp.com` |

### Apple Developer — steps (manual)

1. **Certificates, Identifiers & Profiles → Identifiers → App IDs**: enable **Sign in with Apple**
   on `com.innotechlabssas.mrtraining` (+ `.dev`, `.qa` variants built).
2. **Identifiers → Services IDs**: create Services ID, enable **Sign in with Apple**, configure
   **Domains and Subdomains** + **Redirect URLs** (`https://<project>.firebaseapp.com/__/auth/handler`).
3. **Keys**: create a **Sign in with Apple** key; save `.p8`; record **Key ID**; record **Team ID**.
4. Regenerate provisioning profiles / rebuild; ensure Xcode **Signing & Capabilities** shows
   **Sign in with Apple** for each bundle.

### Firebase Console — steps (manual)

1. **Authentication → Sign-in method → Apple → Enable**.
2. Fill **Apple Team ID**, **Services ID**, **Key ID**, **private key** (`.p8` contents); save.
3. iOS app `GoogleService-Info.plist` (matching bundle; re-download) → `apps/mobile/GoogleService-Info.plist`
   (QA `GoogleService-Info.qa.plist`); `googleServicesFile` wiring per `google-native-signin.md`.
4. (Optional hardening) Apple **server-to-server notifications** URL if revocation sync is desired;
   not required for sign-in. Apple token revocation on account deletion is a separate backend concern.
5. Rebuild native (`npx expo prebuild` + `pod install`, clean build); entitlement applied.

### `expo prebuild` note

`apps/mobile/app.json` `expo.ios.entitlements` carries `com.apple.developer.applesignin`;
`apps/mobile/ios/` is generated + gitignored, so `expo prebuild` regenerates
`ios/MRTraining/MRTraining.entitlements` with it. Re-run `npx expo prebuild` after editing `app.json`.

## Android — `appleAuthAndroid` (OPTIONAL, not wired)

iOS-only today: `SocialAuthButtons` hides Apple on Android and `signInWithApple()` throws when
`appleAuth.isSupported` is false. `@invertase/react-native-apple-authentication` v2.5.1 also ships
**`appleAuthAndroid`** (`configure`, `signIn`, `Scope`, `ResponseType`, `Error`) if Apple-on-Android
(e.g. Moto E20, board `T-001.17` "Moto E20" note) is desired. Android requires Apple **Services ID**
+ the Firebase OAuth redirect URI + `appleAuthAndroid.configure({ clientId: <services-id>, redirectUri, responseType, scope })`,
then `signIn()` returns `{ id_token, code, ... }`; Firebase on Android uses
`AppleAuthProvider.credential(idToken, rawNonce)` (Android has **no** `fullName` credential API;
set `displayName` via `updateProfile` if needed). See invertase `docs/ANDROID_EXTRA.md`. Not implemented.

## Verification done here (not runtime)

- `npx tsc --noEmit` — clean
- `npx jest --ci --watchman=false` — full suite green (incl. `socialAuth`, `SocialAuthButtons`)
  - `signInWithApple` → Firebase `apple.com` credential `{ token: identityToken, secret: rawNonce }`; `LOGIN` + `FULL_NAME`/`EMAIL`
  - throws when `identityToken` missing; throws when `appleAuth.isSupported` is false
- `npx eslint` on changed files — no new issues (repo has preexisting errors; T-001.19)
- entitlement added in `app.json` `expo.ios.entitlements` (`com.apple.developer.applesignin` `["Default"]`); `expo prebuild` regenerates native `MRTraining.entitlements`

**Not verified:** real Apple Developer team / App ID / Services ID / Sign in with Apple key state,
Firebase Console Apple provider state, Xcode signing, iOS simulator/device, Apple account chooser,
nonce round-trip against real Apple tokens, `register-with-code` against a live `apps/api`,
`appleAuthAndroid`. Real-device validation = QA stage (`T-001.6`).
