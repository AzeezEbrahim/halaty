-- Migration: 01002_rls_users.sql
-- Purpose: RLS policies for users table
-- Layer: Supabase Overlay (Supabase-specific)

-- Users can view their own record
CREATE POLICY "Users can view own record"
    ON users FOR SELECT
    USING (external_auth_id = auth.uid());

-- Users can update their own record (limited fields)
CREATE POLICY "Users can update own record"
    ON users FOR UPDATE
    USING (external_auth_id = auth.uid())
    WITH CHECK (external_auth_id = auth.uid());

-- No direct insert - handled by auth trigger
-- No direct delete - soft delete via status update

-- Service role bypass for admin operations
CREATE POLICY "Service role has full access to users"
    ON users FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');
