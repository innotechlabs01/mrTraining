## T-001.21 fix-loop security Medium — Go API remediation

### Phase 1: Firebase token revocation (item 1)
- [x] 1a. Change `FirebaseVerifier` interface to `VerifyIDTokenAndCheckRevoked` in `auth.go`
- [x] 1b. Reject revoked tokens with 401 in Firebase path of `Authenticate`
- [x] 1c. Update `fakeFirebaseVerifier` in `auth_firebase_test.go`
- [x] 1d. Update `routeFakeFirebase` in `register_with_code_security_test.go`
- [x] 1e. Add test: revoked Firebase token → 401

### Phase 2: Clerk is_active enforcement (item 2)
- [x] 2a. Add `SetClerkActiveChecker` + enforce `users.is_active=1` in Clerk path
- [x] 2b. Wire checker to `stdlibDB` in `main.go`
- [x] 2c. Add internal unit test for `clerkActiveChecker` (Clerk JWT can't be mocked at middleware level)

### Phase 3: RLS FORCED (item 3)
- [x] 3a. Add `SetCurrentUserIDSetter` + set `app.current_user_id` in RequireAuth (both paths)
- [x] 3b. Wire setter to `stdlibDB` in `main.go`
- [x] 3c. Add test: `app.current_user_id` set after auth
- [x] 3d. Document BYPASSRLS for QA/local pools (CHANGELOG)

### Phase 4: Verify & commit
- [x] 4a. `go build ./...`
- [x] 4b. `go test ./internal/...` green
- [x] 4c. CHANGELOG entries
- [x] 4d. Atomic commit(s) on dev — 95e49d5b + f645941a
