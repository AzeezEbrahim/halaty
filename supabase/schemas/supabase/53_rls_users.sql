-- ==========================================================================
-- FILE: 53_rls_users.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for users and profiles
--
-- TABLES: users, profiles
-- DEPENDS ON: 50_auth_helpers
-- ==========================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Service role
CREATE POLICY "Service role has full access to users" ON public.users
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to profiles" ON public.profiles
    USING ((auth.jwt() ->> 'role') = 'service_role');

-- Users
CREATE POLICY "Users can view own record" ON public.users
    FOR SELECT USING (external_auth_id = auth.uid());

CREATE POLICY "Users can update own record" ON public.users
    FOR UPDATE USING (external_auth_id = auth.uid())
    WITH CHECK (external_auth_id = auth.uid());

-- Profiles
CREATE POLICY "Users can view own profiles" ON public.profiles
    FOR SELECT USING (user_id IN (SELECT id FROM users WHERE external_auth_id = auth.uid()));

CREATE POLICY "Users can create own profiles" ON public.profiles
    FOR INSERT WITH CHECK (user_id IN (SELECT id FROM users WHERE external_auth_id = auth.uid()));

CREATE POLICY "Users can update own profiles" ON public.profiles
    FOR UPDATE
    USING (user_id IN (SELECT id FROM users WHERE external_auth_id = auth.uid()))
    WITH CHECK (user_id IN (SELECT id FROM users WHERE external_auth_id = auth.uid()));

CREATE POLICY "Users can delete own profiles" ON public.profiles
    FOR DELETE USING (user_id IN (SELECT id FROM users WHERE external_auth_id = auth.uid()));
