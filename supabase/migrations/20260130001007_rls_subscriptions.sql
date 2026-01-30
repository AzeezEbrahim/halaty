-- Migration: 01007_rls_subscriptions.sql
-- Purpose: RLS policies for subscriptions, ai_credits, ai_credit_transactions, storage_usage, notifications, processing_jobs, audit_logs
-- Layer: Supabase Overlay (Supabase-specific)

-- ============================================
-- SUBSCRIPTIONS
-- ============================================

CREATE POLICY "Users can view own subscription"
    ON subscriptions FOR SELECT
    USING (auth_is_user(user_id));

-- No direct insert/update/delete - managed by service role via webhooks
CREATE POLICY "Service role has full access to subscriptions"
    ON subscriptions FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- AI CREDITS
-- ============================================

CREATE POLICY "Users can view own AI credits"
    ON ai_credits FOR SELECT
    USING (auth_is_user(user_id));

-- No direct insert/update - managed by service role
CREATE POLICY "Service role has full access to ai_credits"
    ON ai_credits FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- AI CREDIT TRANSACTIONS
-- ============================================

CREATE POLICY "Users can view own AI credit transactions"
    ON ai_credit_transactions FOR SELECT
    USING (auth_is_user(user_id));

-- No direct insert - managed by service role
CREATE POLICY "Service role has full access to ai_credit_transactions"
    ON ai_credit_transactions FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- STORAGE USAGE
-- ============================================

CREATE POLICY "Users can view own storage usage"
    ON storage_usage FOR SELECT
    USING (auth_is_user(user_id));

-- No direct insert/update - managed by service role
CREATE POLICY "Service role has full access to storage_usage"
    ON storage_usage FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- NOTIFICATIONS
-- ============================================

CREATE POLICY "Users can view own notifications"
    ON notifications FOR SELECT
    USING (auth_is_user(user_id));

-- Users can update own notifications (mark as read/dismissed)
CREATE POLICY "Users can update own notifications"
    ON notifications FOR UPDATE
    USING (auth_is_user(user_id))
    WITH CHECK (auth_is_user(user_id));

-- Users can delete own notifications
CREATE POLICY "Users can delete own notifications"
    ON notifications FOR DELETE
    USING (auth_is_user(user_id));

-- No direct insert by users - created by system
CREATE POLICY "Service role has full access to notifications"
    ON notifications FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- PROCESSING JOBS
-- ============================================

-- Users can view processing jobs for their own documents/imaging
CREATE POLICY "Users can view own processing jobs"
    ON processing_jobs FOR SELECT
    USING (
        (document_id IS NOT NULL AND document_id IN (
            SELECT id FROM documents WHERE auth_owns_profile(profile_id)
        )) OR
        (imaging_study_id IS NOT NULL AND imaging_study_id IN (
            SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)
        ))
    );

-- No direct insert/update/delete by users - managed by system
CREATE POLICY "Service role has full access to processing_jobs"
    ON processing_jobs FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- AUDIT LOGS
-- ============================================

-- Users can view audit logs for their own actions
CREATE POLICY "Users can view own audit logs"
    ON audit_logs FOR SELECT
    USING (auth_is_user(user_id));

-- No direct insert/update/delete by users - append-only, managed by system
CREATE POLICY "Service role has full access to audit_logs"
    ON audit_logs FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');
