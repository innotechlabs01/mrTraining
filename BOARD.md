# Team Board — MR Training

## TODO
- [ ] T-001.6: qa — **Moto E20 desbloquear PIN** + `npm run android:qa`/`prebuild:qa` rebuild con `FIREBASE_*` + `google-services.qa.json` + Maestro `qa_signin`, registro, coachCode, Google, refresh. **BLOCKED: sin dispositivo Android (`adb devices` vacío) ni simulador iOS booted.**

## In Progress
- [x] T-UI-1: dev-react-native + ux-ui — Design System Fitness-Pro foundation & P0 shared fixes (tokens pt letterSpacing + shadowOffset + tabular-nums + CVD data-viz, AnimatedPressable haptics, Badge View style fn + error contrast, PrimaryButton error retry + primaryPressed, Card premium variant, ContinueWorkoutCard PlayIcon/ClockIcon contrast, ActivityRings radii, PRCelebrationAnimation worklet fix, RestTimer tabular-nums + i18n, GlassDock active indicator + haptics, ProgressBar/DayStrip motion + tabular-nums).
- [x] T-UI-2: dev-react-native + ux-ui — Gym-floor execution & detail overhaul: fixed `WorkoutDetailScreen` crash + sticky Start CTA; fixed `RepCounter` manual `+` + glyph size; synced `WeightInput`; pinned `WorkoutExecutionScreen` Complete Set CTA + `usePreventRemove`; added `-15s/+15s` pills to `RestOverlay`.
- [x] T-UI-3: dev-react-native + ux-ui — `TodayScreen` + `RunningExecutionScreen` scoreboard: tappable `QuickAction` with SVG icons + `Skeleton.Screen`/retryable error; `RunningExecutionScreen` upgraded to 72pt/32pt `tabular-nums` athletic scoreboard + docked controls.
- [x] T-UI-4: dev-react-native + ux-ui — Unified 5 AthleteTabs: fixed `ProfileScreen` invisible icons + PTR/skeleton; unblocked `RecoveryScreen` manual check-in without watch + 1-tap 1-10 pill grid + 1 CTA rule; fixed `HistoryScreen` 2-CTA violation + 44pt touch target; wired `ProgressScreen` `period` filter + skeleton + horizontal scroll.
- [x] T-UI-5: dev-react-native + ux-ui — First impression & UI hygiene: fixed `OnboardingSlidersScreen` Dynamic Island `skipBtn` inset; full-bleed `WelcomeScreen` hero; replaced 7 TSX emojis with SVG icons; fixed `BadgeUnlockToast` inset/border, `ScreenHeader` sub-variant, `Input` focus forwarding.
- [x] T-UI-7: dev-react-native + ux-ui — Ola 2 Visual Fitness-Pro: `ActivityRings` animados con Reanimated (`withTiming` 800ms), PRs reales (`usePRs`) conectados + eliminado `FlashList` vertical anidado en `TodayScreen`, y normalizado stroke `2px` en `icons/index.tsx`.
- [x] T-UI-8: dev-react-native + ux-ui — Ola 3 Skeleton shimmer fix (`Skeleton.tsx` shimmer standalone + `ShimmerContext` sin doble opacidad), `StatGrid` `empty` prop, y reemplazo de `ActivityIndicator` full-screen por `Skeleton` en `MyTicketsScreen`, `TicketChatScreen`, `MembershipPlansListScreen`.
- [x] T-UI-9: dev-react-native + ux-ui — Ola 3 Higiene de tokens & cohesión de cards: `Paywall.tsx` migrado 100% a `tokens.ts` + `react-native-safe-area-context`, `IntervalTracker.tsx` sin hexes hardcoded, y `SessionListCard.tsx` con `AnimatedPressable` + hápticos.
- [x] T-001: Migrar auth mobile de Clerk a Firebase (código completo en API, Mobile y Web; pendiente QA en device físico T-001.6).
- [x] T-001.1 / T-001.9: dev-database — migraciones `440_firebase_auth_user_identities.sql` y `441_user_identities_rls.sql` (RLS + GRANT `mr_training_app`) aplicadas y sincronizadas.
- [x] T-001.2 / T-001.10 / T-001.11 / T-001.12 / T-001.21: dev-backend — Firebase `VerifyIDTokenAndCheckRevoked`, JIT provisioning `users`→`user_identities`, `POST /api/v1/auth/register-with-code` (F1/F2), Clerk `is_active=1`, RLS `app.current_user_id`.
- [x] T-001.3 / T-001.13 / T-001.14 / T-001.16 / T-001.17 / T-001.18 / T-001.19: dev-react-native — Firebase Auth modular, `register-with-code` + deep link `?coachCode=` + `sendEmailVerification`, 0 restos Clerk (incl. `.env.qa`), Google/Apple nativo + dark-first `SocialAuthButtons`, `AppStateRefresh`, 0 lint errors.
- [x] T-001.4: dev-front + dev-backend — web link `download?coachCode=<code>`, `POST /api/v1/coach/pending-invites` y panel atletas vinculados solo lectura (`/coach/atletas-vinculados`).
- [x] T-001.15: devops + security-hacker — secretos Firebase QA cableados desde Secret Manager (`de3ee56d`).

## Review
- [x] T-001.7: code-reviewer — revisión completa de API (`auth.go`, `firebase.go`, `identity.go`, `register_with_code.go`, `main.go`), Mobile (`firebaseAuth.ts`, `socialAuth.ts`, `registerWithCode.ts`, `useSignInForm.ts`, `SocialAuthButtons.tsx`, `AppStateRefresh.tsx`) y Web (`coachInviteLink.ts`, `LinkedAthletesPanel.tsx`). Fixes aplicados: `sendEmailVerification` en sign-up y estilos dark-first en `SocialAuthButtons`.
- [x] T-001.8: security-hacker — verificado `VerifyIDTokenAndCheckRevoked`, `email_verified` gate, identidad derivada del token (nunca del body), RLS `app.current_user_id` + `user_identities`, sin ID tokens en MMKV, y eliminado último resto `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` de `.env.qa`.
- [ ] T-001.6: qa — **BLOCKED**: requiere Moto E20 / simulador iOS conectado para ejecutar `maestro/flows/qa_signin.yaml` + registro + coachCode + Google + refresh.
- [ ] T-UI-6 / T-UI-10: qa — `apps/mobile` verificado: `tsc --noEmit` (0 errores) + `npm test` 115/115 suites verdes tras Ola 1, Ola 2 y Ola 3. **BLOCKED: pendiente validación visual en simulador iOS / dispositivo Android real con Maestro** (MCP mobile no disponible en esta sesión).

## Done
- [x] T-UI-W1: dev-front + ux-ui — Web Design System & Typography P0 (`apps/web`): fixed `next/font` vars in `globals.css` + `tailwind.config.ts`, unified dark surface ramp with mobile AthletePro (`#0B0F0E`/`#151B19`/`#1C2320`), added CVD-safe `data.teal`/`data.violet`, synced `<Toaster theme="system" />`. (Approved)
- [x] T-UI-W2: dev-front + ux-ui — Web Primitives WCAG AA (`apps/web`): fixed `Button.tsx` primary contrast (`text-text-inverse` 7.7:1 AAA) + `icon` min target, fixed `Card.tsx` header/footer spacing. (Approved)
- [x] T-UI-W3: dev-front + ux-ui — Rebrand Panel Admin (`apps/web`): migrated `admin/layout.tsx`, `FitFlowSidebar.tsx`, `FitFlowHeader.tsx` from legacy orange "Fitflow" (`#E07A3D`) to MR Training (`#15AAF2`, semantic surfaces, MR logo, Spanish copy). (Approved)
- [x] T-UI-W4: dev-front + ux-ui — Coach OS Dashboard & Chrome (`apps/web`): `CoachDashboard.tsx` skeleton + Light/Dark semantic tokens + unified ES + `next/link`; `TopBar.tsx` dynamic route title + ES date + `lg:left-64`; `CoachSidebar.tsx` grouped into 3 sections (`Entrenamiento`, `Negocio`, `Marca y Soporte`). (Approved)
- [x] T-UI-W5: dev-front + ux-ui — Web Landings (`apps/web`): unified `MR Training` branding, WCAG AA CTAs, real `disabled` button, `LandingPage.tsx` skeleton, removed unloaded `'Oswald'` from `landing.css`. (Approved)
- [x] T-UI-W6: qa — `apps/web` verificado: `tsc --noEmit` (0 errores), Jest 39/39 suites verdes, `pnpm build` (Next.js producción) verde. (Approved)
- [x] T-UI-W7: dev-front + ux-ui — Web UI cleanup: zero `#FF6B00`/`#E07A3D`/`Fitflow` leftovers across `apps/web`. (Approved)
- [x] T-ARCH-1 / T-ARCH-3: architect + dev-front — Retirado `@libsql/client` sin uso de `apps/web/package.json`; creados contratos Zod Go↔Web (`apps/web/src/features/shared/api/contracts.ts`) + 6 contract tests (`contracts.test.ts`). (Approved)
- [x] T-ARCH-2: dev-backend + qa — Go API unit tests añadidos para 5 paquetes sin cobertura (`alert`, `checkin`, `dashboard`, `routine`, `store`) — todos verdes. (Approved)
- [x] T-ARCH-4: qa + dev-react-native — Estandarizar E2E core: añadidos `testID` estables (`recovery-score-*`, `running-scoreboard`, `workout-execution-footer`) + 3 flujos Maestro E2E (`workout_execution.yaml`, `recovery_checkin.yaml`, `running_scoreboard.yaml`). (Approved)
- [x] T-ARCH-5: dev-react-native — Extraídos helpers puros de `EventsScreen` y `HistoryScreen` (-424 LOC) en `eventsScreenHelpers.ts` y `historyScreenHelpers.ts` + 47 unit tests verdes. (Approved)
- [x] T-ARCH-6: dev-backend + qa — Seed QA idempotente PostgreSQL (`scripts/seed-qa.sql` + `scripts/seed-qa.sh`, `ON CONFLICT DO NOTHING`, bloqueo contra producción). (Approved)
