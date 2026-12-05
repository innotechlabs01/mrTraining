-- 441_user_identities_rls.sql
-- T-001.9: enable Row Level Security on public.user_identities (created in
-- 440_firebase_auth_user_identities.sql) and grant the application role.
--
-- user_identities has no organization_id / coach_id tenant column, so RLS is
-- scoped per user (app.current_user_id, matching the `users` table pattern in
-- 031_users_rls_bypass.sql). The application role mr_training_app is allowed
-- because auth-time identity resolution (firebase_uid -> users.id) runs before
-- app.current_user_id is known; every other role is denied by default.

ALTER TABLE public.user_identities ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_identities TO mr_training_app;

DROP POLICY IF EXISTS policy_user_identities_access ON public.user_identities;

CREATE POLICY policy_user_identities_access ON public.user_identities
    FOR ALL
    USING (
        user_id = NULLIF(current_setting('app.current_user_id', true)::text, '')
        OR current_user = 'mr_training_app'
        OR NULLIF(current_setting('app.current_role', true)::text, '') IN ('admin', 'super_admin', 'system_worker')
    )
    WITH CHECK (
        user_id = NULLIF(current_setting('app.current_user_id', true)::text, '')
        OR current_user = 'mr_training_app'
        OR NULLIF(current_setting('app.current_role', true)::text, '') IN ('admin', 'super_admin', 'system_worker')
    );
