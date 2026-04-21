-- ==========================================================================
-- FILE: 58_rls_case_studies.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for case studies and their items
--
-- TABLES: case_studies, case_study_items
-- DEPENDS ON: 50_auth_helpers
-- ==========================================================================

ALTER TABLE public.case_studies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_study_items ENABLE ROW LEVEL SECURITY;

-- Service role
CREATE POLICY "Service role has full access to case_studies" ON public.case_studies
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to case_study_items" ON public.case_study_items
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Case studies
CREATE POLICY "Users can view own case studies" ON public.case_studies
    FOR SELECT USING (auth_is_user(created_by_user_id));

CREATE POLICY "Users can create case studies" ON public.case_studies
    FOR INSERT WITH CHECK (auth_is_user(created_by_user_id) AND auth_owns_profile(profile_id));

CREATE POLICY "Users can update own case studies" ON public.case_studies
    FOR UPDATE USING (auth_is_user(created_by_user_id))
    WITH CHECK (auth_is_user(created_by_user_id) AND auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own case studies" ON public.case_studies
    FOR DELETE USING (auth_is_user(created_by_user_id));

-- Case study items
CREATE POLICY "Users can view own case study items" ON public.case_study_items
    FOR SELECT USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

CREATE POLICY "Users can create case study items" ON public.case_study_items
    FOR INSERT WITH CHECK (
        case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id))
        -- Verify referenced entities belong to the same user (prevents cross-user data exfiltration)
        AND (document_id IS NULL OR auth_owns_profile(
            (SELECT profile_id FROM documents WHERE id = document_id)
        ))
        AND (imaging_study_id IS NULL OR auth_owns_profile(
            (SELECT profile_id FROM imaging_studies WHERE id = imaging_study_id)
        ))
        AND (medication_id IS NULL OR auth_owns_profile(
            (SELECT profile_id FROM medications WHERE id = medication_id)
        ))
    );

CREATE POLICY "Users can update own case study items" ON public.case_study_items
    FOR UPDATE USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)))
    WITH CHECK (
        case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id))
        -- Verify referenced entities belong to the same user
        AND (document_id IS NULL OR auth_owns_profile(
            (SELECT profile_id FROM documents WHERE id = document_id)
        ))
        AND (imaging_study_id IS NULL OR auth_owns_profile(
            (SELECT profile_id FROM imaging_studies WHERE id = imaging_study_id)
        ))
        AND (medication_id IS NULL OR auth_owns_profile(
            (SELECT profile_id FROM medications WHERE id = medication_id)
        ))
    );

CREATE POLICY "Users can delete own case study items" ON public.case_study_items
    FOR DELETE USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));
