-- ==========================================================================
-- FILE: 61_rls_system.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for system tables — storage, notifications,
--              processing jobs, audit logs, email 2FA codes
--
-- TABLES: storage_usage, notifications, processing_jobs, audit_logs,
--         email_2fa_codes
-- DEPENDS ON: 50_auth_helpers
--
-- NOTES:
--   - BUG FIX: Added missing service-role policy for email_2fa_codes
-- ==========================================================================

ALTER TABLE public.storage_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_2fa_codes ENABLE ROW LEVEL SECURITY;

-- Service role
CREATE POLICY "Service role has full access to storage_usage" ON public.storage_usage
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to notifications" ON public.notifications
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to processing_jobs" ON public.processing_jobs
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to audit_logs" ON public.audit_logs
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- BUG FIX: email_2fa_codes had RLS enabled but no service-role bypass policy
CREATE POLICY "Service role has full access to email_2fa_codes" ON public.email_2fa_codes
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Storage usage
CREATE POLICY "Users can view own storage usage" ON public.storage_usage
    FOR SELECT USING (auth_is_user(user_id));

-- Notifications
CREATE POLICY "Users can view own notifications" ON public.notifications
    FOR SELECT USING (auth_is_user(user_id));

CREATE POLICY "Users can update own notifications" ON public.notifications
    FOR UPDATE USING (auth_is_user(user_id))
    WITH CHECK (auth_is_user(user_id));

CREATE POLICY "Users can delete own notifications" ON public.notifications
    FOR DELETE USING (auth_is_user(user_id));

-- Processing jobs
CREATE POLICY "Users can view own processing jobs" ON public.processing_jobs
    FOR SELECT USING (
        (document_id IS NOT NULL AND document_id IN (SELECT id FROM documents WHERE auth_owns_profile(profile_id)))
        OR
        (imaging_study_id IS NOT NULL AND imaging_study_id IN (SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)))
    );

-- Audit logs
CREATE POLICY "Users can view own audit logs" ON public.audit_logs
    FOR SELECT USING (auth_is_user(user_id));
