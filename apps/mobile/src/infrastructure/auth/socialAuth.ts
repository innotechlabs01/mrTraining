// Google + Apple sign-in via Firebase Auth.
// NOTE: requires native setup that cannot be verified here:
//  - Android: google-services.json + app SHA-1 in Firebase Console + webClientId
//  - iOS: GoogleService-Info.plist + URL schemes; Apple: Sign in with Apple capability
import { AppleAuthProvider, GoogleAuthProvider, getAuth, signInWithCredential } from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import appleAuth, { AppleRequestOperation, AppleRequestScope } from '@invertase/react-native-apple-authentication';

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

/** Apple Sign-In → Firebase credential. */
export async function signInWithApple(): Promise<SocialUser> {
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
