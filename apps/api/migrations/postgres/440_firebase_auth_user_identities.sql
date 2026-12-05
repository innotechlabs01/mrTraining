-- Firebase Auth integration: link Firebase UIDs to internal users.
-- A user can have multiple identities (email, google, apple) under one firebase_uid.
-- users.firebase_uid is the Firebase Auth UID (unique per user across providers).
CREATE TABLE IF NOT EXISTS user_identities (
    id             TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    firebase_uid   TEXT NOT NULL,
    provider       TEXT NOT NULL CHECK (provider IN ('email', 'google', 'apple')),
    provider_id    TEXT NOT NULL,
    email          TEXT NOT NULL,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (firebase_uid, provider)
);

CREATE INDEX IF NOT EXISTS idx_user_identities_user_id ON user_identities(user_id);
CREATE INDEX IF NOT EXISTS idx_user_identities_firebase_uid ON user_identities(firebase_uid);
CREATE INDEX IF NOT EXISTS idx_user_identities_provider_id ON user_identities(provider, provider_id);

ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_uid TEXT UNIQUE;
CREATE INDEX IF NOT EXISTS idx_users_firebase_uid ON users(firebase_uid);

ALTER TABLE pending_invites ADD COLUMN IF NOT EXISTS coach_code TEXT UNIQUE;
CREATE INDEX IF NOT EXISTS idx_pending_invites_coach_code ON pending_invites(coach_code);
