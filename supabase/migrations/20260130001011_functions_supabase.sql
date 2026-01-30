-- Migration: 01011_functions_supabase.sql
-- Purpose: Supabase-specific helper functions
-- Layer: Supabase Overlay (Supabase-specific)

-- =============================================================================
-- Auth Helper Functions
-- =============================================================================

-- Get the current authenticated user's internal user ID
-- This looks up the users table using auth.uid() (external_auth_id)
CREATE OR REPLACE FUNCTION get_current_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT id FROM users WHERE external_auth_id = auth.uid()
$$;

COMMENT ON FUNCTION get_current_user_id() IS 'Get internal user ID for current authenticated user';

-- Check if current user owns a specific profile
-- Used in RLS policies for profile-based access
CREATE OR REPLACE FUNCTION auth_owns_profile(profile_uuid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM profiles p
        JOIN users u ON p.user_id = u.id
        WHERE p.id = profile_uuid
        AND u.external_auth_id = auth.uid()
    )
$$;

COMMENT ON FUNCTION auth_owns_profile(UUID) IS 'Check if authenticated user owns the given profile';

-- Check if current user is the given user
-- Used in RLS policies for user-level access
CREATE OR REPLACE FUNCTION auth_is_user(user_uuid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM users
        WHERE id = user_uuid
        AND external_auth_id = auth.uid()
    )
$$;

COMMENT ON FUNCTION auth_is_user(UUID) IS 'Check if authenticated user matches the given user ID';

-- =============================================================================
-- Storage Helper Functions
-- =============================================================================

-- Calculate storage used by a user across all buckets
CREATE OR REPLACE FUNCTION calculate_user_storage(user_uuid UUID)
RETURNS TABLE (
    bucket_name TEXT,
    bytes_used BIGINT,
    file_count BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        bucket_id AS bucket_name,
        COALESCE(SUM((metadata->>'size')::BIGINT), 0) AS bytes_used,
        COUNT(*) AS file_count
    FROM storage.objects
    WHERE (storage.foldername(name))[1] = user_uuid::text
    GROUP BY bucket_id
$$;

COMMENT ON FUNCTION calculate_user_storage(UUID) IS 'Calculate storage usage by bucket for a user';

-- Update storage_usage table for a user
-- Call this after file uploads/deletions
CREATE OR REPLACE FUNCTION update_user_storage_usage(user_uuid UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_documents_bytes BIGINT := 0;
    v_imaging_bytes BIGINT := 0;
    v_avatars_bytes BIGINT := 0;
    v_medications_bytes BIGINT := 0;
    v_thumbnails_bytes BIGINT := 0;
    v_documents_count INTEGER := 0;
    v_imaging_count INTEGER := 0;
BEGIN
    -- Calculate bytes per bucket
    SELECT
        COALESCE(SUM(CASE WHEN bucket_name = 'documents' THEN bytes_used END), 0),
        COALESCE(SUM(CASE WHEN bucket_name = 'imaging' THEN bytes_used END), 0),
        COALESCE(SUM(CASE WHEN bucket_name = 'avatars' THEN bytes_used END), 0),
        COALESCE(SUM(CASE WHEN bucket_name = 'medications' THEN bytes_used END), 0),
        COALESCE(SUM(CASE WHEN bucket_name = 'thumbnails' THEN bytes_used END), 0)
    INTO v_documents_bytes, v_imaging_bytes, v_avatars_bytes, v_medications_bytes, v_thumbnails_bytes
    FROM calculate_user_storage(user_uuid);

    -- Count documents and imaging studies from tables
    SELECT COUNT(*) INTO v_documents_count
    FROM documents d
    JOIN profiles p ON d.profile_id = p.id
    WHERE p.user_id = user_uuid;

    SELECT COUNT(*) INTO v_imaging_count
    FROM imaging_studies i
    JOIN profiles p ON i.profile_id = p.id
    WHERE p.user_id = user_uuid;

    -- Upsert storage_usage
    INSERT INTO storage_usage (
        user_id,
        documents_bytes,
        imaging_bytes,
        avatars_bytes,
        medications_bytes,
        thumbnails_bytes,
        documents_count,
        imaging_studies_count,
        updated_at
    )
    VALUES (
        user_uuid,
        v_documents_bytes,
        v_imaging_bytes,
        v_avatars_bytes,
        v_medications_bytes,
        v_thumbnails_bytes,
        v_documents_count,
        v_imaging_count,
        now()
    )
    ON CONFLICT (user_id) DO UPDATE SET
        documents_bytes = EXCLUDED.documents_bytes,
        imaging_bytes = EXCLUDED.imaging_bytes,
        avatars_bytes = EXCLUDED.avatars_bytes,
        medications_bytes = EXCLUDED.medications_bytes,
        thumbnails_bytes = EXCLUDED.thumbnails_bytes,
        documents_count = EXCLUDED.documents_count,
        imaging_studies_count = EXCLUDED.imaging_studies_count,
        updated_at = now();
END;
$$;

COMMENT ON FUNCTION update_user_storage_usage(UUID) IS 'Recalculate and update storage usage for a user';

-- =============================================================================
-- Subscription Helper Functions
-- =============================================================================

-- Check if user is within their storage limit
CREATE OR REPLACE FUNCTION check_storage_limit(user_uuid UUID, additional_bytes BIGINT DEFAULT 0)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT (su.total_bytes + additional_bytes) <= s.max_storage_bytes
    FROM storage_usage su
    JOIN subscriptions s ON su.user_id = s.user_id
    WHERE su.user_id = user_uuid
$$;

COMMENT ON FUNCTION check_storage_limit(UUID, BIGINT) IS 'Check if user would exceed storage limit with additional bytes';

-- Check if user can add more profiles
CREATE OR REPLACE FUNCTION check_profile_limit(user_uuid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT (SELECT COUNT(*) FROM profiles WHERE user_id = user_uuid) < s.max_profiles
    FROM subscriptions s
    WHERE s.user_id = user_uuid
$$;

COMMENT ON FUNCTION check_profile_limit(UUID) IS 'Check if user can add another profile';

-- =============================================================================
-- AI Credits Helper Functions
-- =============================================================================

-- Deduct AI credits for an operation
CREATE OR REPLACE FUNCTION deduct_ai_credits(
    user_uuid UUID,
    credits_amount INTEGER,
    operation_type TEXT,
    ref_type TEXT DEFAULT NULL,
    ref_id UUID DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_remaining INTEGER;
BEGIN
    -- Check if user has enough credits
    SELECT credits_remaining INTO v_remaining
    FROM ai_credits
    WHERE user_id = user_uuid
    AND now() BETWEEN period_start AND period_end
    FOR UPDATE;

    IF v_remaining IS NULL OR v_remaining < credits_amount THEN
        RETURN FALSE;
    END IF;

    -- Deduct credits
    UPDATE ai_credits
    SET credits_remaining = credits_remaining - credits_amount,
        updated_at = now()
    WHERE user_id = user_uuid
    AND now() BETWEEN period_start AND period_end;

    -- Log transaction
    INSERT INTO ai_credit_transactions (
        user_id,
        credits_used,
        operation,
        reference_type,
        reference_id
    ) VALUES (
        user_uuid,
        credits_amount,
        operation_type,
        ref_type,
        ref_id
    );

    RETURN TRUE;
END;
$$;

COMMENT ON FUNCTION deduct_ai_credits(UUID, INTEGER, TEXT, TEXT, UUID) IS 'Deduct AI credits and log the transaction';
