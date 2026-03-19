-- ==========================================================================
-- FILE: 55_rls_imaging.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for imaging studies, series, and instances
--
-- TABLES: imaging_studies, imaging_series, imaging_instances
-- DEPENDS ON: 50_auth_helpers
-- ==========================================================================

ALTER TABLE public.imaging_studies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imaging_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imaging_instances ENABLE ROW LEVEL SECURITY;

-- Service role
CREATE POLICY "Service role has full access to imaging_studies" ON public.imaging_studies
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to imaging_series" ON public.imaging_series
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to imaging_instances" ON public.imaging_instances
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Imaging studies
CREATE POLICY "Users can view own imaging studies" ON public.imaging_studies
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create imaging studies for own profiles" ON public.imaging_studies
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own imaging studies" ON public.imaging_studies
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own imaging studies" ON public.imaging_studies
    FOR DELETE USING (auth_owns_profile(profile_id));

-- Imaging series
CREATE POLICY "Users can view own imaging series" ON public.imaging_series
    FOR SELECT USING (study_id IN (SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)));

CREATE POLICY "Users can create imaging series for own studies" ON public.imaging_series
    FOR INSERT WITH CHECK (study_id IN (SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)));

CREATE POLICY "Users can update own imaging series" ON public.imaging_series
    FOR UPDATE USING (study_id IN (SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)))
    WITH CHECK (study_id IN (SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)));

CREATE POLICY "Users can delete own imaging series" ON public.imaging_series
    FOR DELETE USING (study_id IN (SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)));

-- Imaging instances
CREATE POLICY "Users can view own imaging instances" ON public.imaging_instances
    FOR SELECT USING (series_id IN (
        SELECT s.id FROM imaging_series s
        JOIN imaging_studies st ON s.study_id = st.id
        WHERE auth_owns_profile(st.profile_id)
    ));

CREATE POLICY "Users can create imaging instances for own series" ON public.imaging_instances
    FOR INSERT WITH CHECK (series_id IN (
        SELECT s.id FROM imaging_series s
        JOIN imaging_studies st ON s.study_id = st.id
        WHERE auth_owns_profile(st.profile_id)
    ));

CREATE POLICY "Users can delete own imaging instances" ON public.imaging_instances
    FOR DELETE USING (series_id IN (
        SELECT s.id FROM imaging_series s
        JOIN imaging_studies st ON s.study_id = st.id
        WHERE auth_owns_profile(st.profile_id)
    ));
