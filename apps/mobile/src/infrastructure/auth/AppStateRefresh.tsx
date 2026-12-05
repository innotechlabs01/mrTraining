/**
 * AppStateRefresh — on app foreground (`AppState` → `active`), force-refresh
 * the Firebase ID token via `getIdToken(user, true)`.
 *
 * Pre-emptive refresh so the next API request carries a valid token. A
 * rejection here is most often a transient network error — it must NOT force
 * a sign-out; the Firebase SDK keeps the session and retries on next use.
 * Nothing is persisted by this app; no ID token is written to MMKV.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { getAuth, getIdToken } from '@react-native-firebase/auth';

export function AppStateRefresh() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      const user = getAuth().currentUser;
      if (!user) return;
      getIdToken(user, true).catch((err: unknown) => {
        console.warn('[AppStateRefresh] token refresh failed', err);
      });
    });
    return () => sub.remove();
  }, []);

  return null;
}
