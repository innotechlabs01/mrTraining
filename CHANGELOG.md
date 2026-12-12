# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- [in] Fix `pnpm-lock.yaml` out-of-date on `dev`: `@libsql/client@^0.17.4` removed from `apps/web/package.json`, relocked vía `pnpm install`; `frozen-lockfile` verificado. — @frg (PR pending)
- [be] T-ARCH-2: unit tests de servicio para 5 paquetes Go API sin cobertura (`internal/application/{alert,checkin,dashboard,routine,store}/service_test.go`) — @dev-backend (PR pending)
- [qa] T-ARCH-6: seed QA idempotente PostgreSQL (`scripts/seed-qa.sql` + `scripts/seed-qa.sh` con guarda anti-producción) para pruebas E2E reproducibles — @qa (PR pending)
- [fe] T-ARCH-1/T-ARCH-3: contratos Zod Go↔Web (`apps/web/src/features/shared/api/contracts.ts`) + contract tests (`contracts.test.ts`, política `shouldFallbackToNextApi`) y retiro de `@libsql/client` sin uso en `apps/web/package.json` — @dev-front (PR pending)
- [mo] T-ARCH-5: extracción de helpers puros de `EventsScreen` y `HistoryScreen` (-424 LOC) en `eventsScreenHelpers.ts` y `historyScreenHelpers.ts` + 47 unit tests en verde — @dev-react-native (PR pending)
- [mo] T-001.6: Maestro QA flows `qa_signin.yaml`, `qa_launch.yaml`, `qa_diag.yaml` para pruebas reales en dispositivo Android QA (package `com.innotechlabssas.mrtraining.qa`) — @dev-react-native (PR pending)
- [fe] T-001.4: web coach `download?coachCode=<code>` link. `apps/web` `InviteAthleteModal` + coach users page build `<base>/download?coachCode=<encoded>` (helper `features/coach/utils/coachInviteLink.ts`; base `NEXT_PUBLIC_APP_URL`/`NEXT_PUBLIC_WEB_INVITE_URL`, fallback `https://mr-training.vercel.app`; replaces legacy `/invite?code=`). Before sharing, `POST /api/v1/coach/pending-invites` stores link-only `pending_invites.coach_code` (status `pending`, 7-day expiry), best-effort. **Panel atletas vinculados solo lectura** `LinkedAthletesPanel` (+ `ConnectedLinkedAthletesPanel`, ruta `/coach/atletas-vinculados`): lista atletas vinculados vía `coach_athlete_links` (`GET /api/v1/coaches/me/athletes`, activos), sin acciones de edición/desvínculo. Web coach sigue en Clerk; sin migrar auth web. — @dev-front (PR pending)
- [be] T-001.4: `POST /api/v1/coach/pending-invites` (`apps/api`, `RequireCoach`+`RequireCoachID`): coach autenticado genera link `download?coachCode=`; persiste `pending_invites` link-only (`email=''`, sin invitación Clerk) `coach_code=<coach.coach_code>` (upper, `status='pending'`, expira 7 días) vía `invite.Repository.UpsertCoachCodeInvite` `ON CONFLICT (coach_code) DO UPDATE`; `invite.Service.CreateCoachCodeInvite`. Panel atletas web lee `coach_athlete_links` vía `GET /api/v1/coaches/me/athletes`. PostgreSQL. — @dev-backend (PR pending)
- [mo] T-001.17: Apple nativo Firebase. `@invertase/react-native-apple-authentication` + `@react-native-firebase/auth`; `signInWithApple` iOS verified-code (`appleAuth.isSupported`, `performRequest` LOGIN + `FULL_NAME`/`EMAIL`, `AppleAuthProvider.credential(identityToken, rawNonce)` nonce Firebase-verified → `signInWithCredential`, error si sin `identityToken`); `SocialAuthButtons` "Continuar con Apple" solo iOS; entitlement `com.apple.developer.applesignin: [Default]` en `app.json` `expo.ios.entitlements` (`ios/` generado + gitignored; `expo prebuild` regenera `MRTraining.entitlements`). Apple Developer (App ID Sign in with Apple + Services ID + key `.p8`/Key ID/Team ID) + Firebase Apple provider documentados en `docs/mobile/apple-native-signin.md`; Android `appleAuthAndroid` opcional no cableado. `tsc` + Jest verdes; **no runtime-verified**. — @dev-react-native (PR pending)
- [mo] T-001.16: Google nativo con Firebase. `@react-native-google-signin/google-signin` + `@react-native-firebase/auth`; `webClientId` = `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (`.env.qa`, con fallback `app.config.js` `extra.googleWebClientId`; `SocialAuthButtons` → `GoogleSignin.configure` + `signInWithCredential(GoogleAuthProvider.credential(idToken, accessToken))`). `app.config.js` `googleServicesFile` QA `./google-services.qa.json` + `./GoogleService-Info.qa.plist` + `@react-native-firebase/app`. Base `google-services.json` / `GoogleService-Info.plist` (no fabricados; `.gitignore` `!google-services.json`; Android/iOS `googleServicesFile`). Android SHA-1 + SHA-256 en Firebase Console + iOS `GoogleService-Info.plist`: pasos manuales en `docs/mobile/google-native-signin.md` (incluye keytool SHA-1/SHA-256 local debug; no runtime-verified). `tsc` + Jest verdes. — @dev-react-native (PR pending)
- [mo] T-001.13: tras `signInWithEmailAndPassword`/`createUserWithEmailAndPassword`/`signInWithCredential` (email + Google + Apple), mobile llama `POST /api/v1/auth/register-with-code` `{firebase_uid,email,display_name,coach_code}` (Bearer Firebase ID token ya en `smartClient`); `coachCode` desde deep link `?coachCode=` + `cacheCoachCode`/`getCachedCoachCode` (MMKV); si responde `coachId` → navega `AthleteTabs` directamente, transparente sin volver a pedir código; best-effort (no bloquea auth); se conserva onboarding (`/athlete/onboard`) + accept-invite (`/athlete/accept-invite` + `InviteAccept`). Nuevo `features/auth/services/registerWithCode.ts`, `navigation/coachCodeDeepLink.ts`. — @dev-react-native (PR pending)
- [be] T-001.12: `POST /api/v1/auth/register-with-code` (`apps/api`): body `firebase_uid,email,display_name,coach_code`. Ensures `users` + `users.firebase_uid` + `user_identities` (reusa JIT T-001.11 `ResolveFirebaseUser` + `UpsertUserIdentity` T-001.10) y `athlete_profiles`; valida `coach_code` en `pending_invites` (status `pending`, no expirado, case-insensitive) O coach autenticado (`middleware.OptionalAuth`, sin bloquear si no valida); `INSERT INTO coach_athlete_links(coach_id,athlete_id,status='active',is_primary=1,assigned_at=NOW()) ON CONFLICT (coach_id,athlete_id) DO NOTHING`; `pending_invites.status='accepted'`; responde `{userId, role, coachId, coachCodeValid}`. Público (fuera del grupo `RequireAuth`, registrado antes); PostgreSQL. Nuevo paquete `internal/application/authregister` (Clean Architecture), `invite.Repository.FindPendingInviteByCoachCode` + `LinkAthleteToCoach`, `middleware.OptionalAuth` + `middleware.Authenticate`. Se conserva `/athlete/accept-invite` (web → `/api/v1/invites/accept`) intacto. — @dev-backend (PR pending)
- [be] T-001.11: just-in-time provisioning Firebase — si `users` no tiene fila por `firebase_uid`, se crea `users(id, email, name, role='athlete', is_active=1, firebase_uid=...)` (upsert de `users` ANTES de `user_identities`, misma transacción) reusando `UpsertUserIdentity` (T-001.10); no devuelve 401 "user not found" para usuarios Firebase nuevos; fallback Clerk intacto. `middleware.SetUserResolver` recibe `FirebaseIdentity` (claims verificados); nuevo `user.Service.ResolveFirebaseUser` + `user.Repository.ResolveFirebaseUser`. PostgreSQL. — @dev-backend (PR pending)
- [be] T-001.10: poblar `user_identities`: `UpsertUserIdentity` (dominio `user.UserIdentity`/`IdentityProvider` email|google|apple + repositorio + servicio app) ejecuta `INSERT INTO public.user_identities(...) ON CONFLICT (firebase_uid, provider) DO UPDATE SET provider_id/email/email_verified/updated_at=NOW()` después del upsert de `users` — @dev-backend (PR pending)

### Changed
- [fe] T-UI-W7: eliminados todos los restos de `#FF6B00`/`#E07A3D`/`Fitflow` en `apps/web` (`ClerkProviderClient`, `SplashScreen`, `admin/dashboard`, `admin/billing`, `CommandPalette`, `admin/MetricCard`, `live-workout/RestTimer`, `features/workout/*`, `components/landing/logo.tsx`) — @dev-front (PR pending)
- [mo] T-ARCH-4: añadidos `testID` estables (`recovery-score-*`, `running-scoreboard`, `workout-execution-footer`) y 3 flujos Maestro E2E (`workout_execution.yaml`, `recovery_checkin.yaml`, `running_scoreboard.yaml`) para pruebas del core fitness — @dev-react-native (PR pending)
- [mo] T-UI-1..T-UI-9: mejora integral UI/UX Fitness-Pro en `apps/mobile` (`tokens.ts` letterSpacing en pt + shadowOffset + tabular-nums + CVD data-viz, hápticos en `AnimatedPressable`, fixes P0 en `ContinueWorkoutCard`/`Badge`/`ActivityRings` animados/`PRCelebrationAnimation`/`WorkoutDetailScreen`/`RepCounter`/`WeightInput`/`RestOverlay`, scoreboard 72pt en `RunningExecutionScreen`, QuickActions + PRs reales en `TodayScreen`, cohesión de 5 tabs, `Skeleton` sin doble opacidad, `Paywall` sin hexes hardcoded y reemplazo de emojis por SVG) — @dev-react-native (PR pending)
- [fe] T-UI-W1..T-UI-W5: mejora integral UI/UX Fitness-Pro en `apps/web` (`next/font` desbloqueado en `globals.css`/`tailwind.config.ts`, superficies dark unificadas con mobile AthletePro `#0B0F0E`/`#151B19`/`#1C2320`, contraste WCAG AAA en `Button`/`HeroSection`/`CoachLayout`, rebrand completo del panel `/admin` de Fitflow naranja a MR Training `#15AAF2`, `TopBar` dinámico en español, `CoachSidebar` en 3 secciones, `CoachDashboard` con skeleton y tokens Light/Dark, y landings cohesivas) — @dev-front (PR pending)
- [mo] T-001.14: eliminados restos de Clerk en `apps/mobile`, auth solo Firebase; sin dependencia de Clerk. Renombres: `infrastructure/auth/clerk.ts`→`firebaseAuth`, `clerkCompat`→`firebaseAuthHooks`, `ClerkCompatUser`→`FirebaseAuthUser`, `features/auth/services/clerkApi.ts`→`firebaseApi`, `useClerkAuth`→`useFirebaseAuth`, `ClerkUser`→`AuthUser`, `signin/clerkErrors.ts`→`authErrors`, `getClerkToken`→`getAuthToken`, `refreshClerkToken`→`refreshAuthToken`, `getClerkUserId`→`getAuthUserId`, `signOutFromClerk`→`signOutFromFirebase`, `getCurrentUserClerk`→`getCurrentUserFirebase`. Eliminados `setClerkInstance`, `getClerkInstance`, `clerkPublishableKey`, `EXPO_PUBLIC_CLERK_*`, `NEXT_PUBLIC_CLERK_*`, `CLERK_PUBLISH_KEY` (app.json, app.config.js, .env.qa, eas.json) y `src/navigation/Navigation.tsx.backup`. — @dev-react-native (PR pending)

### Fixed
- [mo] T-001.7 / T-001.8: cierre de auditoría Firebase Auth — eliminado último resto de `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` en `apps/mobile/.env.qa`, disparado `sendEmailVerification` en `createUserWithEmailAndPassword` (`useSignInForm.ts`) para alinear con el gate `email_verified` del Go API, y estilizado dark-first con `tokens.ts` + `48pt` touch target en `SocialAuthButtons.tsx` — @dev-react-native (PR pending)
- [mo] T-001.19: `apps/mobile` `pnpm lint` — 68 pre-existing errors (React Compiler `react-hooks/*` + `react/no-unescaped-entities` + invalid `@testing-library/no-node-access` disable) fixed with no `eslint-disable` additions and no rule weakening. Real refactors: synchronous `setState` in effects → render-time adjust or async in-effect callbacks (`react-hooks/set-state-in-effect`); refs no longer read/written during render (`react-hooks/refs`); hook-returned values not mutated (`react-hooks/immutability`, e.g. `ExerciseVideoPlayer` `player.replay()`, `WorkoutExecutionScreen` `actualGpsRoute` helper); impure `Date.now()` out of render (`react-hooks/purity`, `useState(() => Date.now())`); `useState`-lazy `Animated.Value`; `loadUser`/`checkMembership`/`initPlans`/`fetchAvailability` reordered before effects (`react-hooks/immutability`); conditional `useMemo` hoisted (`react-hooks/rules-of-hooks`); manual memoization no longer blocking compiler (`react-hooks/preserve-manual-memoization`); JSX quotes escaped (`&quot;`); `Paywall.test` uses proper `fireEvent` import. Build verification: add `apps/mobile` `build` (`expo export --platform ios`); `test` `jest --passWithNoTests --watchman=false`. `pnpm lint` (0 errors) + `pnpm build` + `tsc --noEmit` + `pnpm test` (643 tests, 113 suites) verdes. — @dev-react-native (PR pending)

### Security
- [se] T-001.21 `apps/api` `internal/middleware/auth.go`: Firebase ID tokens now verified with `VerifyIDTokenAndCheckRevoked` instead of `VerifyIDToken`; revoked tokens rejected 401 and never fall through to Clerk. Clerk fallback enforces `users.is_active=1` (inactive Clerk users rejected 403; active Clerk users remain supported). `RequireAuth` sets `app.current_user_id` in the Postgres session for every authenticated request so RLS on `user_identities` and other RLS-protected tables is enforced (RLS FORCED); QA/local pools may set `BYPASSRLS=1` to bypass for local development only — never in production. Wired via `middleware.SetClerkActiveChecker` and `middleware.SetCurrentUserIDSetter` against `stdlibDB` in `cmd/api/main.go`. — @dev-backend (PR pending)
- [se] F1/F2 `POST /api/v1/auth/register-with-code` (`apps/api`): **F1** require verified Firebase ID token (`middleware.RequireAuth`, no `OptionalAuth`); ignore body `firebase_uid`/`email`/`athlete_id`; athlete id + email derived from verified Firebase claims (`middleware.FirebaseIdentity`, new `FirebaseIdentityKey` + `GetFirebaseIdentity`); require non-empty + `email_verified` (401/403). **F2** pending_invites accepted only when invite email matches authenticated verified email (case-insensitive; empty-email link-only coach-code invites not email-bound); coach link uses token-derived athlete id (never arbitrary); invalid/unknown/empty/expired/email-mismatched code non-blocking only (`coachCodeValid=false`, no link, no `pending_invites.status='accepted'`); `user_identities.email_verified`/`provider_id` threaded from verified claims. No schema change. — @dev-backend (PR pending)
- [se] F4/F5: remove committed `TUNNEL_TOKEN` from `apps/mobile/.env.qa`; `git rm --cached` the file and ignore `apps/mobile/.env.*` in `apps/mobile/.gitignore`; stop re-including `google-services.json` (`!google-services.json` removed); drop Clerk residue `MOBILE_QA_EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` from `scripts/sync-infisical.sh`. **ROTATE_REQUIRED**: the exposed tunnel credential (`eyJhIjoiNTE0MThjOTI4...`) was committed to git history; scrubbed committed history via `git filter-branch` (removed `apps/mobile/.env.qa` from all commits) and rotated the local `.env`. Obtain a new Cloudflare tunnel token and inject via EAS secret `EXPO_PUBLIC_TUNNEL_TOKEN` (never commit to `.env`). — @security-hacker (PR pending)
- [mo] T-001.18: refresh/session Firebase. `getIdToken(user)` fresco por request en `setupAuthInterceptor` (sin caché propia); `getIdToken(user, true)` forceRefresh al volver a foreground (`AppStateRefresh` → `AppState` `active`, extraído de `navigation/App`); restauración de sesión vía `onAuthStateChanged` (`FirebaseAuthProvider`); **ID token nunca se persiste en MMKV** (Firebase SDK persiste la sesión); `updatePassword` verifica `auth/requires-recent-login`: reautentica con `reauthenticateWithCredential(EmailAuthProvider.credential(email, currentPassword))` antes de `updatePassword` cuando hay `currentPassword` y envuelve el error en `RequiresRecentLoginError` (`code=auth/requires-recent-login`, no se reintenta `updatePassword` si la reautenticación falla); en retry por HTTP 401 el api client usa `getIdToken(user, true)` forceRefresh una sola vez. Nuevo `infrastructure/auth/updatePassword.ts`, `infrastructure/auth/AppStateRefresh.tsx`. `tsc` + Jest verdes; **no runtime-verified**. — @dev-react-native (PR pending)
- [db] Migration `441_user_identities_rls.sql`: enables Row Level Security on `user_identities`, grants `SELECT, INSERT, UPDATE, DELETE` to `mr_training_app`, adds per-user RLS policy (own row via `app.current_user_id`, app role for provisioning, admin/system roles) — @frg (PR pending)

## [0.0.7] - 11-12-2026

### Changed
- [in] Migración del despliegue QA del API a `k8s-gitops`: `.github/workflows/cd-qa.yml` publica la imagen en GHCR (`ghcr.io/innotechlabs01/mr-training-api:qa` y `:<sha>`) manteniendo migraciones de Supabase QA y removiendo pasos de GCP/Cloud Run; `apps/api/internal/config` soporta `ENV_FILE` para inyección de secretos desde Vault; bump unificado `0.0.6`→`0.0.7`. — @frg (PR #79)

## [0.0.6] - 06-12-2026

### Changed
- [in] Bump versión unificada `0.0.5`→`0.0.6` (regla versionado): mobile (`app.json`, `package.json`, `package-lock`, `package.json` + `app.json` Expo), web (`package.json` + `/api/health`), API Go (`cmd/api`, `cmd/worker`). Fix `pnpm-lock.yaml` out-of-date re `@libsql/client@^0.17.4` vía `pnpm install`; `frozen-lockfile` verificado. — @frg (PR pending)

## [0.0.5] - 30-11-2026

### Added
- [db] Migración `440_firebase_auth_user_identities.sql`: agrega columna `firebase_uid` en `users`, tabla `user_identities` para vincular proveedores Firebase (email/google/apple), y columna `coach_code` en `pending_invites` (sincronizada en Local + Supabase QA) — @frg (PR pending)
- [be] Middleware de auth (`internal/middleware/auth.go`) soporta Firebase ID Token (mobile) con fallback a Clerk JWT (web). Resuelve `firebase_uid` → `users.id` con just-in-time provisioning. `cmd/api/main.go` inicializa Firebase Admin SDK desde `FIREBASE_*` env vars — @frg (PR pending)

## [0.0.4] - 29-11-2026

### Added
- [mo] T-043: verificación QA protegida para crashes Crashlytics inducidos por ADB, con resolución de confianza del binario ADB y evidencia privada atómica; sin suprimir crashes genuinos — @frg (PR #68)

## [0.0.3] - 26-11-2026

### Added
- [mo] T-043: Firebase Performance Monitoring limitado a QA en Android e iOS (plugin `@react-native-firebase/perf`, colección automática habilitada y tests de configuración) — @frg (PR #67)
- [in] Versionado unificado de release: `CHANGELOG.md` es la fuente de versión/fecha (`dd-mm-YYYY`), validado por CI en PRs a QA y sincronizado en mobile (Expo/package), web (package/health) y API Go — @frg (PR #67)
- [mo] T-042: Firebase Crashlytics limitado a QA en Android e iOS (plugins RNFB, configs versionadas, init runtime guarded y tests), con CI/CD mobile en Node 24 y override de `@grpc/grpc-js` parcheado — @frg (PR #67)

---

## [0.0.2] - 25-11-2026

### Added
- Ajustamos el flujo de QA mobile, para que se pueda desplegar una nueva versión de la app en cualquier momento
- [db] Migración `439_workout_template_exercises_and_child_tables_rls.sql`: agrega política RLS `policy_workout_template_exercises_tenant_isolation` y grants `mr_training_app` en `workout_template_exercises` (sincronizada en Local + Supabase QA) — @frg (PR pending)
- [in] T-041a: `.githooks/pre-commit` sincroniza y aplica migraciones en PostgreSQL local y Supabase QA en cada commit (`REQUIRE_LOCAL_DB=1`), auto-stagea los SQL sincronizados y `make install-hooks` activa `core.hooksPath=.githooks` — @frg (PR #61)
- [db] Fix migración `438_coach_payout_accounts_and_public_event_registrations.sql`: comparación `e.is_public::text IN ('1', 'true', 't')` compatible con `INTEGER` y `BOOLEAN` (resuelve `SQLSTATE 42883` en `cd-qa.yml`) — @frg (PR pending)
- [fe] Fix `/coach/ally`: normalización de respuestas en sobre `{ data }` con `toArray` para evitar `TypeError: e.map is not a function` — @frg (PR pending)
- [db] T-038a: Migración `438_coach_payout_accounts_and_public_event_registrations.sql` con tablas `coach_payout_accounts` y `public_event_registrations` (RLS + grants `mr_training_app`) — @dev-backend-3 (PR #59)
- [be] T-038a: Endpoints `GET/PUT /api/v1/coach/payout-account` (cuenta bancaria del coach), `GET /public/events/:id`, `POST /public/events/:id/register` (inscripción pública sin login con rate-limit) y `GET /api/v1/events/:id/public-registrations` — @dev-backend-3 (PR #59)
- [fe] T-038b: Formulario **Cuenta bancaria para pagos** en `/coach/earnings`, inscripción pública sin login en `/event/[id]`, contraste de botones Google/Apple en `/sign-in` y typo corregido en `/onboarding/coach` — @dev-front-3 (PR #59)
- [be] T-037a: Corregidos HTTP 500 en `POST /api/v1/exercises` (`is_custom` integer + RLS `withTx`), `POST /api/v1/workout-templates` (reuso de `*sql.Tx` RLS + `reps_min`/`reps_max` non-null), `POST /api/v1/products` (`is_shop` integer + `GREATEST`), soporte snake_case/camelCase en `POST /api/v1/plans` y fallback de auth `?token=`/`__session` para SSE `earnings-live` — @dev-backend-2 (PR pending)
- [fe] T-037b: Página real **Mi Membresía** (`/coach/plan`) con estado, historial y botón Wompi + enlace en `CoachSidebar`; corregido JSX literal en `/coach/earnings`, modal scrollable y manejo real de errores en `/coach/ventas`, TRM y payload snake_case en `/coach/planes`, Hero personalizado en `/coach/landing-canvas` y prefijos `/api/v1/` en `/coach/ally` — @dev-front-2 (PR pending)
- [se] T-036a: Cerrado account takeover en `POST /public/checkouts/:id/verify` (entorno Wompi solo por config servidor, validación de referencia/monto/moneda con soporte USD→COP en sandbox, email solo desde `co.Email`, bloqueo de `sign_in_token` para super-admin), eliminado bypass `"checkout:"` en `assertPaymentApproved`, y rate-limit + sanitización 500 en `/webhooks/errors` — @dev-backend (PR pending)
- [fe] T-036b: Corregido redirect `checkout_url` en `/api/coach/subscription/checkout`, estandarizados `GO_API_URL` + `Cache-Control: private, no-store` + `encodeURIComponent` en BFFs autenticados, `/api/athlete/progress/summary` conectado al Go API y eliminado `env` cliente en `/payment/success` — @dev-front (PR pending)
- [mo] T-036c: Mapeos explícitos `/athlete/membership/status` y `/plans` (longest-first) + limpieza de `:id` muertos en `GO_API_PATH_MAP`, y variables QA en `eas.json` — @dev-react-native (PR pending)
- [in] T-036d: Endurecidos `cd-qa.yml`, `cd-mobile-qa.yml` (gate `typecheck` + `test`) y `ci-qa.yml` (`go vet ./...`) — @dev-backend (PR pending)
- [mo] Corregido `owner` en `apps/mobile/app.json` (`innotechlabssass-team`) para coincidir con `projectId` `ac276a6e-a4ef-41cc-96bd-a7ceed2f7c36` y endurecido el polling/descarga de APK en `cd-mobile-qa.yml` con `eas-cli build:view --json` — @frg (PR pending)
- [mo] Actualizado `extra.eas.projectId` y `updates.url` en `apps/mobile/app.json` a `ac276a6e-a4ef-41cc-96bd-a7ceed2f7c36` para alinear con `EXPO_TOKEN` en QA — @frg (PR #56)
- [fe] Sincronizado el periodo de prueba a 7 días gratis en `PlansSection` y `CoachLayout` (banner y bloqueo al vencer) — @frg (PR #56)
- [be] Sincronizado `StartTrial` a 7 días por defecto en `apps/api` — @frg (PR #56)
- [fe] Fixes QA coach dashboard: límite de tamaño de equipo según `max_athletes` del plan en `CoachOnboarding` (+ redirect a `/coach`), ocultada pestaña duplicada `Agenda` en `/coach/workouts`, corregidos `NaN` en `/coach/earnings` y modal responsive con scroll interno en `/coach/ventas` (`ProductDialog`) — @frg (PR pending)
- [fe] Fix `/payment/success`: llama siempre a `/verify` cuando hay `transaction_id` (incluso con sesión activa) para confirmar con Wompi antes de `/claim`, y CTA de landing redirige al coach a `/coach` — @frg (PR pending)
- [in] Fix `cd-mobile-qa.yml`: imprime salida real de `eas-cli build` antes de fallar y agrega `--no-wait --json` para generar APK QA — @frg (PR #53)
- [fe] Banner de periodo de prueba de 5 días con botón "Pagar membresía" y bloqueo del panel del coach al expirar los 5 días sin pago (`CoachLayout`), más badge/CTA de 5 días gratis por plan en `PlansSection` — @frg (PR #53)
- [be] Trial de plataforma para coaches ajustado a 5 días por defecto según el plan seleccionado (`StartTrial`) — @frg (PR #53)
- [be] Fix flujo checkout Wompi QA: `fetchWompiTransaction` respeta `WOMPI_ENV=sandbox`, `HandleVerify` marca `pending_checkouts` como `paid`, `assertPaymentApproved` acepta referencias de Payment Links, `EnsureUser` usa default de `is_active`, y normalización de `/` final en `CORS_ORIGINS` y `WEB_APP_URL` — @frg (PR pending)
- [fe] Componentes compartidos de error boundary, not-found y loading para todas las rutas de la web — @frg (PR pending)
- [fe] Esquemas de validación Zod para formularios de auth (sign-in, sign-up, verificación de código) — @frg (PR pending)
- [fe] Labels explícitos en inputs de formularios de auth (accesibilidad y claridad UX) — @frg (PR pending)
- [fe] sitemap.xml y robots.txt generados dinámicamente; metadata Open Graph, Twitter y alternates de idioma en root layout — @frg (PR pending)
- [fix(web)] Contraste WCAG AA: --text-tertiary y --text-muted corregidos en dark y light mode (erano 3.5:1, ahora ≥4.5:1) — @frg (PR pending)
- [in] Calidad verificada: `tsc --noEmit` limpio, `next lint` sin errores, `next build` exitoso, 268 tests Jest pasando (incluye flujos críticos de login y registro) — @frg (PR pending)
- [fe] Error boundaries personalizados por route group (dashboard, auth, marketing, payment, event, invite, meet, locale, short, uiux) con diseño y copy específicos por sección — @frg (PR pending)
- [fix(web)] Contraste WCAG AA corregido componente por componente: `text-[#6B7280]` (3.5:1) → `text-[#9CA3AF]` (6.2:1) en 36 archivos; `text-text-muted` y `text-muted-foreground` → `text-text-secondary` — @frg (PR pending)
- [feat(web)] Error, not-found and loading pages for marketing and locale routes — @frg (PR pending)
- [be] Endpoint `POST /public/checkouts/:id/verify` para verificar transacciones Wompi (`PENDING`, `DECLINED`, `APPROVED`) y emitir `sign_in_token` de Clerk — @frg (PR pending)
- [fe] Ruta pública `/payment/success` con polling automático, manejo de rechazo Wompi y auto-login transparente con Clerk ticket — @frg (PR pending)
- [db] Migración `431_wearable_oauth_tokens_and_health_sync_fix.sql`: paridad de columnas `platform`/`scope`/`updated_at` en `wearable_oauth_tokens` + índice único idempotente en `athlete_sleep_logs(athlete_id, date, source)` — @dev-database (PR pending)
- [be] Endpoints de consentimiento de IA (`GET/PUT /api/v1/form-metrics/consent`), PRs de running para coach (`GET /api/v1/coach/athletes/:id/running/prs`, `GET /api/v1/athlete/:athleteId/analytics/running/prs`) y detalle de sesión GPS (`GET /api/v1/coach/athletes/:id/running/sessions/:sessionId`) — @dev-backend (PR pending)
- [db] Migración `430_athlete_form_recording_consent.sql` para persistir en PostgreSQL el consentimiento de IA y técnica de los atletas — @dev-database (PR pending)
- [be] Complete nutrition domain (service, PostgreSQL repository, DTOs, handlers, routes `/api/v1/nutrition/*`) — @dev-backend (PR pending)
- [db] Migration `429_nutrition_meal_logs.sql` with RLS tenant isolation policies — @dev-database (PR pending)
- [db] New role: dev-database (Supabase/PostgreSQL expert with RLS focus) — @orca-team (internal)
- [in] Git workflow + changelog rules (15-git-workflow-changelog.md) — @orca-team (internal)

### Changed
- [in] `.githooks/pre-commit`: restaurados checks rápidos de Go API (`go mod tidy`, `go build`, `go test`) y Web (`pnpm lint`, `pnpm build`) junto con `validate-changelog.sh` — @frg (PR #1)
- [in] Limpieza de CI: eliminado `ci.yml` duplicado, limitado `security-review.yml` a PRs hacia `main` / manual y removido `cache: "pnpm"` roto en `dependency-audit` — @frg (PR #1)
- [fe] Fix `fatigue.test.ts`: pasar `FIXED_NOW` a `balanceByMuscle` y `neglectedMuscles` para evitar deriva por `Date.now()` — @frg (PR #1)
- [mo] Fix `useRunningSync.test.ts`: inicializar `globalThis.navigator` en `setOnline` cuando no existe en entorno Node — @frg (PR #1)
- [mo] Actualización de `apps/mobile/plugins/withAndroidFirebaseAppDistribution.js` — @frg (PR #1)
- [mo] `WorkoutExecutionScreen` + `AiWorkoutScreen`: validación de postura y distancia con cámara IA, calificación por semáforo (Bien/verde, Medio/amarillo, Mal/rojo), gating estricto por modal de Términos y Condiciones (`RecordingConsent`) y recuperación de progreso/consentimiento desde PostgreSQL tras actualizaciones de la app — @dev-react-native (PR pending)
- [fe] Coach `AthleteRunningPanel` y `/coach/users/[id]/running/[workoutId]`: integración de workouts de running asignados (prescrito vs real + SSE en vivo) y sesiones GPS libres con gráficas de tendencia semanal, PRs y exportación CSV/GPX — @dev-front (PR pending)
- [be] Persistencia completa de `intervals` y `gpsRoute` en `workout_templates`, `loggedSets` en `GET /api/v1/workouts/:id` y cálculo automático de progreso en PostgreSQL al registrar sets o completar running — @dev-backend (PR pending)
- [in] Fix workflow `.github/workflows/cd-qa.yml` (remoción de `secrets.*` en `env:` global, ejecución de migraciones QA, variables Infisical QA y `APP_PORT=8080` en `Dockerfile`) — @orca-team (PR pending)
- [be] Store `PurchaseResponse` DTO standardized to camelCase (`athleteId`, `productId`, `createdAt`, `total`) matching web/mobile contracts — @dev-backend (PR pending)
- [in] Added dev-database role to orca-team pipeline and 14-team-workflow.md — @orca-team (internal)

### Fixed
- [be] `/health` y `/ready` del worker reportan la versión inyectada en el build (`APP_VERSION`) en lugar de `0.1.0`; `-ldflags -X main.Version` aplica también al worker y el validador de changelog rechaza versiones hardcodeadas — @frg (PR #67)
- [be] T-039a: Fix `POST /api/v1/workout-templates` 500 (`SQLSTATE 23503`, `workout_template_exercises_template_id_fkey`); `CreateWorkoutTemplate` now assigns the generated template ID to each exercise, with a regression test — @frg (PR #61, merged)
- [mo] T-040a: Fix build Android QA: `minSdkVersion: 26` moved to committed `app.json` so EAS manifest merge satisfies `androidx.health.connect:connect-client:1.1.0` (previous local override was gitignored), with a regression test — @frg (PR #61)
- [in] Fix `scripts/migrate-all.sh`: conexión a Supabase QA vía Session Pooler IPv4 (`aws-0-us-east-2.pooler.supabase.com:5432`) y fallo explícito si QA falla — @dev-database (PR pending)
- [be] Fix wearable/health PostgreSQL queries (`health/repository.go`: removidas funciones SQLite `datetime('now')`/`date('now')` y bug `$12`), URLs de Garmin (`?` en lugar de `$10`/`$11` en `garmin_provider.go`) y soporte dual `snake_case`/`camelCase` en `health_data.go` — @dev-backend (PR pending)
- [fe] Fix `trainingApi.getHealth`: ruta `/api/v1/health/*` con normalización de `{metrics, sleepLogs, devices}` para mostrar Apple Watch, Garmin, HRV, RHR, sueño, pasos y VO2max en `AthleteHealthPanels` y badge de dispositivo en `AthleteRunningPanel` — @dev-front (PR pending)
- [mo] Fix `GO_API_PATH_MAP` (`/athlete/running` → `/running`) para sincronizar sesiones de Apple Watch (`/running/sessions/import`) y Garmin (`/running/providers/garmin/sync`) y normalización de métricas de recuperación en `useRecoveryData` — @dev-react-native (PR pending)
- [be] Fix Wompi payment return flow: checkout claim ownership check + StatusPaid guards on MarkFailed/RecoverPayment + coach role written to Clerk publicMetadata — @dev-backend (PR pending)
- [fe] Fix Wompi payment return: redirect_url preservation on sign-in + middleware coach role routing to /coach/plan — @dev-front (PR pending)

---

## [1.0.0] - 25-11-2026

### Added
- [db] Migración `439_workout_template_exercises_and_child_tables_rls.sql`: agrega política RLS `policy_workout_template_exercises_tenant_isolation` y grants `mr_training_app` en `workout_template_exercises` (sincronizada en Local + Supabase QA) — @frg (PR pending)
- [db] Fix migración `438_coach_payout_accounts_and_public_event_registrations.sql`: comparación `e.is_public::text IN ('1', 'true', 't')` compatible con `INTEGER` y `BOOLEAN` (resuelve `SQLSTATE 42883` en `cd-qa.yml`) — @frg (PR pending)
- [fe] Fix `/coach/ally`: normalización de respuestas en sobre `{ data }` con `toArray` para evitar `TypeError: e.map is not a function` — @frg (PR pending)
- [db] T-038a: Migración `438_coach_payout_accounts_and_public_event_registrations.sql` con tablas `coach_payout_accounts` y `public_event_registrations` (RLS + grants `mr_training_app`) — @dev-backend-3 (PR #59)
- [be] T-038a: Endpoints `GET/PUT /api/v1/coach/payout-account` (cuenta bancaria del coach), `GET /public/events/:id`, `POST /public/events/:id/register` (inscripción pública sin login con rate-limit) y `GET /api/v1/events/:id/public-registrations` — @dev-backend-3 (PR #59)
- [fe] T-038b: Formulario **Cuenta bancaria para pagos** en `/coach/earnings`, inscripción pública sin login en `/event/[id]`, contraste de botones Google/Apple en `/sign-in` y typo corregido en `/onboarding/coach` — @dev-front-3 (PR #59)
- [be] T-037a: Corregidos HTTP 500 en `POST /api/v1/exercises` (`is_custom` integer + RLS `withTx`), `POST /api/v1/workout-templates` (reuso de `*sql.Tx` RLS + `reps_min`/`reps_max` non-null), `POST /api/v1/products` (`is_shop` integer + `GREATEST`), soporte snake_case/camelCase en `POST /api/v1/plans` y fallback de auth `?token=`/`__session` para SSE `earnings-live` — @dev-backend-2 (PR pending)
- [fe] T-037b: Página real **Mi Membresía** (`/coach/plan`) con estado, historial y botón Wompi + enlace en `CoachSidebar`; corregido JSX literal en `/coach/earnings`, modal scrollable y manejo real de errores en `/coach/ventas`, TRM y payload snake_case en `/coach/planes`, Hero personalizado en `/coach/landing-canvas` y prefijos `/api/v1/` en `/coach/ally` — @dev-front-2 (PR pending)
- [se] T-036a: Cerrado account takeover en `POST /public/checkouts/:id/verify` (entorno Wompi solo por config servidor, validación de referencia/monto/moneda con soporte USD→COP en sandbox, email solo desde `co.Email`, bloqueo de `sign_in_token` para super-admin), eliminado bypass `"checkout:"` en `assertPaymentApproved`, y rate-limit + sanitización 500 en `/webhooks/errors` — @dev-backend (PR pending)
- [fe] T-036b: Corregido redirect `checkout_url` en `/api/coach/subscription/checkout`, estandarizados `GO_API_URL` + `Cache-Control: private, no-store` + `encodeURIComponent` en BFFs autenticados, `/api/athlete/progress/summary` conectado al Go API y eliminado `env` cliente en `/payment/success` — @dev-front (PR pending)
- [mo] T-036c: Mapeos explícitos `/athlete/membership/status` y `/plans` (longest-first) + limpieza de `:id` muertos en `GO_API_PATH_MAP`, y variables QA en `eas.json` — @dev-react-native (PR pending)
- [in] T-036d: Endurecidos `cd-qa.yml`, `cd-mobile-qa.yml` (gate `typecheck` + `test`) y `ci-qa.yml` (`go vet ./...`) — @dev-backend (PR pending)
- [mo] Corregido `owner` en `apps/mobile/app.json` (`innotechlabssass-team`) para coincidir con `projectId` `ac276a6e-a4ef-41cc-96bd-a7ceed2f7c36` y endurecido el polling/descarga de APK en `cd-mobile-qa.yml` con `eas-cli build:view --json` — @frg (PR pending)
- [mo] Actualizado `extra.eas.projectId` y `updates.url` en `apps/mobile/app.json` a `ac276a6e-a4ef-41cc-96bd-a7ceed2f7c36` para alinear con `EXPO_TOKEN` en QA — @frg (PR #56)
- [fe] Sincronizado el periodo de prueba a 7 días gratis en `PlansSection` y `CoachLayout` (banner y bloqueo al vencer) — @frg (PR #56)
- [be] Sincronizado `StartTrial` a 7 días por defecto en `apps/api` — @frg (PR #56)
- [fe] Fixes QA coach dashboard: límite de tamaño de equipo según `max_athletes` del plan en `CoachOnboarding` (+ redirect a `/coach`), ocultada pestaña duplicada `Agenda` en `/coach/workouts`, corregidos `NaN` en `/coach/earnings` y modal responsive con scroll interno en `/coach/ventas` (`ProductDialog`) — @frg (PR pending)
- [fe] Fix `/payment/success`: llama siempre a `/verify` cuando hay `transaction_id` (incluso con sesión activa) para confirmar con Wompi antes de `/claim`, y CTA de landing redirige al coach a `/coach` — @frg (PR pending)
- [in] Fix `cd-mobile-qa.yml`: imprime salida real de `eas-cli build` antes de fallar y agrega `--no-wait --json` para generar APK QA — @frg (PR #53)
- [fe] Banner de periodo de prueba de 5 días con botón "Pagar membresía" y bloqueo del panel del coach al expirar los 5 días sin pago (`CoachLayout`), más badge/CTA de 5 días gratis por plan en `PlansSection` — @frg (PR #53)
- [be] Trial de plataforma para coaches ajustado a 5 días por defecto según el plan seleccionado (`StartTrial`) — @frg (PR #53)
- [be] Fix flujo checkout Wompi QA: `fetchWompiTransaction` respeta `WOMPI_ENV=sandbox`, `HandleVerify` marca `pending_checkouts` como `paid`, `assertPaymentApproved` acepta referencias de Payment Links, `EnsureUser` usa default de `is_active`, y normalización de `/` final en `CORS_ORIGINS` y `WEB_APP_URL` — @frg (PR pending)
- [be] Endpoint `POST /public/checkouts/:id/verify` para verificar transacciones Wompi (`PENDING`, `DECLINED`, `APPROVED`) y emitir `sign_in_token` de Clerk — @frg (PR pending)
- [fe] Ruta pública `/payment/success` con polling automático, manejo de rechazo Wompi y auto-login transparente con Clerk ticket — @frg (PR pending) - Running / GPS (S0–S11)
- [fe] Running history + detail pages with map, live tracker — @dev-front (PR #?)
- [fe] Running API client + `RunningRouteMap` SSR-safe — @dev-front (PR #?)
- [fe] GPS running detail + live-location endpoint — @dev-front (PR #?)
- [be] Activity import (GPX/TCX/FIT) + Garmin provider + webhook — @dev-backend (PR #?)
- [be] Training AI insights — `GET /workouts/:id/ai-insights` — @dev-backend (PR #?)
- [be] Real analytics repository + routes `/analytics` — @dev-backend (PR #?)
- [be] Running session lifecycle — PATCH/DELETE, GPS batch, rate limit — @dev-backend (PR #?)
- [mo] GPS run recording with offline-first queue — @dev-react-native (PR #?)
- [mo] Workout detail with AI insights on web and mobile — @dev-react-native (PR #?)

### Added
- [db] Migración `439_workout_template_exercises_and_child_tables_rls.sql`: agrega política RLS `policy_workout_template_exercises_tenant_isolation` y grants `mr_training_app` en `workout_template_exercises` (sincronizada en Local + Supabase QA) — @frg (PR pending)
- [db] Fix migración `438_coach_payout_accounts_and_public_event_registrations.sql`: comparación `e.is_public::text IN ('1', 'true', 't')` compatible con `INTEGER` y `BOOLEAN` (resuelve `SQLSTATE 42883` en `cd-qa.yml`) — @frg (PR pending)
- [fe] Fix `/coach/ally`: normalización de respuestas en sobre `{ data }` con `toArray` para evitar `TypeError: e.map is not a function` — @frg (PR pending)
- [db] T-038a: Migración `438_coach_payout_accounts_and_public_event_registrations.sql` con tablas `coach_payout_accounts` y `public_event_registrations` (RLS + grants `mr_training_app`) — @dev-backend-3 (PR #59)
- [be] T-038a: Endpoints `GET/PUT /api/v1/coach/payout-account` (cuenta bancaria del coach), `GET /public/events/:id`, `POST /public/events/:id/register` (inscripción pública sin login con rate-limit) y `GET /api/v1/events/:id/public-registrations` — @dev-backend-3 (PR #59)
- [fe] T-038b: Formulario **Cuenta bancaria para pagos** en `/coach/earnings`, inscripción pública sin login en `/event/[id]`, contraste de botones Google/Apple en `/sign-in` y typo corregido en `/onboarding/coach` — @dev-front-3 (PR #59)
- [be] T-037a: Corregidos HTTP 500 en `POST /api/v1/exercises` (`is_custom` integer + RLS `withTx`), `POST /api/v1/workout-templates` (reuso de `*sql.Tx` RLS + `reps_min`/`reps_max` non-null), `POST /api/v1/products` (`is_shop` integer + `GREATEST`), soporte snake_case/camelCase en `POST /api/v1/plans` y fallback de auth `?token=`/`__session` para SSE `earnings-live` — @dev-backend-2 (PR pending)
- [fe] T-037b: Página real **Mi Membresía** (`/coach/plan`) con estado, historial y botón Wompi + enlace en `CoachSidebar`; corregido JSX literal en `/coach/earnings`, modal scrollable y manejo real de errores en `/coach/ventas`, TRM y payload snake_case en `/coach/planes`, Hero personalizado en `/coach/landing-canvas` y prefijos `/api/v1/` en `/coach/ally` — @dev-front-2 (PR pending)
- [se] T-036a: Cerrado account takeover en `POST /public/checkouts/:id/verify` (entorno Wompi solo por config servidor, validación de referencia/monto/moneda con soporte USD→COP en sandbox, email solo desde `co.Email`, bloqueo de `sign_in_token` para super-admin), eliminado bypass `"checkout:"` en `assertPaymentApproved`, y rate-limit + sanitización 500 en `/webhooks/errors` — @dev-backend (PR pending)
- [fe] T-036b: Corregido redirect `checkout_url` en `/api/coach/subscription/checkout`, estandarizados `GO_API_URL` + `Cache-Control: private, no-store` + `encodeURIComponent` en BFFs autenticados, `/api/athlete/progress/summary` conectado al Go API y eliminado `env` cliente en `/payment/success` — @dev-front (PR pending)
- [mo] T-036c: Mapeos explícitos `/athlete/membership/status` y `/plans` (longest-first) + limpieza de `:id` muertos en `GO_API_PATH_MAP`, y variables QA en `eas.json` — @dev-react-native (PR pending)
- [in] T-036d: Endurecidos `cd-qa.yml`, `cd-mobile-qa.yml` (gate `typecheck` + `test`) y `ci-qa.yml` (`go vet ./...`) — @dev-backend (PR pending)
- [mo] Corregido `owner` en `apps/mobile/app.json` (`innotechlabssass-team`) para coincidir con `projectId` `ac276a6e-a4ef-41cc-96bd-a7ceed2f7c36` y endurecido el polling/descarga de APK en `cd-mobile-qa.yml` con `eas-cli build:view --json` — @frg (PR pending)
- [mo] Actualizado `extra.eas.projectId` y `updates.url` en `apps/mobile/app.json` a `ac276a6e-a4ef-41cc-96bd-a7ceed2f7c36` para alinear con `EXPO_TOKEN` en QA — @frg (PR #56)
- [fe] Sincronizado el periodo de prueba a 7 días gratis en `PlansSection` y `CoachLayout` (banner y bloqueo al vencer) — @frg (PR #56)
- [be] Sincronizado `StartTrial` a 7 días por defecto en `apps/api` — @frg (PR #56)
- [fe] Fixes QA coach dashboard: límite de tamaño de equipo según `max_athletes` del plan en `CoachOnboarding` (+ redirect a `/coach`), ocultada pestaña duplicada `Agenda` en `/coach/workouts`, corregidos `NaN` en `/coach/earnings` y modal responsive con scroll interno en `/coach/ventas` (`ProductDialog`) — @frg (PR pending)
- [fe] Fix `/payment/success`: llama siempre a `/verify` cuando hay `transaction_id` (incluso con sesión activa) para confirmar con Wompi antes de `/claim`, y CTA de landing redirige al coach a `/coach` — @frg (PR pending)
- [in] Fix `cd-mobile-qa.yml`: imprime salida real de `eas-cli build` antes de fallar y agrega `--no-wait --json` para generar APK QA — @frg (PR #53)
- [fe] Banner de periodo de prueba de 5 días con botón "Pagar membresía" y bloqueo del panel del coach al expirar los 5 días sin pago (`CoachLayout`), más badge/CTA de 5 días gratis por plan en `PlansSection` — @frg (PR #53)
- [be] Trial de plataforma para coaches ajustado a 5 días por defecto según el plan seleccionado (`StartTrial`) — @frg (PR #53)
- [be] Fix flujo checkout Wompi QA: `fetchWompiTransaction` respeta `WOMPI_ENV=sandbox`, `HandleVerify` marca `pending_checkouts` como `paid`, `assertPaymentApproved` acepta referencias de Payment Links, `EnsureUser` usa default de `is_active`, y normalización de `/` final en `CORS_ORIGINS` y `WEB_APP_URL` — @frg (PR pending)
- [be] Endpoint `POST /public/checkouts/:id/verify` para verificar transacciones Wompi (`PENDING`, `DECLINED`, `APPROVED`) y emitir `sign_in_token` de Clerk — @frg (PR pending)
- [fe] Ruta pública `/payment/success` con polling automático, manejo de rechazo Wompi y auto-login transparente con Clerk ticket — @frg (PR pending) - API / Backend
- [be] Secure data migration tool Turso → PostgreSQL — @dev-backend (PR #?)
- [be] Unit tests + improved resilience for data-migrate — @dev-backend (PR #?)

### Added
- [db] Migración `439_workout_template_exercises_and_child_tables_rls.sql`: agrega política RLS `policy_workout_template_exercises_tenant_isolation` y grants `mr_training_app` en `workout_template_exercises` (sincronizada en Local + Supabase QA) — @frg (PR pending)
- [db] Fix migración `438_coach_payout_accounts_and_public_event_registrations.sql`: comparación `e.is_public::text IN ('1', 'true', 't')` compatible con `INTEGER` y `BOOLEAN` (resuelve `SQLSTATE 42883` en `cd-qa.yml`) — @frg (PR pending)
- [fe] Fix `/coach/ally`: normalización de respuestas en sobre `{ data }` con `toArray` para evitar `TypeError: e.map is not a function` — @frg (PR pending)
- [db] T-038a: Migración `438_coach_payout_accounts_and_public_event_registrations.sql` con tablas `coach_payout_accounts` y `public_event_registrations` (RLS + grants `mr_training_app`) — @dev-backend-3 (PR #59)
- [be] T-038a: Endpoints `GET/PUT /api/v1/coach/payout-account` (cuenta bancaria del coach), `GET /public/events/:id`, `POST /public/events/:id/register` (inscripción pública sin login con rate-limit) y `GET /api/v1/events/:id/public-registrations` — @dev-backend-3 (PR #59)
- [fe] T-038b: Formulario **Cuenta bancaria para pagos** en `/coach/earnings`, inscripción pública sin login en `/event/[id]`, contraste de botones Google/Apple en `/sign-in` y typo corregido en `/onboarding/coach` — @dev-front-3 (PR #59)
- [be] T-037a: Corregidos HTTP 500 en `POST /api/v1/exercises` (`is_custom` integer + RLS `withTx`), `POST /api/v1/workout-templates` (reuso de `*sql.Tx` RLS + `reps_min`/`reps_max` non-null), `POST /api/v1/products` (`is_shop` integer + `GREATEST`), soporte snake_case/camelCase en `POST /api/v1/plans` y fallback de auth `?token=`/`__session` para SSE `earnings-live` — @dev-backend-2 (PR pending)
- [fe] T-037b: Página real **Mi Membresía** (`/coach/plan`) con estado, historial y botón Wompi + enlace en `CoachSidebar`; corregido JSX literal en `/coach/earnings`, modal scrollable y manejo real de errores en `/coach/ventas`, TRM y payload snake_case en `/coach/planes`, Hero personalizado en `/coach/landing-canvas` y prefijos `/api/v1/` en `/coach/ally` — @dev-front-2 (PR pending)
- [se] T-036a: Cerrado account takeover en `POST /public/checkouts/:id/verify` (entorno Wompi solo por config servidor, validación de referencia/monto/moneda con soporte USD→COP en sandbox, email solo desde `co.Email`, bloqueo de `sign_in_token` para super-admin), eliminado bypass `"checkout:"` en `assertPaymentApproved`, y rate-limit + sanitización 500 en `/webhooks/errors` — @dev-backend (PR pending)
- [fe] T-036b: Corregido redirect `checkout_url` en `/api/coach/subscription/checkout`, estandarizados `GO_API_URL` + `Cache-Control: private, no-store` + `encodeURIComponent` en BFFs autenticados, `/api/athlete/progress/summary` conectado al Go API y eliminado `env` cliente en `/payment/success` — @dev-front (PR pending)
- [mo] T-036c: Mapeos explícitos `/athlete/membership/status` y `/plans` (longest-first) + limpieza de `:id` muertos en `GO_API_PATH_MAP`, y variables QA en `eas.json` — @dev-react-native (PR pending)
- [in] T-036d: Endurecidos `cd-qa.yml`, `cd-mobile-qa.yml` (gate `typecheck` + `test`) y `ci-qa.yml` (`go vet ./...`) — @dev-backend (PR pending)
- [mo] Corregido `owner` en `apps/mobile/app.json` (`innotechlabssass-team`) para coincidir con `projectId` `ac276a6e-a4ef-41cc-96bd-a7ceed2f7c36` y endurecido el polling/descarga de APK en `cd-mobile-qa.yml` con `eas-cli build:view --json` — @frg (PR pending)
- [mo] Actualizado `extra.eas.projectId` y `updates.url` en `apps/mobile/app.json` a `ac276a6e-a4ef-41cc-96bd-a7ceed2f7c36` para alinear con `EXPO_TOKEN` en QA — @frg (PR #56)
- [fe] Sincronizado el periodo de prueba a 7 días gratis en `PlansSection` y `CoachLayout` (banner y bloqueo al vencer) — @frg (PR #56)
- [be] Sincronizado `StartTrial` a 7 días por defecto en `apps/api` — @frg (PR #56)
- [fe] Fixes QA coach dashboard: límite de tamaño de equipo según `max_athletes` del plan en `CoachOnboarding` (+ redirect a `/coach`), ocultada pestaña duplicada `Agenda` en `/coach/workouts`, corregidos `NaN` en `/coach/earnings` y modal responsive con scroll interno en `/coach/ventas` (`ProductDialog`) — @frg (PR pending)
- [fe] Fix `/payment/success`: llama siempre a `/verify` cuando hay `transaction_id` (incluso con sesión activa) para confirmar con Wompi antes de `/claim`, y CTA de landing redirige al coach a `/coach` — @frg (PR pending)
- [in] Fix `cd-mobile-qa.yml`: imprime salida real de `eas-cli build` antes de fallar y agrega `--no-wait --json` para generar APK QA — @frg (PR #53)
- [fe] Banner de periodo de prueba de 5 días con botón "Pagar membresía" y bloqueo del panel del coach al expirar los 5 días sin pago (`CoachLayout`), más badge/CTA de 5 días gratis por plan en `PlansSection` — @frg (PR #53)
- [be] Trial de plataforma para coaches ajustado a 5 días por defecto según el plan seleccionado (`StartTrial`) — @frg (PR #53)
- [be] Fix flujo checkout Wompi QA: `fetchWompiTransaction` respeta `WOMPI_ENV=sandbox`, `HandleVerify` marca `pending_checkouts` como `paid`, `assertPaymentApproved` acepta referencias de Payment Links, `EnsureUser` usa default de `is_active`, y normalización de `/` final en `CORS_ORIGINS` y `WEB_APP_URL` — @frg (PR pending)
- [be] Endpoint `POST /public/checkouts/:id/verify` para verificar transacciones Wompi (`PENDING`, `DECLINED`, `APPROVED`) y emitir `sign_in_token` de Clerk — @frg (PR pending)
- [fe] Ruta pública `/payment/success` con polling automático, manejo de rechazo Wompi y auto-login transparente con Clerk ticket — @frg (PR pending) - Features
- [fe] 7-day membership trial — @dev-front (PR #?)
- [fe] Morning readiness check-in — @dev-front (PR #?)
- [fe] Garmin manual sync + mobile bridge + Settings wearables — @dev-front (PR #?)

### Documentation
- [in] Commercial audit for MR Training SaaS monetization — @dev-backend (PR #?)
- [in] Fitness improvement plan v2 closeout (S0–S11 done) — @dev-backend (PR #?)

### Changed
- [in] `.githooks/pre-commit`: restaurados checks rápidos de Go API (`go mod tidy`, `go build`, `go test`) y Web (`pnpm lint`, `pnpm build`) junto con `validate-changelog.sh` — @frg (PR #1)
- [in] Limpieza de CI: eliminado `ci.yml` duplicado, limitado `security-review.yml` a PRs hacia `main` / manual y removido `cache: "pnpm"` roto en `dependency-audit` — @frg (PR #1)
- [fe] Fix `fatigue.test.ts`: pasar `FIXED_NOW` a `balanceByMuscle` y `neglectedMuscles` para evitar deriva por `Date.now()` — @frg (PR #1)
- [mo] Fix `useRunningSync.test.ts`: inicializar `globalThis.navigator` en `setOnline` cuando no existe en entorno Node — @frg (PR #1)
- [mo] Actualización de `apps/mobile/plugins/withAndroidFirebaseAppDistribution.js` — @frg (PR #1)
- [be] gofmt handlers and running service test — @dev-backend (PR #?)

### Other
- [in] Sync pending team changes across api, web, mobile — @dev-backend (PR #?)