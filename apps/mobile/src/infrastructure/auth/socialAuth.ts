// Google + Apple sign-in via Firebase Auth.
// NOTE: requires native setup that cannot be verified here:
//  - Android: google-services.json + app SHA-1 in Firebase Console + webClientId
//  - iOS: GoogleService-Info.plist + URL schemes; Apple: Sign in with Apple capability
import { AppleAuthProvider, GoogleAuthProvider, getAuth, signInWithCredential } from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { appleAuth, AppleRequestOperation, AppleRequestScope } from '@invertase/react-native-apple-authentication';

export type SocialUser = { uid: string };

/** Google Sign-In → Firebase credential. `webClientId` = Firebase Web OAuth client ID. */
export async function signInWithGoogle(webClientId: string): Promise<SocialUser> {
  GoogleSignin.configure({ webClientId });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const resp = await GoogleSignin.signIn();
  if (resp.type !== 'success') {
    throw new Error('Google sign-in cancelled');
  }
  const idToken = resp.data.idToken;
  if (!idToken) throw new Error('Google sign-in: no idToken');
  let accessToken: string | null = null;
  try {
    const tokens = await GoogleSignin.getTokens();
    accessToken = tokens.accessToken ?? null;
  } catch {
    accessToken = null;
  }
  const credential = GoogleAuthProvider.credential(idToken, accessToken);
  const result = await signInWithCredential(getAuth(), credential);
  return { uid: result.user.uid };
}

/**
 * Apple Sign-In → Firebase credential.
 *
 * iOS only (`appleAuth.isSupported`; iOS 13+, requires the Sign in with Apple
 * entitlement — see docs/mobile/apple-native-signin.md). Android has an
 * optional `appleAuthAndroid` path in @invertase/react-native-apple-authentication
 * that is intentionally NOT wired here (requires Apple Service ID + web flow).
 *
 * Nonce: invertase generates a raw nonce per request (`nonceEnabled`, default
 * true); `appleResponse.nonce` is that raw nonce and is passed to Firebase,
 * which hashes it to verify the Apple identity token. `identityToken` itself
 * is verified by Firebase against Apple's keys — never trust it client-side.
 */
export async function signInWithApple(): Promise<SocialUser> {
  if (!appleAuth.isSupported) {
    throw new Error('Apple sign-in is only supported on iOS 13+ with the Sign in with Apple capability');
  }
  const appleResponse = await appleAuth.performRequest({
    requestedOperation: AppleRequestOperation.LOGIN,
    requestedScopes: [AppleRequestScope.FULL_NAME, AppleRequestScope.EMAIL],
  });
  const identityToken = appleResponse.identityToken;
  if (!identityToken) throw new Error('Apple sign-in: no identityToken');
  const credential = AppleAuthProvider.credential(identityToken, appleResponse.nonce);
  const result = await signInWithCredential(getAuth(), credential);
  return { uid: result.user.uid };
}
