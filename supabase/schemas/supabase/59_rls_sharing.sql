-- ==========================================================================
-- FILE: 59_rls_sharing.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for shares, access logs, export jobs
--
-- TABLES: shares, share_access_logs, share_export_jobs
-- DEPENDS ON: 50_auth_helpers
-- ==========================================================================

ALTER TABLE public.shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_export_jobs ENABLE ROW LEVEL SECURITY;

-- Service role
CREATE POLICY "Service role has full access to shares" ON public.shares
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to share_access_logs" ON public.share_access_logs
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to share_export_jobs" ON public.share_export_jobs
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Shares
CREATE POLICY "Users can view own shares" ON public.shares
    FOR SELECT USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

CREATE POLICY "Users can create shares for own case studies" ON public.shares
    FOR INSERT WITH CHECK (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

CREATE POLICY "Users can update own shares" ON public.shares
    FOR UPDATE USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

CREATE POLICY "Users can delete own shares" ON public.shares
    FOR DELETE USING (case_study_id IN (SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)));

-- Share access logs
CREATE POLICY "Users can view own share access logs" ON public.share_access_logs
    FOR SELECT USING (share_id IN (
        SELECT s.id FROM shares s
        JOIN case_studies cs ON s.case_study_id = cs.id
        WHERE auth_is_user(cs.created_by_user_id)
    ));

-- Access logging is handled by service_role via the log-access API route.
-- No public/anon INSERT policy — prevents audit trail poisoning.
