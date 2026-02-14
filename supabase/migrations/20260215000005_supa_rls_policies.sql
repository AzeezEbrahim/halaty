-- =============================================================================
-- 05_rls_policies.sql — Row Level Security policies for all tables
-- Source of truth: supabase/schemas/supabase/
-- =============================================================================

-- =============================================================================
-- ENABLE RLS ON ALL TABLES
-- =============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imaging_studies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imaging_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imaging_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vital_signs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_studies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_study_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_export_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storage_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_2fa_codes ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- SERVICE ROLE POLICIES (full access for server-side operations)
-- =============================================================================

CREATE POLICY "Service role has full access to users" ON public.users
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to profiles" ON public.profiles
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to documents" ON public.documents
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to imaging_studies" ON public.imaging_studies
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to imaging_series" ON public.imaging_series
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to imaging_instances" ON public.imaging_instances
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to lab_results" ON public.lab_results
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to vital_signs" ON public.vital_signs
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to case_studies" ON public.case_studies
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to case_study_items" ON public.case_study_items
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to shares" ON public.shares
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to share_access_logs" ON public.share_access_logs
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to share_export_jobs" ON public.share_export_jobs
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to medications" ON public.medications
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to subscriptions" ON public.subscriptions
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to ai_credits" ON public.ai_credits
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to ai_credit_transactions" ON public.ai_credit_transactions
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to storage_usage" ON public.storage_usage
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to notifications" ON public.notifications
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to processing_jobs" ON public.processing_jobs
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to audit_logs" ON public.audit_logs
    USING ((auth.jwt() ->> 'role') = 'service_role');

CREATE POLICY "Service role has full access to voice notes" ON public.voice_notes
    USING ((auth.jwt() ->> 'role') = 'service_role');

-- =============================================================================
-- USERS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own record" ON public.users
    FOR SELECT USING (external_auth_id = auth.uid());

CREATE POLICY "Users can update own record" ON public.users
    FOR UPDATE USING (external_auth_id = auth.uid())
    WITH CHECK (external_auth_id = auth.uid());

-- =============================================================================
-- PROFILES POLICIES
-- =============================================================================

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

-- =============================================================================
-- DOCUMENTS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own documents" ON public.documents
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create documents for own profiles" ON public.documents
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own documents" ON public.documents
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own documents" ON public.documents
    FOR DELETE USING (auth_owns_profile(profile_id));

-- =============================================================================
-- IMAGING STUDIES POLICIES
-- =============================================================================

CREATE POLICY "Users can view own imaging studies" ON public.imaging_studies
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create imaging studies for own profiles" ON public.imaging_studies
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own imaging studies" ON public.imaging_studies
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own imaging studies" ON public.imaging_studies
    FOR DELETE USING (auth_owns_profile(profile_id));

-- =============================================================================
-- IMAGING SERIES POLICIES
-- =============================================================================

CREATE POLICY "Users can view own imaging series" ON public.imaging_series
    FOR SELECT USING (study_id IN (SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)));

CREATE POLICY "Users can create imaging series for own studies" ON public.imaging_series
    FOR INSERT WITH CHECK (study_id IN (SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)));

CREATE POLICY "Users can update own imaging series" ON public.imaging_series
    FOR UPDATE USING (study_id IN (SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)));

CREATE POLICY "Users can delete own imaging series" ON public.imaging_series
    FOR DELETE USING (study_id IN (SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)));

-- =============================================================================
-- IMAGING INSTANCES POLICIES
-- =============================================================================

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

-- =============================================================================
-- LAB RESULTS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own lab results" ON public.lab_results
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create lab results for own profiles" ON public.lab_results
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own lab results" ON public.lab_results
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own lab results" ON public.lab_results
    FOR DELETE USING (auth_owns_profile(profile_id));

-- =============================================================================
-- VITAL SIGNS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own vital signs" ON public.vital_signs
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create vital signs for own profiles" ON public.vital_signs
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own vital signs" ON public.vital_signs
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own vital signs" ON public.vital_signs
    FOR DELETE USING (auth_owns_profile(profile_id));

-- =============================================================================
-- CASE STUDIES POLICIES
-- =============================================================================

CREATE POLICY "Users can view own case studies" ON public.case_studies
    FOR SELECT USING (auth_is_user(created_by_user_id));

CREATE POLICY "Users can create case studies" ON public.case_studies
    FOR INSERT WITH CHECK (auth_is_user(created_by_user_id) AND auth_owns_profile(profile_id));

CREATE POLICY "Users can update own case studies" ON public.case_studies
    FOR UPDATE USING (auth_is_user(created_by_user_id))
    WITH CHECK (auth_is_user(created_by_user_id));

CREATE POLICY "Users can delete own case studies" ON public.case_studies
    FOR DELETE USING (auth_is_user(created_by_user_id));

-- =============================================================================
-- CASE STUDY ITEMS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own case study items" ON public.case_study_items
    FOR SELECT USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

CREATE POLICY "Users can create case study items" ON public.case_study_items
    FOR INSERT WITH CHECK (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

CREATE POLICY "Users can update own case study items" ON public.case_study_items
    FOR UPDATE USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

CREATE POLICY "Users can delete own case study items" ON public.case_study_items
    FOR DELETE USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

-- =============================================================================
-- SHARES POLICIES
-- =============================================================================

CREATE POLICY "Users can view own shares" ON public.shares
    FOR SELECT USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

CREATE POLICY "Users can create shares for own case studies" ON public.shares
    FOR INSERT WITH CHECK (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

CREATE POLICY "Users can update own shares" ON public.shares
    FOR UPDATE USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

CREATE POLICY "Users can delete own shares" ON public.shares
    FOR DELETE USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

-- =============================================================================
-- SHARE ACCESS LOGS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own share access logs" ON public.share_access_logs
    FOR SELECT USING (share_id IN (
        SELECT s.id FROM shares s
        JOIN case_studies cs ON s.case_study_id = cs.id
        WHERE auth_is_user(cs.created_by_user_id)
    ));

CREATE POLICY "Anyone can create share access logs" ON public.share_access_logs
    FOR INSERT WITH CHECK (true);

-- =============================================================================
-- MEDICATIONS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own medications" ON public.medications
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create medications for own profiles" ON public.medications
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own medications" ON public.medications
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own medications" ON public.medications
    FOR DELETE USING (auth_owns_profile(profile_id));

-- =============================================================================
-- SUBSCRIPTIONS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own subscription" ON public.subscriptions
    FOR SELECT USING (auth_is_user(user_id));

-- =============================================================================
-- AI CREDITS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own AI credits" ON public.ai_credits
    FOR SELECT USING (auth_is_user(user_id));

CREATE POLICY "Users can view own AI credit transactions" ON public.ai_credit_transactions
    FOR SELECT USING (auth_is_user(user_id));

-- =============================================================================
-- STORAGE USAGE POLICIES
-- =============================================================================

CREATE POLICY "Users can view own storage usage" ON public.storage_usage
    FOR SELECT USING (auth_is_user(user_id));

-- =============================================================================
-- NOTIFICATIONS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own notifications" ON public.notifications
    FOR SELECT USING (auth_is_user(user_id));

CREATE POLICY "Users can update own notifications" ON public.notifications
    FOR UPDATE USING (auth_is_user(user_id))
    WITH CHECK (auth_is_user(user_id));

CREATE POLICY "Users can delete own notifications" ON public.notifications
    FOR DELETE USING (auth_is_user(user_id));

-- =============================================================================
-- PROCESSING JOBS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own processing jobs" ON public.processing_jobs
    FOR SELECT USING (
        (document_id IS NOT NULL AND document_id IN (SELECT id FROM documents WHERE auth_owns_profile(profile_id)))
        OR
        (imaging_study_id IS NOT NULL AND imaging_study_id IN (SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)))
    );

-- =============================================================================
-- AUDIT LOGS POLICIES
-- =============================================================================

CREATE POLICY "Users can view own audit logs" ON public.audit_logs
    FOR SELECT USING (auth_is_user(user_id));

-- =============================================================================
-- VOICE NOTES POLICIES
-- =============================================================================

CREATE POLICY "Users can view own voice notes" ON public.voice_notes
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create voice notes for own profiles" ON public.voice_notes
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own voice notes" ON public.voice_notes
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own voice notes" ON public.voice_notes
    FOR DELETE USING (auth_owns_profile(profile_id));
