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
    return await getIdToken(user, forceRefresh);
  } catch {
    return null;
  }
}

/** Returns a Firebase ID token, cached or force-refreshed via `skipCache`. */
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
