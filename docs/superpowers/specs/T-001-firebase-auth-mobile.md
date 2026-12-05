# Spec T-001: Migrar auth mobile de Clerk a Firebase (email/password, Google, Apple) + registro con coach code

## Estado
- Stage: TODO → IN PROGRESS (architect done)
- Board: BOARD.md
- Approver: usuario (pendiente USER GATE)

## Contexto
- Actualmente mobile usa `@clerk/clerk-expo` con Clerk Dev instance.
- API valida Clerk JWT via `internal/middleware/auth.go`.
- `users.id` = Clerk user ID; `users.role` desde Clerk publicMetadata.
- `coach_athlete_links` ya existe (migración 204).
- `pending_invites` ya existe (migración 204) para invitaciones de coach.

## Objetivo
Reemplazar Clerk en mobile por Firebase Auth soportando tres proveedores:
1. Email / contraseña
2. Google (Gmail)
3. Apple (iCloud)

El atleta se registra con email+password, Google o Apple. El coach comparte un link de descarga con `?coachCode=XXX` anexado. Al registrarse, el código se valida contra un coach y se crea el link en `coach_athlete_links`. El atleta entra directo a `AthleteTabs` sin pedir código nuevamente. El coach en web solo visualiza atletas vinculados (no registra).

## Cambios de base de datos

Nueva migración en `apps/api/migrations/postgres/` con formato `NNN_descripcion.sql`.

### Tabla `user_identities` (vinculación Firebase UID → usuario interno)

```sql
-- user_identities: vincula proveedores de Firebase auth con usuarios internos
-- Un usuario puede tener múltiples identidades (email, google, apple) bajo un mismo firebase_uid
CREATE TABLE IF NOT EXISTS user_identities (
    id                TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    firebase_uid      TEXT NOT NULL,
    provider          TEXT NOT NULL CHECK (provider IN ('email', 'google', 'apple')),
    provider_id       TEXT NOT NULL, -- Google user ID, Apple user ID, o email para email/password
    email             TEXT NOT NULL,
    email_verified    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (firebase_uid, provider)
);

CREATE INDEX IF NOT EXISTS idx_user_identities_user_id ON user_identities(user_id);
CREATE INDEX IF NOT EXISTS idx_user_identities_firebase_uid ON user_identities(firebase_uid);
CREATE INDEX IF NOT EXISTS idx_user_identities_provider_id ON user_identities(provider, provider_id);
```

### Columna `firebase_uid` en `users`

```sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_uid TEXT UNIQUE;
CREATE INDEX IF NOT EXISTS idx_users_firebase_uid ON users(firebase_uid);
```

### Columna `coach_code` en `pending_invites` (códigos de coach compartidos)

```sql
ALTER TABLE pending_invites ADD COLUMN IF NOT EXISTS coach_code TEXT UNIQUE;
CREATE INDEX IF NOT EXISTS idx_pending_invites_coach_code ON pending_invites(coach_code);
```

### Notas de migración
- `firebase_uid` es el UID que genera Firebase Auth (único por usuario sin importar proveedor).
- `user_identities` permite rastrear qué proveedor usó cada usuario y soportar vinculación de múltiples proveedores a una misma cuenta interna.
- `users.id` sigue siendo PK interno; no se rompen FKs existentes.

## Cambios en API Go (`apps/api/`)

### 1. `internal/middleware/auth.go`
- Reemplazar `jwt.Verify` (Clerk) por Firebase `auth.VerifyIDToken`.
- Extraer `sub` del Firebase ID token = `firebase_uid`.
- Buscar `users.id` por `firebase_uid` en tabla `users`.
- Si no existe, crear usuario interno automáticamente (just-in-time provisioning) con `role='athlete'`.
- Rol desde `users.role` (columna existente, no de metadata de Clerk).
- Mantener `UserIDKey`, `AthleteIDKey`, `UserRoleKey`, `SessionClaimsKey` en contexto.

### 2. `internal/middleware/tenant.go`
- `Provisioner.GetUser`: leer datos del usuario desde Firebase Admin SDK en vez de Clerk Backend API.
- `Provisioner.EnsureCoach`: idéntico, crea fila en `coaches` si falta.

### 3. Nuevo endpoint `POST /api/v1/auth/register-with-code`
Body:
```json
{
  "firebase_uid": "string",
  "email": "string",
  "display_name": "string",
  "coach_code": "string"
}
```
Lógica:
1. Verificar que `firebase_uid` exista en `user_identities` (o crearlo just-in-time).
2. Validar `coach_code` contra `pending_invites` (o generar/validar código del coach autenticado).
3. Si el coach existe y está activo, insertar/actualizar `coach_athlete_links(coach_id, athlete_id, status='active')`.
4. Devolver `{ userId, role, coachId, coachCodeValid: boolean }`.

### 4. Endpoint existente `GET /api/v1/athletes/membership/status`
- Ya usa token del auth interceptor; sin cambios de contrato.

### 5. Secrets
- Agregar `FIREBASE_SERVICE_ACCOUNT` (JSON de cuenta de servicio) a Secret Manager QA.
- Nunca hardcodear en código.

## Cambios en Mobile (`apps/mobile/`)

### 1. Dependencias
- Remover `@clerk/clerk-expo`.
- Agregar `@react-native-firebase/auth`, `@react-native-firebase/app`, `@react-native-firebase/google-auth` (para Google), `@react-native-apple-authentication/apple-authentication` (para iCloud/Apple).

### 2. `src/navigation/App.tsx`
- Reemplazar `ClerkProvider` por `FirebaseAuthProvider`.
- Mantener envoltura de sesión y navigation.

### 3. Pantallas de auth
- `SignInScreen`: email + password vía `signInWithEmailAndPassword`.
- `SignUpScreen`: email + password vía `createUserWithEmailAndPassword`.
- `GoogleSignIn`: `signInWithGoogle` (GoogleAuth).
- `AppleSignIn`: `signInWithApple` (AppleAuthentication).
- Después del sign-in exitoso, obtener `getIdToken()` y enviarlo al API en `Authorization: Bearer <token>`.

### 4. Registro con coach code
- Pantalla de registro acepta `coachCode` desde deep link (`?coachCode=XXX`) o entrada manual.
- Al registrar, llamar a `POST /api/v1/auth/register-with-code` con `coachCode`.
- Si el API devuelve `coachId`, guardar en MMKV y navegar directo a `AthleteTabs`.
- Si no hay `coachCode` válido, mostrar pantalla de selección/vínculo de coach (opcional, no bloqueante).

### 5. `infrastructure/api/client.ts`
- Interceptor de auth: obtener Firebase ID token y enviar en header `Authorization: Bearer <token>`.

### 6. `coachCodeCache.ts`
- Mantener caché MMKV pero ahora se resuelve desde la respuesta del API al hacer login (coachId vinculado).
- Si `coachId` presente en respuesta, navegar directo a `AthleteTabs` sin pedir código.

## Cambios en Web (`apps/web/`)

### 1. Generación de link de descarga
- El coach puede generar un link: `https://mr-training.vercel.app/download?coachCode=<codigo>` o similar.
- El código se almacena en `pending_invites.coach_code` con `status='pending'` y expiración.

### 2. Panel de atletas vinculados (solo lectura)
- Coach ve lista de atletas vinculados vía `coach_athlete_links`.
- El atleta se registra solo (mobile); coach no crea usuarios.
- Web no necesita migrar a Firebase para sus propios usuarios (coaches pueden seguir con Clerk o migrar por separado).

## Flujo completo (atleta)

```
App launch → Firebase session check
  ├─ No session → SignIn / SignUp screen (email/password, Google, Apple)
  │   ├─ Con coachCode válido → registro + link coach_athlete_links → AthleteTabs directo
  │   └─ Sin coachCode → registro → pantalla de vínculo opcional → AthleteTabs
  └─ Has session → API /auth/me devuelve { userId, role, coachId? }
       ├─ role=coach → CoachTabs
       └─ role=athlete + coachId presente → AthleteTabs directo (sin coach code)
       └─ role=athlete + sin coach → pantalla de vínculo (coach code)
```

## Flujo completo (coach)

```
Coach en web → genera link con coachCode → comparte con atleta
Coach en web → panel de atletas vinculados (solo lectura, desde coach_athlete_links)
```

## Criterios de aceptación

1. [ ] Un atleta se registra con email+password en mobile y obtiene sesión válida.
2. [ ] Un atleta se registra con Google (Gmail) y obtiene sesión válida.
3. [ ] Un atleta se registra con Apple (iCloud) y obtiene sesión válida.
4. [ ] Un atleta registrándose con `coachCode` válido queda vinculado al coach en `coach_athlete_links`.
5. [ ] Un atleta con coach vinculado entra directo a `AthleteTabs` sin ver pantalla de código.
6. [ ] El API valida Firebase ID token y rechaza tokens inválidos con 401.
7. [ ] El coach en web ve al atleta vinculado en su panel (solo lectura).
8. [ ] Migración SQL aplica sobre base vacía y sobre base existente sin perder datos.
9. [ ] `go build ./...` y `go test ./...` pasan en API.
10. [ ] `npm test` y `npm run typecheck` pasan en mobile.
11. [ ] Pruebas Maestro en Moto E20: registro, login, flujo con coach code.

## Riesgos
- Doble auth durante transición (web Clerk, mobile Firebase). Coexistencia temporal aceptada.
- Usuarios existentes con `id` = Clerk ID: migración debe vincular `firebase_uid` al `id` existente, no crear duplicado.
- Firebase UID único por usuario; múltiples proveedores comparten el mismo `firebase_uid`.

## Archivos afectados
- `apps/api/migrations/postgres/NNN_firebase_auth.sql` (nuevo)
- `apps/api/internal/middleware/auth.go`
- `apps/api/internal/middleware/tenant.go`
- `apps/api/internal/...` nuevos handlers de registro
- `apps/mobile/src/navigation/App.tsx`
- `apps/mobile/src/features/auth/presentation/screens/*`
- `apps/mobile/src/infrastructure/api/client.ts`
- `apps/mobile/src/features/auth/services/clerkApi.ts` (reemplazar por firebaseApi.ts)
- `apps/mobile/src/features/auth/presentation/screens/coachCodeCache.ts`
- `apps/web/...` (link con coachCode, panel atletas)
