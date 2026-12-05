/**
 * Firebase session/token model verification (T-001.18 refresh/session):
 *
 * - `getIdToken(user)` fresh per request — no app-level token cache.
 * - forceRefresh `getIdToken(user, true)` for `refreshAuthToken` / `skipCache`.
 * - ID token is NEVER persisted in MMKV; Firebase SDK owns session persistence.
 * - `onAuthStateChanged` session restoration is provided by the SDK (covered
 *   in FirebaseAuthProvider.test); `getAuth().currentUser` is the source of truth.
 */
import type { User } from '@react-native-firebase/auth';
import { getAuth, getIdToken } from '@react-native-firebase/auth';
import { getAuthToken, refreshAuthToken } from '../firebaseAuth';
import { mmkv } from '../../storage/mmkv';

jest.mock('@react-native-firebase/auth', () => ({
  getAuth: jest.fn(),
  getIdToken: jest.fn(),
  signOut: jest.fn(async () => {}),
}));

const mockGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;
const mockGetIdToken = getIdToken as jest.MockedFunction<typeof getIdToken>;

const user = { uid: 'user-1', email: 'athlete@example.com' } as unknown as User;

let mmkvSetSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAuth.mockReturnValue({ currentUser: user } as never);
  mockGetIdToken.mockResolvedValue('fresh-token');
  mmkvSetSpy = jest.spyOn(mmkv, 'set');
});

afterEach(() => {
  mmkvSetSpy.mockRestore();
});

describe('getIdToken freshness', () => {
  it('calls getIdToken(user) on every request — no app-level token cache', async () => {
    mockGetIdToken.mockResolvedValueOnce('token-a').mockResolvedValueOnce('token-b');

    const first = await getAuthToken();
    const second = await getAuthToken();

    expect(first).toBe('token-a');
    expect(second).toBe('token-b');
    expect(mockGetIdToken).toHaveBeenCalledTimes(2);
    expect(mockGetIdToken).toHaveBeenNthCalledWith(1, user);
    expect(mockGetIdToken).toHaveBeenNthCalledWith(2, user);
  });

  it('calls getIdToken(user) without forceRefresh for regular requests', async () => {
    await getAuthToken();

    expect(mockGetIdToken).toHaveBeenCalledWith(user);
    expect(mockGetIdToken).not.toHaveBeenCalledWith(user, true);
  });

  it('returns null when no current user', async () => {
    mockGetAuth.mockReturnValue({ currentUser: null } as never);

    expect(await getAuthToken()).toBeNull();
    expect(mockGetIdToken).not.toHaveBeenCalled();
  });

  it('returns null when getIdToken rejects', async () => {
    mockGetIdToken.mockRejectedValue(new Error('network'));

    expect(await getAuthToken()).toBeNull();
  });
});

describe('forceRefresh', () => {
  it('refreshAuthToken calls getIdToken(user, true)', async () => {
    await refreshAuthToken();

    expect(mockGetIdToken).toHaveBeenCalledWith(user, true);
  });

  it('getAuthToken({ skipCache: true }) calls getIdToken(user, true)', async () => {
    await getAuthToken({ skipCache: true });

    expect(mockGetIdToken).toHaveBeenCalledWith(user, true);
  });
});

describe('no ID token persistence in MMKV', () => {
  it('never writes the ID token (or anything token-like) to MMKV', async () => {
    await getAuthToken();
    await refreshAuthToken();
    await getAuthToken({ skipCache: true });

    expect(mmkvSetSpy).not.toHaveBeenCalled();
    const keys = mmkv.getAllKeys();
    expect(keys.some((k) => /token|auth|firebase/i.test(k))).toBe(false);
  });
});
