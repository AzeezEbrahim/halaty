-- ==========================================================================
-- FILE: 20_ai_tables.sql
-- SCHEMA: core
-- DESCRIPTION: AI/chat tables — embeddings, extraction sources, conversations,
--              chat messages, chat attachments, terminology cache
--
-- TABLES: document_embeddings, extraction_sources, conversations,
--         chat_messages, chat_attachments, terminology_cache
-- DEPENDS ON: 00_extensions, 10_users, 11_documents
--
-- NOTES:
--   - conversations columns (is_archived, share_token, shared_at) merged
--     from the former 11_chat_enhancements.sql
--   - chat_messages columns (context_references, attachments) merged
--     from the former 11_chat_enhancements.sql
--   - chat_attachments table moved from 11_chat_enhancements.sql
--   - FKs are in 29_foreign_keys.sql
-- ==========================================================================

-- document_embeddings: vector embeddings for RAG search
-- document_id is nullable to support voice note, medication, and profile embeddings
CREATE TABLE public.document_embeddings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid,
    profile_id uuid NOT NULL,
    chunk_index integer NOT NULL,
    chunk_text text NOT NULL,
    embedding extensions.vector(768) NOT NULL,
    metadata jsonb DEFAULT '{}',
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT document_embeddings_pkey PRIMARY KEY (id)
);

CREATE INDEX idx_document_embeddings_embedding ON public.document_embeddings
    USING hnsw (embedding extensions.vector_cosine_ops);
CREATE INDEX idx_document_embeddings_profile_id ON public.document_embeddings USING btree (profile_id);
CREATE INDEX idx_document_embeddings_document_id ON public.document_embeddings USING btree (document_id);

-- ---------------------------------------------------------------------------

-- extraction_sources: provenance for extracted entities
CREATE TABLE public.extraction_sources (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    entity_type text NOT NULL,
    entity_table text,
    entity_id uuid,
    source_type text,
    page_number integer,
    raw_text text,
    confidence numeric(3,2),
    bounding_box jsonb,
    char_interval jsonb,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT extraction_sources_pkey PRIMARY KEY (id)
);

CREATE INDEX idx_extraction_sources_entity ON public.extraction_sources USING btree (entity_table, entity_id) WHERE entity_id IS NOT NULL;
CREATE INDEX idx_extraction_sources_document_id ON public.extraction_sources USING btree (document_id);
CREATE INDEX idx_extraction_sources_profile_id ON public.extraction_sources USING btree (profile_id);

-- ---------------------------------------------------------------------------

-- conversations: chat conversation sessions
CREATE TABLE public.conversations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    title text NOT NULL,
    is_archived boolean DEFAULT false NOT NULL,
    share_token text,
    shared_at timestamptz,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT conversations_pkey PRIMARY KEY (id),
    CONSTRAINT conversations_share_token_key UNIQUE (share_token)
);

CREATE INDEX idx_conversations_user_id ON public.conversations USING btree (user_id);
CREATE INDEX idx_conversations_profile_id ON public.conversations USING btree (profile_id);
CREATE INDEX idx_conversations_user_archived ON public.conversations USING btree (user_id, is_archived);
CREATE INDEX idx_conversations_share_token ON public.conversations USING btree (share_token) WHERE share_token IS NOT NULL;

-- ---------------------------------------------------------------------------

-- chat_messages: individual messages in conversations
CREATE TABLE public.chat_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    conversation_id uuid NOT NULL,
    role text NOT NULL,
    content text NOT NULL,
    sources jsonb,
    llm_provider text,
    context_references jsonb DEFAULT '[]' NOT NULL,
    attachments jsonb DEFAULT '[]' NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT chat_messages_pkey PRIMARY KEY (id)
);

CREATE INDEX idx_chat_messages_conversation_id ON public.chat_messages USING btree (conversation_id);

-- ---------------------------------------------------------------------------

-- chat_attachments: file attachments on chat messages
CREATE TABLE public.chat_attachments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    message_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    file_name text NOT NULL,
    file_path text NOT NULL,
    file_size_bytes bigint DEFAULT 0 NOT NULL,
    mime_type text DEFAULT 'application/octet-stream' NOT NULL,
    storage_bucket text DEFAULT 'documents' NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT chat_attachments_pkey PRIMARY KEY (id)
);

CREATE INDEX idx_chat_attachments_message ON public.chat_attachments USING btree (message_id);
CREATE INDEX idx_chat_attachments_conversation ON public.chat_attachments USING btree (conversation_id);

-- ---------------------------------------------------------------------------

-- terminology_cache: caches LLM normalization results
CREATE TABLE public.terminology_cache (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    original_term text NOT NULL,
    category text NOT NULL,
    canonical_name text,
    canonical_code text,
    confidence numeric(3,2),
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT terminology_cache_pkey PRIMARY KEY (id),
    CONSTRAINT uq_terminology_cache_term_category UNIQUE (original_term, category)
);
