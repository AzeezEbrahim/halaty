-- ==========================================================================
-- FILE: 65_rls_waitlist.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for the waitlist table.
--
-- TABLES: waitlist
-- DEPENDS ON: 23_waitlist
--
-- NOTES:
--   - Service-role only. Inserts happen via the server action using the
--     admin (service-role) client, so no anon/authenticated policy is needed.
--   - With RLS enabled and no public policy, emails are unreadable by anyone
--     except the service role.
-- ==========================================================================

ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role has full access to waitlist" ON public.waitlist
    FOR ALL TO service_role USING (true) WITH CHECK (true);
