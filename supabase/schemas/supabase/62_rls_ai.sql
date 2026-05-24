-- ==========================================================================
-- FILE: 62_rls_ai.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for AI tables — embeddings, extraction
--              sources, conversations, chat messages, chat attachments,
--              terminology cache
--
-- TABLES: document_embeddings, extraction_sources, conversations,
--         chat_messages, chat_attachments, terminology_cache
-- DEPENDS ON: 50_auth_helpers
--
-- NOTES:
--   - terminology_cache is service-role only (no user access)
--   - Conversations and chat messages merged from 10_ai_service_schema.sql
--     and 11_chat_enhancements.sql
-- ==========================================================================

ALTER TABLE public.document_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extraction_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.terminology_cache ENABLE ROW LEVEL SECURITY;

-- =========================================================================
-- Service role (full access on all AI tables)
-- =========================================================================

CREATE POLICY "service_role_full_access" ON public.document_embeddings
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_full_access" ON public.extraction_sources
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_full_access" ON public.conversations
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_full_access" ON public.chat_messages
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on chat_attachments" ON public.chat_attachments
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_full_access" ON public.terminology_cache
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- =========================================================================
-- Document embeddings (read-only for users)
-- =========================================================================

CREATE POLICY "users_select_own_embeddings" ON public.document_embeddings
    FOR SELECT TO authenticated
    USING ((select auth_owns_profile(profile_id)));

-- =========================================================================
-- Extraction sources (read-only for users)
-- =========================================================================

CREATE POLICY "users_select_own_sources" ON public.extraction_sources
    FOR SELECT TO authenticated
    USING ((select auth_owns_profile(profile_id)));

-- =========================================================================
-- Conversations (CRUD for users)
-- =========================================================================

CREATE POLICY "users_select_own_conversations" ON public.conversations
    FOR SELECT TO authenticated
    USING ((select auth_is_user(user_id)));

CREATE POLICY "users_insert_own_conversations" ON public.conversations
    FOR INSERT TO authenticated
    WITH CHECK (
        (select auth_is_user(user_id))
        AND (select auth_owns_profile(profile_id))
        -- Users cannot set share_token directly (must go through service_role)
        AND share_token IS NULL
        AND shared_at IS NULL
    );

-- UPDATE: share_token/shared_at are protected by trigger in 70_data_helpers.sql
-- (RLS cannot compare OLD vs NEW, so a trigger silently preserves these columns
--  for non-service-role callers)
CREATE POLICY "Users can update own conversations" ON public.conversations
    FOR UPDATE TO authenticated
    USING ((select auth_is_user(user_id)))
    WITH CHECK ((select auth_is_user(user_id)));

CREATE POLICY "Users can delete own conversations" ON public.conversations
    FOR DELETE TO authenticated
    USING (
        user_id = (SELECT id FROM users WHERE external_auth_id = auth.uid())
    );

-- =========================================================================
-- Chat messages (read + insert for users)
-- =========================================================================

CREATE POLICY "users_select_own_messages" ON public.chat_messages
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM conversations c
            WHERE c.id = chat_messages.conversation_id
                AND (select auth_is_user(c.user_id))
        )
    );

CREATE POLICY "users_insert_own_messages" ON public.chat_messages
    FOR INSERT TO authenticated
    WITH CHECK (
        -- Users may only insert their OWN turns (role = 'user'). Assistant and
        -- system messages must come from service_role (the AI backend), so a
        -- user cannot forge an assistant/system turn in their own conversation
        -- (which would be a prompt-injection vector if replayed to the model).
        role = 'user'
        AND EXISTS (
            SELECT 1 FROM conversations c
            WHERE c.id = chat_messages.conversation_id
                AND (select auth_is_user(c.user_id))
        )
    );

-- =========================================================================
-- Chat attachments (read + insert for users)
-- =========================================================================

CREATE POLICY "Users can view own chat_attachments" ON public.chat_attachments
    FOR SELECT TO authenticated
    USING (
        conversation_id IN (
            SELECT id FROM conversations WHERE user_id = (
                SELECT id FROM users WHERE external_auth_id = auth.uid()
            )
        )
    );

CREATE POLICY "Users can insert own chat_attachments" ON public.chat_attachments
    FOR INSERT TO authenticated
    WITH CHECK (
        conversation_id IN (
            SELECT id FROM conversations WHERE user_id = (
                SELECT id FROM users WHERE external_auth_id = auth.uid()
            )
        )
    );
