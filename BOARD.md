# Team Board — MR Training

## TODO
- [x] T-001.9: dev-database — migración `441_user_identities_rls.sql` (committed 8d0e63c): `ENABLE ROW LEVEL SECURITY` + `GRANT SELECT,INSERT,UPDATE,DELETE ON user_identities TO mr_training_app` + policy. Verificar `migrate-all.sh`.
- [x] T-001.21: dev-backend — fix-loop security Medium (apps/api): (1) Firebase `VerifyIDTokenAndCheckRevoked` + revoked→401; (2) Clerk `users.is_active=1` in RequireAuth; (3) RLS FORCED set `app.current_user_id` in RequireAuth. `go build` + `go test ./internal/...` green. Committed 95e49d5b.
- [ ] T-001.10: dev-backend — poblar `user_identities`: `INSERT ... ON CONFLICT (firebase_uid, provider) DO UPDATE SET email=..., email_verified=..., provider_id=..., updated_at=NOW()`. provider `email|google|apple`.
- [ ] T-001.11: dev-backend — JIT provisioning: si `users` no existe por `firebase_uid`, crear `users(id, email, name, role='athlete', is_active=1, firebase_uid=...)`. No 401. 
- [ ] T-001.12: dev-backend — implementar `POST /api/v1/auth/register-with-code`: body `firebase_uid,email,display_name,coach_code`. Validar `coach_code` en `pending_invites`(status pending, no expirado) o coach autenticado. `users` + `firebase_uid` + `user_identities`. `INSERT INTO coach_athlete_links(coach_id,athlete_id,status='active',is_primary=1) ON CONFLICT DO NOTHING`. `pending_invites.status='accepted'`. Devolver `{userId, role, coachId, coachCodeValid}`. 
- [ ] T-001.13: dev-react-native — llamar `/api/v1/auth/register-with-code` tras `signInWithEmailAndPassword`/`createUserWithEmailAndPassword`/`signInWithCredential` con `coachCode` (deep link `?coachCode=` + cache). Entrar a `AthleteTabs` si `coachId`. Transparente sin pedir código si hay link activo.
- [ ] T-001.14: dev-react-native — quitar restos Clerk mobile: renombrar `clerk.ts`→`firebaseAuth` (repoint imports), `clerkCompat`→nombres Firebase, `clerkApi`→`firebaseApi`, `useClerkAuth`→`useFirebaseAuth`, `ClerkUser`→`AuthUser`, `clerkErrors`→`authErrors`, `getClerkToken`→`getAuthToken`, `setClerkInstance`→remover, `clerkPublishableKey`, `EXPO_PUBLIC_CLERK_*`/`NEXT_PUBLIC_CLERK_*`/`CLERK_PUBLISH_KEY`, `app.json`, `app.config.js`, `.env.qa`, `eas.json`. `tsc`+tests verdes.
- [ ] T-001.15: security-hacker + devops — Firebase secrets: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` en Secret Manager QA (`FIREBASE_SERVICE_ACCOUNT`); no hardcode. `FIREBASE_PROJECT_ID` para `@react-native-firebase/app`.
- [ ] T-001.16: dev-react-native + security — Google nativo: `@react-native-google-signin` + `@react-native-firebase/auth`, `webClientId` (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`), `google-services.json`, Android SHA-1 + SHA-256 en Firebase Console, `googleServicesFile`, `app.config.js`. iOS `GoogleService-Info.plist`. 
- [ ] T-001.17: dev-react-native + security — Apple nativo: `@invertase/react-native-apple-authentication`, iOS Sign in with Apple capability + Apple Developer + Firebase Apple provider. Android `appleAuthAndroid` si se quiere Apple en Moto E20.
- [ ] T-001.18: dev-react-native — refresh/session verificado: `getIdToken(user)` fresco por request; `getIdToken(user,true)` foreground; `onAuthStateChanged` restaura; NO persistir ID token en MMKV. Probar `auth/requires-recent-login` `updatePassword`. `tsc`+tests.
- [ ] T-001.4: dev-front — web link `coachCode`, panel atletas vinculados (solo lectura `coach_athlete_links`).
- [ ] T-001.19: devops — pre-commit `pnpm lint` **68 errors preexistentes** → arreglar (no silenciar). `pnpm build`.
- [ ] T-001.6: qa — **Moto E20 desbloquear PIN** + `npm run android:qa`/`prebuild:qa` rebuild con `FIREBASE_*` + `google-services.qa.json` + Maestro `qa_signin`, registro, coachCode, Google, refresh. **No probado.**
- [ ] T-001.7: code-reviewer — revisar diff.
- [ ] T-001.8: security-hacker — Firebase ID token, secrets, RLS, registration-with-code, no Clerk residue mobile.

## In Progress
- [x] T-UI-1: dev-react-native + ux-ui — Design System Fitness-Pro foundation & P0 shared fixes (tokens pt letterSpacing + shadowOffset + tabular-nums + CVD data-viz, AnimatedPressable haptics, Badge View style fn + error contrast, PrimaryButton error retry + primaryPressed, Card premium variant, ContinueWorkoutCard PlayIcon/ClockIcon contrast, ActivityRings radii, PRCelebrationAnimation worklet fix, RestTimer tabular-nums + i18n, GlassDock active indicator + haptics, ProgressBar/DayStrip motion + tabular-nums).
- [x] T-UI-2: dev-react-native + ux-ui — Gym-floor execution & detail overhaul: fixed `WorkoutDetailScreen` crash + sticky Start CTA; fixed `RepCounter` manual `+` + glyph size; synced `WeightInput`; pinned `WorkoutExecutionScreen` Complete Set CTA + `usePreventRemove`; added `-15s/+15s` pills to `RestOverlay`.
- [x] T-UI-3: dev-react-native + ux-ui — `TodayScreen` + `RunningExecutionScreen` scoreboard: tappable `QuickAction` with SVG icons + `Skeleton.Screen`/retryable error; `RunningExecutionScreen` upgraded to 72pt/32pt `tabular-nums` athletic scoreboard + docked controls.
- [x] T-UI-4: dev-react-native + ux-ui — Unified 5 AthleteTabs: fixed `ProfileScreen` invisible icons + PTR/skeleton; unblocked `RecoveryScreen` manual check-in without watch + 1-tap 1-10 pill grid + 1 CTA rule; fixed `HistoryScreen` 2-CTA violation + 44pt touch target; wired `ProgressScreen` `period` filter + skeleton + horizontal scroll.
- [x] T-UI-5: dev-react-native + ux-ui — First impression & UI hygiene: fixed `OnboardingSlidersScreen` Dynamic Island `skipBtn` inset; full-bleed `WelcomeScreen` hero; replaced 7 TSX emojis with SVG icons; fixed `BadgeUnlockToast` inset/border, `ScreenHeader` sub-variant, `Input` focus forwarding.
- [x] T-UI-7: dev-react-native + ux-ui — Ola 2 Visual Fitness-Pro: `ActivityRings` animados con Reanimated (`withTiming` 800ms), PRs reales (`usePRs`) conectados + eliminado `FlashList` vertical anidado en `TodayScreen`, y normalizado stroke `2px` en `icons/index.tsx`.
- [x] T-UI-8: dev-react-native + ux-ui — Ola 3 Skeleton shimmer fix (`Skeleton.tsx` shimmer standalone + `ShimmerContext` sin doble opacidad), `StatGrid` `empty` prop, y reemplazo de `ActivityIndicator` full-screen por `Skeleton` en `MyTicketsScreen`, `TicketChatScreen`, `MembershipPlansListScreen`.
- [x] T-UI-9: dev-react-native + ux-ui — Ola 3 Higiene de tokens & cohesión de cards: `Paywall.tsx` migrado 100% a `tokens.ts` + `react-native-safe-area-context`, `IntervalTracker.tsx` sin hexes hardcoded, y `SessionListCard.tsx` con `AnimatedPressable` + hápticos.
- [x] T-UI-W1: dev-front + ux-ui — Web Design System & Typography P0 (`apps/web`): fixed `next/font` vars in `globals.css` + `tailwind.config.ts`, unified dark surface ramp with mobile AthletePro (`#0B0F0E`/`#151B19`/`#1C2320`), added CVD-safe `data.teal`/`data.violet`, synced `<Toaster theme="system" />`.
- [x] T-UI-W2: dev-front + ux-ui — Web Primitives WCAG AA (`apps/web`): fixed `Button.tsx` primary contrast (`text-text-inverse` 7.7:1 AAA) + `icon` min target, fixed `Card.tsx` header/footer spacing.
- [x] T-UI-W3: dev-front + ux-ui — Rebrand Panel Admin (`apps/web`): migrated `admin/layout.tsx`, `FitFlowSidebar.tsx`, `FitFlowHeader.tsx` from legacy orange "Fitflow" (`#E07A3D`) to MR Training (`#15AAF2`, semantic surfaces, MR logo, Spanish copy).
- [x] T-UI-W4: dev-front + ux-ui — Coach OS Dashboard & Chrome (`apps/web`): `CoachDashboard.tsx` skeleton + Light/Dark semantic tokens + unified ES + `next/link`; `TopBar.tsx` dynamic route title + ES date + `lg:left-64`; `CoachSidebar.tsx` grouped into 3 sections (`Entrenamiento`, `Negocio`, `Marca y Soporte`).
- [x] T-UI-W5: dev-front + ux-ui — Web Landings (`apps/web`): unified `MR Training` branding, WCAG AA CTAs, real `disabled` button, `LandingPage.tsx` skeleton, removed unloaded `'Oswald'` from `landing.css`.
- [x] T-001.9: dev-database — `441_user_identities_rls.sql` RLS + GRANT (committed 8d0e63c)
- [x] T-001: Migrar auth mobile de Clerk a Firebase (architect done)
- [x] T-001.1: dev-database — migración `440_firebase_auth_user_identities.sql` aplicada + synced (committed 150a863). **Gap:** sin RLS/GRANT `user_identities` → T-001.9.
- [x] T-001.2: dev-backend — `RequireAuth` Firebase ID token→`firebase_uid`→`users.id`, fallback Clerk; Admin SDK `FIREBASE_*` (committed 40044ef). **Gap:** `register-with-code` NO implementado; `user_identities` NO poblado; JIT no crea `users`; `userResolver` devuelve 401 si no existe → T-001.10/11/12.
- [x] T-001.3: dev-react-native — `@clerk/clerk-expo` removido; Firebase Auth modular; `useSignInForm`/`usePasswordReset`; `useFirebaseUser`; `clerkApi`→Firebase; `clerkCompat`; `SocialAuthButtons` Google+Apple; `tsc`+tests verdes. **Gap:** restos Clerk nombre → T-001.14; Google/Apple nativo → T-001.16/17; `register-with-code` no llamado → T-001.13.

## Review
- [ ] T-001: QA <pending> | code-reviewer <pending> | security-hacker <pending>
- [ ] T-UI-6 / T-UI-10: qa — `apps/mobile` verificado: `tsc --noEmit` (0 errores) + `npm test` 113/113 suites (643/643 tests) verdes tras Ola 1, Ola 2 y Ola 3. **Pendiente validación visual en simulador iOS / dispositivo Android real con Maestro** (MCP mobile no disponible en esta sesión).
- [x] T-UI-W6: qa — `apps/web` verificado: `tsc --noEmit` (0 errores), Jest 38/38 suites (282/282 tests) verdes, `pnpm build` (Next.js producción) verde. Listo para USER GATE.

## Done
- [ ]
