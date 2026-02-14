-- =============================================================================
-- 04_auth_helper_functions.sql — Supabase auth helper functions
-- Source of truth: supabase/schemas/supabase/
-- These functions use auth.uid() and are Supabase-specific.
-- =============================================================================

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
