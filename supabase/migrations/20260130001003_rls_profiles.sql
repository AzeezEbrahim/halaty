-- Migration: 01003_rls_profiles.sql
-- Purpose: RLS policies for profiles table
-- Layer: Supabase Overlay (Supabase-specific)

-- Users can view their own profiles
CREATE POLICY "Users can view own profiles"
    ON profiles FOR SELECT
    USING (
        user_id IN (
            SELECT id FROM users WHERE external_auth_id = auth.uid()
        )
    );

-- Users can create profiles for themselves
CREATE POLICY "Users can create own profiles"
    ON profiles FOR INSERT
    WITH CHECK (
        user_id IN (
            SELECT id FROM users WHERE external_auth_id = auth.uid()
        )
    );

-- Users can update their own profiles
CREATE POLICY "Users can update own profiles"
    ON profiles FOR UPDATE
    USING (
        user_id IN (
            SELECT id FROM users WHERE external_auth_id = auth.uid()
        )
    )
    WITH CHECK (
        user_id IN (
            SELECT id FROM users WHERE external_auth_id = auth.uid()
        )
    );

-- Users can delete their own profiles (except owner profile - handled by app logic)
CREATE POLICY "Users can delete own profiles"
    ON profiles FOR DELETE
    USING (
        user_id IN (
            SELECT id FROM users WHERE external_auth_id = auth.uid()
        )
    );

-- Service role bypass
CREATE POLICY "Service role has full access to profiles"
    ON profiles FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');
