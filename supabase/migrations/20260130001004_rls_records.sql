-- Migration: 01004_rls_records.sql
-- Purpose: RLS policies for documents, imaging, lab_results, vital_signs tables
-- Layer: Supabase Overlay (Supabase-specific)

-- Helper function to check profile ownership
CREATE OR REPLACE FUNCTION auth_owns_profile(profile_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM profiles p
        JOIN users u ON p.user_id = u.id
        WHERE p.id = profile_uuid AND u.external_auth_id = auth.uid()
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- DOCUMENTS
-- ============================================

CREATE POLICY "Users can view own documents"
    ON documents FOR SELECT
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create documents for own profiles"
    ON documents FOR INSERT
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own documents"
    ON documents FOR UPDATE
    USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own documents"
    ON documents FOR DELETE
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Service role has full access to documents"
    ON documents FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- IMAGING STUDIES
-- ============================================

CREATE POLICY "Users can view own imaging studies"
    ON imaging_studies FOR SELECT
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create imaging studies for own profiles"
    ON imaging_studies FOR INSERT
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own imaging studies"
    ON imaging_studies FOR UPDATE
    USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own imaging studies"
    ON imaging_studies FOR DELETE
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Service role has full access to imaging_studies"
    ON imaging_studies FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- IMAGING SERIES (access through study)
-- ============================================

CREATE POLICY "Users can view own imaging series"
    ON imaging_series FOR SELECT
    USING (
        study_id IN (
            SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)
        )
    );

CREATE POLICY "Users can create imaging series for own studies"
    ON imaging_series FOR INSERT
    WITH CHECK (
        study_id IN (
            SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)
        )
    );

CREATE POLICY "Users can update own imaging series"
    ON imaging_series FOR UPDATE
    USING (
        study_id IN (
            SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)
        )
    );

CREATE POLICY "Users can delete own imaging series"
    ON imaging_series FOR DELETE
    USING (
        study_id IN (
            SELECT id FROM imaging_studies WHERE auth_owns_profile(profile_id)
        )
    );

CREATE POLICY "Service role has full access to imaging_series"
    ON imaging_series FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- IMAGING INSTANCES (access through series→study)
-- ============================================

CREATE POLICY "Users can view own imaging instances"
    ON imaging_instances FOR SELECT
    USING (
        series_id IN (
            SELECT s.id FROM imaging_series s
            JOIN imaging_studies st ON s.study_id = st.id
            WHERE auth_owns_profile(st.profile_id)
        )
    );

CREATE POLICY "Users can create imaging instances for own series"
    ON imaging_instances FOR INSERT
    WITH CHECK (
        series_id IN (
            SELECT s.id FROM imaging_series s
            JOIN imaging_studies st ON s.study_id = st.id
            WHERE auth_owns_profile(st.profile_id)
        )
    );

CREATE POLICY "Users can delete own imaging instances"
    ON imaging_instances FOR DELETE
    USING (
        series_id IN (
            SELECT s.id FROM imaging_series s
            JOIN imaging_studies st ON s.study_id = st.id
            WHERE auth_owns_profile(st.profile_id)
        )
    );

CREATE POLICY "Service role has full access to imaging_instances"
    ON imaging_instances FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- LAB RESULTS
-- ============================================

CREATE POLICY "Users can view own lab results"
    ON lab_results FOR SELECT
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create lab results for own profiles"
    ON lab_results FOR INSERT
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own lab results"
    ON lab_results FOR UPDATE
    USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own lab results"
    ON lab_results FOR DELETE
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Service role has full access to lab_results"
    ON lab_results FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- ============================================
-- VITAL SIGNS
-- ============================================

CREATE POLICY "Users can view own vital signs"
    ON vital_signs FOR SELECT
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create vital signs for own profiles"
    ON vital_signs FOR INSERT
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own vital signs"
    ON vital_signs FOR UPDATE
    USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own vital signs"
    ON vital_signs FOR DELETE
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Service role has full access to vital_signs"
    ON vital_signs FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');
