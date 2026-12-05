import React, { createContext, useContext, useEffect, useState } from 'react';
import { getAuth, onAuthStateChanged, type User } from '@react-native-firebase/auth';

type FirebaseAuthContextValue = {
  user: User | null;
  loaded: boolean;
};

const FirebaseAuthContext = createContext<FirebaseAuthContextValue>({ user: null, loaded: false });

export function FirebaseAuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FirebaseAuthContextValue>({ user: null, loaded: false });

  useEffect(() => {
    const unsub = onAuthStateChanged(getAuth(), (u: User | null) => {
      setState({ user: u, loaded: true });
    });
    return unsub;
  }, []);

  return <FirebaseAuthContext.Provider value={state}>{children}</FirebaseAuthContext.Provider>;
}

export function useFirebaseUser(): FirebaseAuthContextValue {
  return useContext(FirebaseAuthContext);
}
