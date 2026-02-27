-- ==========================================================================
-- FILE: 56_rls_health.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for lab results, vital signs, diagnoses
--
-- TABLES: lab_results, vital_signs, diagnoses
-- DEPENDS ON: 50_auth_helpers
-- ==========================================================================

ALTER TABLE public.lab_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vital_signs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnoses ENABLE ROW LEVEL SECURITY;

-- Service role
CREATE POLICY "Service role has full access to lab_results" ON public.lab_results
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to vital_signs" ON public.vital_signs
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "service_role_full_access" ON public.diagnoses
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Lab results
CREATE POLICY "Users can view own lab results" ON public.lab_results
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create lab results for own profiles" ON public.lab_results
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own lab results" ON public.lab_results
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own lab results" ON public.lab_results
    FOR DELETE USING (auth_owns_profile(profile_id));

-- Vital signs
CREATE POLICY "Users can view own vital signs" ON public.vital_signs
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create vital signs for own profiles" ON public.vital_signs
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own vital signs" ON public.vital_signs
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own vital signs" ON public.vital_signs
    FOR DELETE USING (auth_owns_profile(profile_id));

-- Diagnoses
CREATE POLICY "users_select_own_diagnoses" ON public.diagnoses
    FOR SELECT TO authenticated
    USING ((select auth_owns_profile(profile_id)));
