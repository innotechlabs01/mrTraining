import { getAuth, getIdToken, signOut } from '@react-native-firebase/auth';

// Firebase-backed auth infra. The Firebase SDK owns the session; callers get
// ID tokens (`getAuthToken`, `refreshAuthToken`), the current user id
// (`getAuthUserId`), and session-expiry hooks (`setOnSessionExpired`,
// `getOnSessionExpired`).

type SessionExpiredCallback = () => void;

let onSessionExpired: SessionExpiredCallback | null = null;

export function setOnSessionExpired(cb: SessionExpiredCallback | null) {
  onSessionExpired = cb;
}

export function getOnSessionExpired(): SessionExpiredCallback | null {
  return onSessionExpired;
}

/**
 * Returns a fresh Firebase ID token for the current user.
 * Returns a cached valid token or refreshes automatically; `forceRefresh`
 * requests a new one. On failure returns null.
 */
async function getFreshIdToken(forceRefresh = false): Promise<string | null> {
  const user = getAuth().currentUser;
  if (!user) return null;
  try {
    // Per-request freshness: `getIdToken(user)` returns a valid cached token or
    // refreshes it; `forceRefresh` (`getIdToken(user, true)`) always mints a
    // new one. The token is never persisted by this app (no MMKV writes) —
    // the Firebase SDK owns session persistence.
    return forceRefresh ? await getIdToken(user, true) : await getIdToken(user);
  } catch {
    return null;
  }
}

/**
 * Returns a Firebase ID token, re-derived via `getIdToken(user)` on every
 * call (never persisted); `skipCache` force-refreshes via `getIdToken(user, true)`.
 */
export async function getAuthToken(opts?: { skipCache?: boolean }): Promise<string | null> {
  const token = await getFreshIdToken(opts?.skipCache ?? false);
  if (token === null && onSessionExpired) {
    onSessionExpired();
  }
  return token;
}

export async function refreshAuthToken(): Promise<string | null> {
  return getAuthToken({ skipCache: true });
}

export async function getAuthUserId(): Promise<string | null> {
  return getAuth().currentUser?.uid ?? null;
}

/** Sign out the current Firebase user. */
export async function signOutCurrent(): Promise<void> {
  await signOut(getAuth());
}
