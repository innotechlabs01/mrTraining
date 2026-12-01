// Firebase-backed auth hooks: `useUser`, `useAuth`, `useFirebaseSignOut`.
import { getAuth, signOut, type User } from '@react-native-firebase/auth';
import { useFirebaseUser } from './FirebaseAuthProvider';
import { getIdToken, updateProfile } from '@react-native-firebase/auth';
import { updatePasswordForUser } from './updatePassword';

export type FirebaseAuthUser = {
  id: string;
  uid: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  username: string | null;
  imageUrl: string | null;
  photoURL: string | null;
  lastSignInAt: string | null;
  primaryEmailAddress: { emailAddress: string } | null;
  emailAddresses: { emailAddress: string }[];
  update: (data: { firstName?: string; lastName?: string; [k: string]: unknown }) => Promise<unknown>;
  updatePassword: (params: { currentPassword?: string; newPassword?: string }) => Promise<unknown>;
};

function toCompat(u: User | null): FirebaseAuthUser | null {
  if (!u) return null;
  const displayName = u.displayName ?? null;
  const parts = (displayName ?? '').trim().split(/\s+/).filter(Boolean);
  return {
    id: u.uid,
    uid: u.uid,
    email: u.email ?? null,
    firstName: parts[0] ?? null,
    lastName: parts.length > 1 ? parts.slice(1).join(' ') : null,
    fullName: displayName,
    username: displayName,
    imageUrl: u.photoURL ?? null,
    photoURL: u.photoURL ?? null,
    lastSignInAt: u.metadata.lastSignInTime ?? null,
    primaryEmailAddress: u.email ? { emailAddress: u.email } : null,
    emailAddresses: u.email ? [{ emailAddress: u.email }] : [],
    update: async (data: { firstName?: string; lastName?: string; [k: string]: unknown }) => {
      const dn = `${data.firstName ?? ''} ${data.lastName ?? ''}`.trim();
      await updateProfile(u, { displayName: dn || u.displayName });
    },
    updatePassword: async (params: { currentPassword?: string; newPassword?: string }) => {
      if (!params.newPassword) return;
      // Firebase requires a recent login for sensitive ops; re-authenticate
      // with the current password when provided. Surfaces
      // `auth/requires-recent-login` as a typed `RequiresRecentLoginError`.
      await updatePasswordForUser(u, {
        newPassword: params.newPassword,
        ...(params.currentPassword ? { currentPassword: params.currentPassword } : {}),
      });
    },
  };
}

export function useUser(): { user: FirebaseAuthUser | null; isLoaded: boolean } {
  const { user, loaded } = useFirebaseUser();
  return { user: toCompat(user), isLoaded: loaded };
}

export function useAuth(): {
  isSignedIn: boolean;
  isLoaded: boolean;
  userId: string | null;
  signOut: () => Promise<void>;
  getToken: () => Promise<string | null>;
} {
  const { user, loaded } = useFirebaseUser();
  return {
    isSignedIn: !!user,
    isLoaded: loaded,
    userId: user?.uid ?? null,
    signOut: async () => {
      await signOut(getAuth());
    },
    getToken: async () => {
      const u = getAuth().currentUser;
      if (!u) return null;
      try {
        return await getIdToken(u);
      } catch {
        return null;
      }
    },
  };
}

export function useFirebaseSignOut(): { signOut: () => Promise<void> } {
  return {
    signOut: async () => {
      await signOut(getAuth());
    },
  };
}
