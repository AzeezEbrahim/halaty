-- ==========================================================================
-- FILE: 64_rls_canonical_concepts.sql
-- SCHEMA: supabase
-- DESCRIPTION: RLS policies for canonical_concepts table
--
-- DEPENDS ON: core/22_canonical_concepts, 50_auth_helpers
--
-- NOTES:
--   - Global concepts (user_id IS NULL) are readable by all authenticated users
--   - Per-user concepts are only readable/writable by the owning user
--   - Service role bypasses RLS (used by AI pipeline)
-- ==========================================================================

ALTER TABLE public.canonical_concepts ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read global concepts
CREATE POLICY "Users can read global canonical concepts"
    ON public.canonical_concepts
    FOR SELECT
    TO authenticated
    USING (user_id IS NULL);

-- Users can read their own per-user concepts
CREATE POLICY "Users can read own canonical concepts"
    ON public.canonical_concepts
    FOR SELECT
    TO authenticated
    USING (
        user_id IN (
            SELECT u.id FROM public.users u
            WHERE u.external_auth_id = auth.uid()
        )
    );

-- Service role has full access (implicit via RLS bypass)
-- The AI pipeline uses service_role_key which bypasses RLS entirely
