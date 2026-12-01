import React, { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider, keepPreviousData } from '@tanstack/react-query';
import { persistQueryClient } from '@tanstack/react-query-persist-client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import { getAuth, getIdToken, signOut } from '@react-native-firebase/auth';
import { AppNavigator } from './Navigation';
import { setOnSessionExpired } from '../infrastructure/auth/firebaseAuth';
import { FirebaseAuthProvider, useFirebaseUser } from '../infrastructure/auth/FirebaseAuthProvider';
import { useAppFonts } from '../shared/theme/fonts';
import { registerBackgroundSync } from '../infrastructure/health/background-sync';
import { initializeCrashlytics } from '../infrastructure/monitoring/crashlytics';
import { registerForPushNotifications } from '../infrastructure/notifications/push';
import {
  createMMKVPersister,
  rqCacheKey,
  shouldDehydrateQuery,
  RQ_CACHE_MAX_AGE,
} from '../infrastructure/storage/queryCachePersister';
import Toast, { toastConfig } from '../shared/components/ui/Toast';
import { OfflineBanner } from '../shared/components/ui/OfflineBanner';
import i18n from '../i18n';
import { I18nextProvider } from 'react-i18next';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 5 * 60 * 1000,
      gcTime: 1000 * 60 * 30,
      placeholderData: keepPreviousData,
    },
    mutations: { retry: 1 },
  },
});

/**
 * Persists the query cache to MMKV under a per-user key (`rq-cache-<userId>`,
 * `rq-cache-anon` pre-auth). On sign-out or account switch, the previous
 * user's in-memory AND persisted cache are dropped. Reacts to the Firebase
 * user becoming null — no per-screen wiring.
 */
function QueryCachePersistor() {
  const { user } = useFirebaseUser();
  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const userId = user?.uid ?? null;

    const prevUserId = prevUserIdRef.current;
    if (prevUserId && prevUserId !== userId) {
      queryClient.clear();
      createMMKVPersister(rqCacheKey(prevUserId)).removeClient();
    }
    prevUserIdRef.current = userId;

    const [unsubscribe, restorePromise] = persistQueryClient({
      queryClient,
      persister: createMMKVPersister(rqCacheKey(userId)),
      maxAge: RQ_CACHE_MAX_AGE,
      dehydrateOptions: { shouldDehydrateQuery },
    });
    void restorePromise;

    return () => unsubscribe();
  }, [user?.uid]);

  return null;
}

// Hold the native splash until FontGate hides it after fonts resolve.
SplashScreen.preventAutoHideAsync().catch(() => {});
initializeCrashlytics();

function FirebaseAuthBootstrap() {
  useEffect(() => {
    // Unrecoverable auth (session dead). RootNavigator reacts to
    // isSignedIn -> false and shows the Auth stack.
    setOnSessionExpired(() => {
      console.warn('[Auth] Session expired — signing out');
      void signOut(getAuth());
    });
  }, []);

  return null;
}

function AppStateRefresh() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && getAuth().currentUser) {
        // Pre-emptive token refresh on foreground. A rejection here is most
        // often a transient network error — it must NOT force a sign-out.
        const user = getAuth().currentUser;
        if (user) {
          getIdToken(user, true).catch((err: unknown) => {
            console.warn('[AppStateRefresh] token refresh failed', err);
          });
        }
      }
    });
    return () => sub.remove();
  }, []);

  return null;
}

function BackgroundSyncRegistrar() {
  useEffect(() => {
    registerBackgroundSync();
    registerForPushNotifications();
  }, []);
  return null;
}

function FontGate({ children }: { children: React.ReactNode }) {
  const fontsReady = useAppFonts();

  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync().catch(() => {});
  }, [fontsReady]);

  if (!fontsReady) {
    return null;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <FontGate>
        <I18nextProvider i18n={i18n}>
          <FirebaseAuthProvider>
            <QueryClientProvider client={queryClient}>
              <SafeAreaProvider>
                <FirebaseAuthBootstrap />
                <QueryCachePersistor />
                <AppStateRefresh />
                <BackgroundSyncRegistrar />
                <AppNavigator />
                <OfflineBanner />
                <Toast config={toastConfig} position="top" visibilityTime={3000} topOffset={56} />
              </SafeAreaProvider>
            </QueryClientProvider>
          </FirebaseAuthProvider>
        </I18nextProvider>
      </FontGate>
    </GestureHandlerRootView>
  );
}
