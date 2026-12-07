const authInstance = {
  currentUser: null,
  signOut: async () => {},
  onAuthStateChanged: (cb) => { if (cb) cb(null); return () => {}; },
};
module.exports = {
  __esModule: true,
  getAuth: () => authInstance,
  onAuthStateChanged: (_a, cb) => { if (cb) cb(null); return () => {}; },
  signInWithEmailAndPassword: async () => ({ user: null }),
  createUserWithEmailAndPassword: async () => ({ user: null }),
  signOut: async () => {},
  getIdToken: async () => 'test-token',
  updateProfile: async () => {},
  updatePassword: async () => {},
  sendEmailVerification: async () => {},
  sendPasswordResetEmail: async () => {},
  confirmPasswordReset: async () => {},
  EmailAuthProvider: { credential: () => ({}) },
  GoogleAuthProvider: { credential: () => ({}) },
  AppleAuthProvider: { credential: () => ({}) },
  OAuthProvider: { credential: () => ({}) },
};
