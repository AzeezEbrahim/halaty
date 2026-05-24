-- ==========================================================================
-- Security hardening (audit 2026-05-24): defense-in-depth RLS / grant changes.
--
-- Mirrors the schema source of truth:
--   - supabase/schemas/supabase/92_column_grants.sql  (users column UPDATE)
--   - supabase/schemas/supabase/62_rls_ai.sql         (chat_messages role)
--
-- Idempotent so it applies cleanly to existing databases (and is a no-op to
-- re-run). On a fresh `db reset` the schema files above are authoritative.
-- ==========================================================================

-- #9 — Restrict which public.users columns `authenticated` may UPDATE. The
-- protect_user_status_column trigger already reverts writes to sensitive
-- columns (email, status, email_2fa_enabled, two_factor_pending,
-- external_auth_id); this removes the UPDATE privilege on them too, so such
-- writes are denied outright rather than silently reverted.
REVOKE UPDATE ON public.users FROM authenticated;
GRANT UPDATE (phone, active_profile_id, updated_at, onboarding_completed_at)
    ON public.users TO authenticated;

-- #11 — Users may only insert their OWN turns (role = 'user') into chat.
-- Assistant/system messages must come from service_role (the AI backend), so a
-- user cannot forge an assistant/system turn (a prompt-injection vector).
DROP POLICY IF EXISTS "users_insert_own_messages" ON public.chat_messages;
CREATE POLICY "users_insert_own_messages" ON public.chat_messages
    FOR INSERT TO authenticated
    WITH CHECK (
        role = 'user'
        AND EXISTS (
            SELECT 1 FROM conversations c
            WHERE c.id = chat_messages.conversation_id
                AND (select auth_is_user(c.user_id))
        )
    );

-- #16 — Revoke ALL anon table/sequence access (defense-in-depth). Supabase's
-- platform default grants anon broad CRUD; only RLS protects data. The app
-- never uses anon for the Data API, so revoke so a future RLS gap isn't an
-- instant public breach via the browser anon key.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
