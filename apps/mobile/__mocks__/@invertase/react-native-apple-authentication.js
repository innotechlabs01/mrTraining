module.exports = {
  __esModule: true,
  default: { isSupported: true, performRequest: async () => ({ identityToken: 'apple-identity-token', nonce: 'apple-nonce', user: '', fullName: null, email: null }) },
  AppleRequestOperation: { LOGIN: 1, REFRESH: 2, LOGOUT: 3 },
  AppleRequestScope: { FULL_NAME: 0, EMAIL: 1 },
  appleAuth: { isSupported: true, performRequest: async () => ({ identityToken: 'apple-identity-token', nonce: 'apple-nonce', user: '', fullName: null, email: null }) },
};
