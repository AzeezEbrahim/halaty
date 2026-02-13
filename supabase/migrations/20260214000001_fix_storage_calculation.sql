-- Fix: calculate_user_storage was matching storage paths against internal user_id,
-- but files are stored under auth.uid() (external_auth_id).
-- This resolves the external_auth_id from the users table to match correctly.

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
    WHERE (storage.foldername(name))[1] = (
        SELECT external_auth_id::text FROM users WHERE id = user_uuid
    )
    GROUP BY bucket_id
$$;

COMMENT ON FUNCTION calculate_user_storage(UUID) IS 'Calculate storage usage by bucket for a user (resolves external_auth_id for path matching)';
