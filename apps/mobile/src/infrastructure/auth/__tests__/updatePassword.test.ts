/**
 * updatePasswordForUser — Firebase `auth/requires-recent-login` verification.
 *
 * Firebase rejects sensitive ops (`updatePassword`) when the user hasn't
 * recently signed in. We re-authenticate with the current password when it is
 * available, and surface a typed `RequiresRecentLoginError` carrying the
 * `auth/requires-recent-login` code when Firebase still rejects the op.
 */
import type { User } from '@react-native-firebase/auth';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from '@react-native-firebase/auth';
import {
  REQUIRES_RECENT_LOGIN,
  RequiresRecentLoginError,
  isRequiresRecentLoginError,
  updatePasswordForUser,
} from '../updatePassword';

jest.mock('@react-native-firebase/auth', () => ({
  EmailAuthProvider: {
    credential: jest.fn((email: string, password: string) => ({
      providerId: 'password',
      email,
      password,
    })),
  },
  reauthenticateWithCredential: jest.fn(async () => ({})),
  updatePassword: jest.fn(async () => {}),
}));

const mockCredential = EmailAuthProvider.credential as jest.MockedFunction<
  typeof EmailAuthProvider.credential
>;
const mockReauthenticate = reauthenticateWithCredential as jest.MockedFunction<
  typeof reauthenticateWithCredential
>;
const mockUpdatePassword = updatePassword as jest.MockedFunction<typeof updatePassword>;

function firebaseError(code: string): Error & { code: string } {
  return Object.assign(new Error(code), { code });
}

const user = { uid: 'user-1', email: 'athlete@example.com' } as unknown as User;

beforeEach(() => {
  jest.clearAllMocks();
  mockReauthenticate.mockResolvedValue({} as never);
  mockUpdatePassword.mockResolvedValue(undefined);
});

describe('updatePasswordForUser', () => {
  it('updates the password for the given user', async () => {
    await updatePasswordForUser(user, { newPassword: 'new-secret-123' });

    expect(mockUpdatePassword).toHaveBeenCalledTimes(1);
    expect(mockUpdatePassword).toHaveBeenCalledWith(user, 'new-secret-123');
  });

  it('re-authenticates with the current password before updating when currentPassword is provided', async () => {
    await updatePasswordForUser(user, {
      currentPassword: 'old-secret',
      newPassword: 'new-secret-123',
    });

    // `auth/requires-recent-login` is preempted: re-auth happens BEFORE updatePassword.
    expect(mockCredential).toHaveBeenCalledWith('athlete@example.com', 'old-secret');
    expect(mockReauthenticate).toHaveBeenCalledTimes(1);
    expect(mockReauthenticate).toHaveBeenCalledWith(user, {
      providerId: 'password',
      email: 'athlete@example.com',
      password: 'old-secret',
    });
    expect(mockReauthenticate.mock.invocationCallOrder[0]).toBeLessThan(
      mockUpdatePassword.mock.invocationCallOrder[0],
    );
    expect(mockUpdatePassword).toHaveBeenCalledWith(user, 'new-secret-123');
  });

  it('does not re-authenticate when no currentPassword is provided', async () => {
    await updatePasswordForUser(user, { newPassword: 'new-secret-123' });

    expect(mockReauthenticate).not.toHaveBeenCalled();
    expect(mockCredential).not.toHaveBeenCalled();
  });

  it('propagates re-authentication failure and does not attempt updatePassword', async () => {
    mockReauthenticate.mockRejectedValue(firebaseError('auth/wrong-password'));

    await expect(
      updatePasswordForUser(user, {
        currentPassword: 'wrong-secret',
        newPassword: 'new-secret-123',
      }),
    ).rejects.toMatchObject({ code: 'auth/wrong-password' });

    expect(mockUpdatePassword).not.toHaveBeenCalled();
  });

  it('throws RequiresRecentLoginError when updatePassword rejects with auth/requires-recent-login', async () => {
    mockUpdatePassword.mockRejectedValue(firebaseError(REQUIRES_RECENT_LOGIN));

    const promise = updatePasswordForUser(user, { newPassword: 'new-secret-123' });

    await expect(promise).rejects.toBeInstanceOf(RequiresRecentLoginError);
    await expect(promise).rejects.toMatchObject({ code: REQUIRES_RECENT_LOGIN });
  });

  it('throws RequiresRecentLoginError when auth/requires-recent-login surfaces even after re-authentication', async () => {
    mockUpdatePassword.mockRejectedValue(firebaseError(REQUIRES_RECENT_LOGIN));

    await expect(
      updatePasswordForUser(user, {
        currentPassword: 'old-secret',
        newPassword: 'new-secret-123',
      }),
    ).rejects.toMatchObject({ code: REQUIRES_RECENT_LOGIN, name: 'RequiresRecentLoginError' });

    expect(mockReauthenticate).toHaveBeenCalledTimes(1);
  });

  it('propagates non requires-recent-login errors untouched', async () => {
    const boom = firebaseError('auth/weak-password');
    mockUpdatePassword.mockRejectedValue(boom);

    await expect(updatePasswordForUser(user, { newPassword: 'short' })).rejects.toBe(boom);
  });

  it('refuses to re-authenticate a user without an email address', async () => {
    const noEmail = { uid: 'user-1', email: null } as unknown as User;

    await expect(
      updatePasswordForUser(noEmail, {
        currentPassword: 'old-secret',
        newPassword: 'new-secret-123',
      }),
    ).rejects.toThrow(/email/i);

    expect(mockReauthenticate).not.toHaveBeenCalled();
    expect(mockUpdatePassword).not.toHaveBeenCalled();
  });
});

describe('isRequiresRecentLoginError', () => {
  it('matches errors with code auth/requires-recent-login', () => {
    expect(isRequiresRecentLoginError(firebaseError(REQUIRES_RECENT_LOGIN))).toBe(true);
  });

  it('rejects other Firebase auth error codes', () => {
    expect(isRequiresRecentLoginError(firebaseError('auth/wrong-password'))).toBe(false);
    expect(isRequiresRecentLoginError(firebaseError('auth/invalid-credential'))).toBe(false);
  });

  it('rejects non-error values', () => {
    expect(isRequiresRecentLoginError(null)).toBe(false);
    expect(isRequiresRecentLoginError(undefined)).toBe(false);
    expect(isRequiresRecentLoginError('auth/requires-recent-login')).toBe(false);
    expect(isRequiresRecentLoginError(new Error('auth/requires-recent-login'))).toBe(false);
    expect(isRequiresRecentLoginError({})).toBe(false);
  });
});
