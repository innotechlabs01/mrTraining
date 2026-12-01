import { signInWithGoogle, signInWithApple } from '../socialAuth';

jest.mock('@react-native-firebase/auth', () => ({
  __esModule: true,
  getAuth: () => ({ currentUser: null }),
  GoogleAuthProvider: { credential: (idToken: string, accessToken?: string) => ({ providerId: 'google.com', idToken, accessToken }) },
  AppleAuthProvider: { credential: (token: string, secret?: string) => ({ providerId: 'apple.com', token, secret }) },
  signInWithCredential: jest.fn(async () => ({ user: { uid: 'uid-1' } })),
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(async () => ({ type: 'success', data: { idToken: 'g-id', user: {}, serverAuthCode: null, scopes: [] } })),
    getTokens: jest.fn(async () => ({ accessToken: 'g-access', idToken: 'g-id' })),
  },
}));
jest.mock('@invertase/react-native-apple-authentication', () => ({
  __esModule: true,
  appleAuth: { isSupported: true, performRequest: jest.fn(async () => ({ identityToken: 'a-id', nonce: 'a-nonce', user: '', fullName: null, email: null })) },
  AppleRequestOperation: { LOGIN: 1 },
  AppleRequestScope: { FULL_NAME: 1, EMAIL: 0 },
}));

test('signInWithGoogle signs in with Firebase credential from Google idToken', async () => {
  const { signInWithCredential } = jest.requireMock('@react-native-firebase/auth');
  const res = await signInWithGoogle('web-client-id');
  expect(res.uid).toBe('uid-1');
  expect(signInWithCredential).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ providerId: 'google.com', idToken: 'g-id' }));
});

test('signInWithApple signs in with Firebase credential from Apple identityToken', async () => {
  const { signInWithCredential } = jest.requireMock('@react-native-firebase/auth');
  const res = await signInWithApple();
  expect(res.uid).toBe('uid-1');
  expect(signInWithCredential).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ providerId: 'apple.com', token: 'a-id', secret: 'a-nonce' }));
});

test('signInWithApple requests LOGIN with FULL_NAME + EMAIL scopes', async () => {
  const appleAuth = jest.requireMock('@invertase/react-native-apple-authentication').appleAuth;
  await signInWithApple();
  expect(appleAuth.performRequest).toHaveBeenCalledWith({ requestedOperation: 1, requestedScopes: [1, 0] });
});

test('signInWithApple throws when Apple returns no identityToken', async () => {
  const appleAuth = jest.requireMock('@invertase/react-native-apple-authentication').appleAuth;
  appleAuth.performRequest.mockResolvedValueOnce({ identityToken: null, nonce: 'a-nonce', user: '', fullName: null, email: null });
  await expect(signInWithApple()).rejects.toThrow('no identityToken');
});

test('signInWithApple throws when Apple sign-in is not supported (not iOS 13+)', async () => {
  const appleAuth = jest.requireMock('@invertase/react-native-apple-authentication').appleAuth;
  appleAuth.isSupported = false;
  await expect(signInWithApple()).rejects.toThrow('only supported on iOS');
  appleAuth.isSupported = true;
});
