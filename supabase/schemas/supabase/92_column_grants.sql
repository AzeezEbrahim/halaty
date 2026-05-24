-- ==========================================================================
-- FILE: 92_column_grants.sql
-- SCHEMA: supabase
-- DESCRIPTION: Column-level UPDATE restriction on sensitive tables
-- DEPENDS ON: 91_table_grants
--
-- NOTES:
--   - Loads AFTER 91_table_grants.sql (which grants UPDATE on ALL tables to
--     authenticated) so this narrows that grant for public.users.
-- ==========================================================================

-- public.users holds security-sensitive columns (email, status,
-- email_2fa_enabled, two_factor_pending, external_auth_id). The blanket
-- "GRANT UPDATE ON ALL TABLES TO authenticated" in 91_table_grants is too broad
-- for it. The protect_user_status_column trigger (70_data_helpers.sql) already
-- reverts unauthorized writes to those columns; this REVOKE + column-scoped
-- GRANT is defense-in-depth at the privilege layer, so a non-service-role
-- attempt to UPDATE a sensitive column is denied outright (not just reverted).
-- Only the columns a user legitimately self-updates remain grantable.
REVOKE UPDATE ON public.users FROM authenticated;
GRANT UPDATE (phone, active_profile_id, updated_at, onboarding_completed_at)
    ON public.users TO authenticated;
