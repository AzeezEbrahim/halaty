-- ==========================================================================
-- FILE: 24_login_allowlist.sql
-- SCHEMA: core
-- DESCRIPTION: Email allow-list for logging in while registration is paused.
--              When REGISTRATION_OPEN=false, only emails listed here may sign in
--              (email + Google). When registration is open, this table is ignored.
--
-- TABLES: login_allowlist
-- DEPENDS ON: 00_extensions
--
-- NOTES:
--   - Manage manually (e.g. Supabase Studio): add an email to allow login,
--     remove it to block. Emails are stored lowercased/trimmed.
--   - RLS in schemas/supabase/66_rls_login_allowlist.sql (service-role only).
-- ==========================================================================

CREATE TABLE public.login_allowlist (
    email text NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT login_allowlist_pkey PRIMARY KEY (email)
);
COMMENT ON TABLE public.login_allowlist IS 'Emails permitted to sign in while REGISTRATION_OPEN=false; ignored when registration is open.';
