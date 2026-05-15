-- ==========================================================================
-- FILE: 91_table_grants.sql
-- SCHEMA: supabase
-- DESCRIPTION: Explicit GRANTs for the Data API (PostgREST/GraphQL) on
--              tables and sequences in the public schema. Future-proofs the
--              project against Supabase's May 30 / Oct 30, 2026 change that
--              stops auto-granting public-schema tables to API roles.
--
-- DEPENDS ON: every core/1X_*.sql table definition; runs after all RLS files
--             so the role membership is already settled.
--
-- NOTES:
--   - `anon` deliberately gets NO table grants. Anonymous access to user
--     medical data must go through service_role-bypassing endpoints (share
--     viewer, public share routes). RLS would still filter, but a missing
--     grant is a stronger guarantee.
--   - `authenticated` gets full row-level CRUD on every public table; RLS
--     policies in 5X_rls_*.sql filter which rows each user can touch.
--   - `service_role` gets full access (it already bypasses RLS).
--   - ALTER DEFAULT PRIVILEGES applies the same grants to any future table
--     created in `public` by the same owner, so we don't have to remember
--     to grant on every new migration.
--   - Sequences need USAGE+SELECT for authenticated so SERIAL/BIGSERIAL PK
--     inserts work via the API.
-- ==========================================================================

-- ---------------------------------------------------------------------------
-- Schema usage
-- ---------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Existing tables in public
-- ---------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public
  TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public
  TO service_role;

-- ---------------------------------------------------------------------------
-- Existing sequences in public (needed for INSERTs that touch a SERIAL PK)
-- ---------------------------------------------------------------------------
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public
  TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Default privileges for any future table/sequence created in public
-- ---------------------------------------------------------------------------
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated, service_role;
