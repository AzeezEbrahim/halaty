-- Migration: 01006_rls_medications.sql
-- Purpose: RLS policies for medications table
-- Layer: Supabase Overlay (Supabase-specific)

CREATE POLICY "Users can view own medications"
    ON medications FOR SELECT
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create medications for own profiles"
    ON medications FOR INSERT
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own medications"
    ON medications FOR UPDATE
    USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own medications"
    ON medications FOR DELETE
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Service role has full access to medications"
    ON medications FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');
