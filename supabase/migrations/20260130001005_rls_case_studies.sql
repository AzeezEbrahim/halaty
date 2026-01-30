-- Migration: 01005_rls_case_studies.sql
-- Purpose: RLS policies for case_studies, case_study_items, shares, share_access_logs
-- Layer: Supabase Overlay (Supabase-specific)

-- Helper function to check user ownership
CREATE OR REPLACE FUNCTION auth_is_user(user_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM users WHERE id = user_uuid AND external_auth_id = auth.uid()
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- CASE STUDIES
-- ============================================

CREATE POLICY "Users can view own case studies"
    ON case_studies FOR SELECT
    USING (auth_is_user(created_by_user_id));

CREATE POLICY "Users can create case studies"
    ON case_studies FOR INSERT
    WITH CHECK (
        auth_is_user(created_by_user_id) AND
        auth_owns_profile(profile_id)
    );

CREATE POLICY "Users can update own case studies"
    ON case_studies FOR UPDATE
    USING (auth_is_user(created_by_user_id))
    WITH CHECK (auth_is_user(created_by_user_id));

CREATE POLICY "Users can delete own case studies"
    ON case_studies FOR DELETE
    USING (auth_is_user(created_by_user_id));

CREATE POLICY "Service role has full access to case_studies"
    ON case_studies FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- CASE STUDY ITEMS
-- ============================================

CREATE POLICY "Users can view own case study items"
    ON case_study_items FOR SELECT
    USING (
        case_study_id IN (
            SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)
        )
    );

CREATE POLICY "Users can create case study items"
    ON case_study_items FOR INSERT
    WITH CHECK (
        case_study_id IN (
            SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)
        )
    );

CREATE POLICY "Users can update own case study items"
    ON case_study_items FOR UPDATE
    USING (
        case_study_id IN (
            SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)
        )
    );

CREATE POLICY "Users can delete own case study items"
    ON case_study_items FOR DELETE
    USING (
        case_study_id IN (
            SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)
        )
    );

CREATE POLICY "Service role has full access to case_study_items"
    ON case_study_items FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- SHARES
-- ============================================

CREATE POLICY "Users can view own shares"
    ON shares FOR SELECT
    USING (
        case_study_id IN (
            SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)
        )
    );

CREATE POLICY "Users can create shares for own case studies"
    ON shares FOR INSERT
    WITH CHECK (
        case_study_id IN (
            SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)
        )
    );

CREATE POLICY "Users can update own shares"
    ON shares FOR UPDATE
    USING (
        case_study_id IN (
            SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)
        )
    );

CREATE POLICY "Users can delete own shares"
    ON shares FOR DELETE
    USING (
        case_study_id IN (
            SELECT id FROM case_studies WHERE auth_is_user(created_by_user_id)
        )
    );

-- Public read access for valid share tokens (for viewing shared content)
CREATE POLICY "Anyone can view share by valid token"
    ON shares FOR SELECT
    USING (
        status = 'active' AND
        (expires_at IS NULL OR expires_at > now())
    );

CREATE POLICY "Service role has full access to shares"
    ON shares FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- SHARE ACCESS LOGS
-- ============================================

-- Users can view access logs for their own shares
CREATE POLICY "Users can view own share access logs"
    ON share_access_logs FOR SELECT
    USING (
        share_id IN (
            SELECT s.id FROM shares s
            JOIN case_studies cs ON s.case_study_id = cs.id
            WHERE auth_is_user(cs.created_by_user_id)
        )
    );

-- Anyone can create access logs (for logging anonymous views)
CREATE POLICY "Anyone can create share access logs"
    ON share_access_logs FOR INSERT
    WITH CHECK (true);

CREATE POLICY "Service role has full access to share_access_logs"
    ON share_access_logs FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');
