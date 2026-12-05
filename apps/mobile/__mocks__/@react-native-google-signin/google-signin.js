module.exports = {
  __esModule: true,
  GoogleSignin: {
    configure: () => {},
    hasPlayServices: async () => true,
    signIn: async () => ({ type: 'success', data: { idToken: 'google-id-token', user: {}, serverAuthCode: null, scopes: [] } }),
    getTokens: async () => ({ accessToken: 'google-access-token', idToken: 'google-id-token' }),
    signOut: async () => null,
  },
};
