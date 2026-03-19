-- ==========================================================================
-- FILE: 57_rls_medications.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for medications
--
-- TABLES: medications
-- DEPENDS ON: 50_auth_helpers
-- ==========================================================================

ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;

-- Service role
CREATE POLICY "Service role has full access to medications" ON public.medications
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Users
CREATE POLICY "Users can view own medications" ON public.medications
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create medications for own profiles" ON public.medications
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own medications" ON public.medications
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own medications" ON public.medications
    FOR DELETE USING (auth_owns_profile(profile_id));
