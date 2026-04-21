-- ==========================================================================
-- FILE: 63_rls_voice_notes.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for voice notes
--
-- TABLES: voice_notes
-- DEPENDS ON: 50_auth_helpers
-- ==========================================================================

ALTER TABLE public.voice_notes ENABLE ROW LEVEL SECURITY;

-- Service role
CREATE POLICY "Service role has full access to voice notes" ON public.voice_notes
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Users
CREATE POLICY "Users can view own voice notes" ON public.voice_notes
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create voice notes for own profiles" ON public.voice_notes
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own voice notes" ON public.voice_notes
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own voice notes" ON public.voice_notes
    FOR DELETE USING (auth_owns_profile(profile_id));
