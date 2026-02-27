-- ==========================================================================
-- FILE: 50_auth_helpers.sql
-- SCHEMA: supabase
-- DESCRIPTION: Auth helper functions that use auth.uid()
--
-- FUNCTIONS: get_current_user_id, auth_owns_profile, auth_is_user
-- DEPENDS ON: core/10_users
--
-- NOTES:
--   - These functions wrap auth.uid() lookups for use in RLS policies
--   - All are SECURITY DEFINER to access tables regardless of RLS
--   - Used extensively in 53–63 RLS policy files
-- ==========================================================================

CREATE OR REPLACE FUNCTION public.get_current_user_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
    SELECT id FROM users WHERE external_auth_id = auth.uid()
$$;
COMMENT ON FUNCTION public.get_current_user_id() IS 'Get internal user ID for current authenticated user';

CREATE OR REPLACE FUNCTION public.auth_owns_profile(profile_uuid uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
    SELECT EXISTS (
        SELECT 1 FROM profiles p
        JOIN users u ON p.user_id = u.id
        WHERE p.id = profile_uuid
        AND u.external_auth_id = auth.uid()
    )
$$;
COMMENT ON FUNCTION public.auth_owns_profile(uuid) IS 'Check if authenticated user owns the given profile';

CREATE OR REPLACE FUNCTION public.auth_is_user(user_uuid uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
    SELECT EXISTS (
        SELECT 1 FROM users
        WHERE id = user_uuid
        AND external_auth_id = auth.uid()
    )
$$;
COMMENT ON FUNCTION public.auth_is_user(uuid) IS 'Check if authenticated user matches the given user ID';
