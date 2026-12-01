/**
 * `useUser().updatePassword` — Firebase `auth/requires-recent-login` flow
 * through the compat layer (`firebaseAuthHooks.ts` → `updatePasswordForUser`).
 */
import { renderHook } from '@testing-library/react-native';
import type { User } from '@react-native-firebase/auth';
import { reauthenticateWithCredential, updatePassword } from '@react-native-firebase/auth';
import { useUser } from '../firebaseAuthHooks';
import { REQUIRES_RECENT_LOGIN, RequiresRecentLoginError } from '../updatePassword';

const fakeUser = {
  uid: 'user-1',
  email: 'athlete@example.com',
  displayName: 'Athlete',
  photoURL: null,
  metadata: { lastSignInTime: null },
} as unknown as User;

jest.mock('@react-native-firebase/auth', () => ({
  getAuth: () => ({ currentUser: null }),
  signOut: jest.fn(async () => {}),
  getIdToken: jest.fn(async () => 'token'),
  updateProfile: jest.fn(async () => {}),
  updatePassword: jest.fn(async () => {}),
  reauthenticateWithCredential: jest.fn(async () => ({})),
  EmailAuthProvider: {
    credential: jest.fn((email: string, password: string) => ({ providerId: 'password', email, password })),
  },
}));

jest.mock('../FirebaseAuthProvider', () => ({
  useFirebaseUser: () => ({ user: fakeUser, loaded: true }),
}));

const mockUpdatePassword = updatePassword as jest.MockedFunction<typeof updatePassword>;
const mockReauthenticate = reauthenticateWithCredential as jest.MockedFunction<
  typeof reauthenticateWithCredential
>;

beforeEach(() => {
  jest.clearAllMocks();
  mockUpdatePassword.mockResolvedValue(undefined);
  mockReauthenticate.mockResolvedValue({} as never);
});

describe('useUser().updatePassword', () => {
  it('re-authenticates with currentPassword and updates the password', async () => {
    const { result } = renderHook(() => useUser());

    await result.current.user?.updatePassword({
      currentPassword: 'old-secret',
      newPassword: 'new-secret-123',
    });

    expect(mockReauthenticate).toHaveBeenCalledWith(fakeUser, {
      providerId: 'password',
      email: 'athlete@example.com',
      password: 'old-secret',
    });
    expect(mockUpdatePassword).toHaveBeenCalledWith(fakeUser, 'new-secret-123');
  });

  it('surfaces auth/requires-recent-login as RequiresRecentLoginError', async () => {
    mockUpdatePassword.mockRejectedValue(Object.assign(new Error('recent login'), { code: REQUIRES_RECENT_LOGIN }));

    const { result } = renderHook(() => useUser());

    await expect(
      result.current.user?.updatePassword({ newPassword: 'new-secret-123' }),
    ).rejects.toBeInstanceOf(RequiresRecentLoginError);
  });

  it('is a no-op when newPassword is empty', async () => {
    const { result } = renderHook(() => useUser());

    await result.current.user?.updatePassword({ currentPassword: 'old-secret' });

    expect(mockUpdatePassword).not.toHaveBeenCalled();
    expect(mockReauthenticate).not.toHaveBeenCalled();
  });
});
