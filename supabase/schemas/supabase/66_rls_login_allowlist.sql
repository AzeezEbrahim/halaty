-- ==========================================================================
-- FILE: 66_rls_login_allowlist.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for the login_allowlist table.
--
-- TABLES: login_allowlist
-- DEPENDS ON: 24_login_allowlist
--
-- NOTES:
--   - Service-role only. The auth flow reads it via the admin client; no
--     anon/authenticated access, so the allow-list is never exposed publicly.
-- ==========================================================================

ALTER TABLE public.login_allowlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role has full access to login_allowlist" ON public.login_allowlist
    FOR ALL TO service_role USING (true) WITH CHECK (true);
