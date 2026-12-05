/**
 * Firebase-compliant `updatePassword`.
 *
 * Firebase rejects sensitive operations (`updatePassword`, email change, ...)
 * when the user hasn't recently signed in: error code
 * `auth/requires-recent-login`. Two defenses here:
 *
 * 1. When the caller has the current password, re-authenticate with
 *    `reauthenticateWithCredential(EmailAuthProvider.credential(email, currentPassword))`
 *    BEFORE calling `updatePassword`, so `auth/requires-recent-login` can't fire.
 * 2. If `updatePassword` still rejects with `auth/requires-recent-login`
 *    (e.g. no current password available, session not recent enough), surface a
 *    typed `RequiresRecentLoginError` preserving `code` so callers can prompt
 *    re-authentication instead of showing a raw SDK error.
 *
 * No password is persisted; no token is written to MMKV — the Firebase SDK
 * owns the session.
 */
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  type User,
} from '@react-native-firebase/auth';

/** Firebase error code for sensitive ops needing a recent sign-in. */
export const REQUIRES_RECENT_LOGIN = 'auth/requires-recent-login';

/** Raised when Firebase rejects `updatePassword` with `auth/requires-recent-login`. */
export class RequiresRecentLoginError extends Error {
  readonly code = REQUIRES_RECENT_LOGIN;
  readonly cause?: unknown;

  constructor(message = 'Re-authentication required to change password.', cause?: unknown) {
    super(message);
    this.name = 'RequiresRecentLoginError';
    if (cause !== undefined) this.cause = cause;
  }
}

export type UpdatePasswordParams = {
  /** Current password — used to re-authenticate before the sensitive op. */
  currentPassword?: string;
  newPassword: string;
};

/** True when `err` is a Firebase error with code `auth/requires-recent-login`. */
export function isRequiresRecentLoginError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    (err as { code?: unknown }).code === REQUIRES_RECENT_LOGIN
  );
}

/** Update `user`'s password, re-authenticating first when `currentPassword` is given. */
export async function updatePasswordForUser(user: User, params: UpdatePasswordParams): Promise<void> {
  const { currentPassword, newPassword } = params;

  // Preempt `auth/requires-recent-login`: prove a recent credential before
  // the sensitive op. Re-authentication failure (e.g. wrong current password)
  // propagates and `updatePassword` is never attempted.
  if (currentPassword) {
    await reauthenticateWithCurrentPassword(user, currentPassword);
  }

  try {
    await updatePassword(user, newPassword);
  } catch (err) {
    if (isRequiresRecentLoginError(err)) {
      throw new RequiresRecentLoginError(undefined, err);
    }
    throw err;
  }
}

async function reauthenticateWithCurrentPassword(user: User, currentPassword: string): Promise<void> {
  const email = user.email;
  if (!email) {
    throw new Error('Cannot re-authenticate a user without an email address.');
  }
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(email, currentPassword));
}
