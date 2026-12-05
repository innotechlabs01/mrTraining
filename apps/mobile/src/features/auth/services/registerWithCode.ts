/**
 * registerWithCode — mobile client for POST /api/v1/auth/register-with-code (T-001.12/T-001.13).
 *
 * Called after every successful Firebase auth path
 * (`signInWithEmailAndPassword`, `createUserWithEmailAndPassword`,
 * `signInWithCredential`, social). The Go API already receives a fresh
 * Firebase ID token as `Authorization: Bearer <token>` via smartClient;
 * nothing extra is attached here.
 *
 * Coach code resolution order:
 *   1. explicit `coachCode` argument (trimmed),
 *   2. cached code from `cacheCoachCode` (e.g. deep link `?coachCode=`),
 *   3. none → empty string (backend reports `coachCodeValid=false`).
 *
 * A resolved code is persisted via `cacheCoachCode` so later sign-ins stay
 * transparent. Registration is best-effort: failures are logged and reported
 * as `null` — they never block authentication, onboarding, or accept-invite.
 */

import { smartClient } from '@infrastructure/api/client';
import type { User } from '@react-native-firebase/auth';
import {
  cacheCoachCode,
  getCachedCoachCode,
} from '@features/auth/presentation/screens/coachCodeCache';

/** Response payload of POST /api/v1/auth/register-with-code (Go: authregister.Result). */
export type RegisterWithCodeResult = {
  userId: string;
  role: string;
  /** Linked coach id, or null when no coach link was created. */
  coachId: string | null;
  coachCodeValid: boolean;
};

/** JSON body sent to the backend (snake_case per Go contract). */
export type RegisterWithCodeBody = {
  firebase_uid: string;
  email: string;
  display_name: string;
  coach_code: string;
};

/** Firebase user fields needed to build the request. */
export type FirebaseAuthUser = Pick<User, 'uid' | 'email' | 'displayName'>;

const REGISTER_WITH_CODE_ENDPOINT = '/auth/register-with-code';

/** Trim + uppercase, matching backend `NormalizeCoachCode`. */
export function normalizeCoachCode(code: string): string {
  return code.trim().toUpperCase();
}

/** Raw POST. Throws on transport/HTTP errors; callers decide whether to swallow. */
export async function postRegisterWithCode(body: RegisterWithCodeBody): Promise<RegisterWithCodeResult> {
  const { data } = await smartClient.post<RegisterWithCodeResult>(REGISTER_WITH_CODE_ENDPOINT, body);
  return data;
}

/**
 * Resolve the coach code to send: explicit value wins, then the cached
 * (deep-link / previously used) code, else null.
 */
export async function resolveCoachCode(explicit?: string | null): Promise<string | null> {
  const fromArg = explicit?.trim();
  if (fromArg) return normalizeCoachCode(fromArg);
  const cached = await getCachedCoachCode();
  const fromCache = cached?.trim();
  return fromCache ? normalizeCoachCode(fromCache) : null;
}

/**
 * Build the request body for a Firebase user. `firebase_uid` is required;
 * email/display_name default to empty strings (backend requires email).
 */
export function buildRegisterWithCodeBody(
  user: FirebaseAuthUser,
  coachCode: string | null,
): RegisterWithCodeBody {
  return {
    firebase_uid: user.uid,
    email: user.email?.trim() ?? '',
    display_name: user.displayName?.trim() ?? '',
    coach_code: coachCode ?? '',
  };
}

/**
 * Register a freshly authenticated Firebase user with the backend,
 * linking a coach when a valid code is available.
 *
 * Returns the backend `Result`, or `null` when the call fails
 * (registration is best-effort; auth is never blocked).
 */
export async function registerFirebaseUserWithCoachCode(
  user: FirebaseAuthUser,
  coachCode?: string | null,
): Promise<RegisterWithCodeResult | null> {
  try {
    const resolvedCode = await resolveCoachCode(coachCode);
    if (resolvedCode) {
      // Persist for transparent re-sign-in + no re-asking later.
      cacheCoachCode(resolvedCode);
    }
    const body = buildRegisterWithCodeBody(user, resolvedCode);
    return await postRegisterWithCode(body);
  } catch (err) {
    console.error('[auth] register-with-code failed:', err);
    return null;
  }
}
