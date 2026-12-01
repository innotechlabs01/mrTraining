/**
 * Firebase Auth Service.
 *
 * T-001: All authentication is Firebase. The Go API receives
 * a Firebase ID token as `Authorization: Bearer <token>`.
 *
 * Export names are Firebase-native; semantics are Firebase.
 */
import { createUserWithEmailAndPassword, getAuth, getIdToken, signInWithEmailAndPassword, signOut } from '@react-native-firebase/auth';

export interface AuthUser {
  id: string;
  email: string;
  full_name: string | null;
  image_url: string | null;
  username: string | null;
  last_sign_in_at: string | null;
  created_at: string;
  token?: string;
}

/** Sign-in with email/password via Firebase. Returns `{ token, user_id, ... }`. */
export async function signInWithPassword(email: string, password: string) {
  const cred = await signInWithEmailAndPassword(getAuth(), email, password);
  const token = await getIdToken(cred.user);
  return {
    token,
    user_id: cred.user.uid,
    id: cred.user.uid,
    full_name: cred.user.displayName ?? null,
    image_url: cred.user.photoURL ?? null,
    username: cred.user.displayName ?? null,
    last_sign_in_at: cred.user.metadata.lastSignInTime ?? null,
    created_at: cred.user.metadata.creationTime ?? new Date().toISOString(),
  };
}

/** Register with email/password via Firebase. Returns `{ token, id, ... }`. */
export async function registerWithPassword(email: string, password: string, fullName?: string) {
  const cred = await createUserWithEmailAndPassword(getAuth(), email, password);
  if (fullName) {
    const { updateProfile } = await import('@react-native-firebase/auth');
    await updateProfile(cred.user, { displayName: fullName });
  }
  const token = await getIdToken(cred.user);
  return {
    token,
    id: cred.user.uid,
    user_id: cred.user.uid,
    image_url: null,
    username: fullName ?? null,
    created_at: cred.user.metadata.creationTime ?? new Date().toISOString(),
  };
}

/** Sign out current Firebase user. */
export async function signOutFromFirebase() {
  await signOut(getAuth());
}

/** Current Firebase user mapped to `AuthUser`, or null. */
export async function getCurrentUserFirebase(): Promise<AuthUser | null> {
  const u = getAuth().currentUser;
  if (!u) return null;
  let token: string | null = null;
  try {
    token = await getIdToken(u);
  } catch {
    token = null;
  }
  return {
    id: u.uid,
    email: u.email ?? '',
    full_name: u.displayName ?? null,
    image_url: u.photoURL ?? null,
    username: u.displayName ?? null,
    last_sign_in_at: u.metadata.lastSignInTime ?? null,
    created_at: u.metadata.creationTime ?? '',
    ...(token ? { token } : {}),
  };
}

/** Firebase ID tokens are already verified by Firebase; `getIdToken` validates. */
export async function verifyTokenForBackend(token: string) {
  // A Firebase ID token returned by getIdToken() is valid for the Go API,
  // which verifies it with Firebase Admin `VerifyIDToken`.
  if (!token) throw new Error('Token inválido');
  return { verified: true, token };
}

/** Cannot check email registry without Firebase Admin. Returns null. */
export async function checkUserExistsByEmail(_email: string): Promise<AuthUser | null> {
  return null;
}
