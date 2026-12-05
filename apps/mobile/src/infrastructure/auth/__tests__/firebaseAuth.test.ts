/** Unit tests for Firebase-backed auth infra (`firebaseAuth.ts`). */
import {
  getAuthToken,
  refreshAuthToken,
  getAuthUserId,
  setOnSessionExpired,
  getOnSessionExpired,
} from '../firebaseAuth';

describe('Firebase-backed auth', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setOnSessionExpired(null);
  });

  describe('getAuthToken', () => {
    it('returns null when no current user', async () => {
      // mock getAuth() returns { currentUser: null }
      const token = await getAuthToken();
      expect(token).toBeNull();
    });

    it('calls onSessionExpired when token is null', async () => {
      const callback = jest.fn();
      setOnSessionExpired(callback);
      const token = await getAuthToken({ skipCache: true });
      expect(token).toBeNull();
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it('does not call onSessionExpired when callback not registered', async () => {
      const token = await getAuthToken();
      expect(token).toBeNull();
    });
  });

  describe('refreshAuthToken', () => {
    it('returns null when no current user', async () => {
      const token = await refreshAuthToken();
      expect(token).toBeNull();
    });
  });

  describe('getAuthUserId', () => {
    it('returns null when no current user', async () => {
      expect(await getAuthUserId()).toBeNull();
    });
  });

  describe('setOnSessionExpired / getOnSessionExpired', () => {
    it('registers and retrieves callback', () => {
      const callback = jest.fn();
      setOnSessionExpired(callback);
      expect(getOnSessionExpired()).toBe(callback);
    });

    it('returns null when no callback registered', () => {
      setOnSessionExpired(null);
      expect(getOnSessionExpired()).toBeNull();
    });
  });
});
