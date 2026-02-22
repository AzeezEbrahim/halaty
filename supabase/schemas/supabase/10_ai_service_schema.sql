-- Migration: AI Service Schema v2
-- Adds tables, columns, RPC functions, and RLS policies needed by the Python AI service.
-- Depends on: 02_tables.sql, 03_functions_and_triggers.sql, 04_auth_helper_functions.sql

-- ============================================================================
-- 1A. Enable pgvector extension
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- ============================================================================
-- 1B. ALTER existing tables — add missing columns
-- ============================================================================

-- documents: add AI prefill suggestions and pipeline metadata
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS llm_provider text,
  ADD COLUMN IF NOT EXISTS ai_suggestions jsonb DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS ai_metadata jsonb DEFAULT '{}';

-- lab_results: add normalization and categorization columns
ALTER TABLE public.lab_results
  ADD COLUMN IF NOT EXISTS canonical_name text,
  ADD COLUMN IF NOT EXISTS canonical_unit text,
  ADD COLUMN IF NOT EXISTS normalized_value numeric(18,6),
  ADD COLUMN IF NOT EXISTS raw_value_text text,
  ADD COLUMN IF NOT EXISTS mapping_method text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS needs_review boolean DEFAULT false;

-- medications: add ATC code, source document tracking, AI suggestion flags
ALTER TABLE public.medications
  ADD COLUMN IF NOT EXISTS medication_code text,
  ADD COLUMN IF NOT EXISTS source_document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ai_suggested boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS user_confirmed boolean DEFAULT false;

-- ============================================================================
-- 1C. CREATE new tables
-- ============================================================================

-- document_embeddings: vector embeddings for RAG search
CREATE TABLE IF NOT EXISTS public.document_embeddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  chunk_text text NOT NULL,
  embedding extensions.vector(768) NOT NULL,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_document_embeddings_embedding
  ON public.document_embeddings
  USING hnsw (embedding extensions.vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_document_embeddings_profile_id
  ON public.document_embeddings (profile_id);

CREATE INDEX IF NOT EXISTS idx_document_embeddings_document_id
  ON public.document_embeddings (document_id);

-- extraction_sources: provenance for extracted entities
CREATE TABLE IF NOT EXISTS public.extraction_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_table text,
  entity_id uuid,
  source_type text,
  page_number integer,
  raw_text text,
  confidence numeric(3,2),
  bounding_box jsonb,
  char_interval jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_extraction_sources_entity
  ON public.extraction_sources (entity_table, entity_id)
  WHERE entity_id IS NOT NULL;

-- FK indexes for extraction_sources (Rule 4.2: index FK columns for JOIN/CASCADE)
CREATE INDEX IF NOT EXISTS idx_extraction_sources_document_id
  ON public.extraction_sources (document_id);

CREATE INDEX IF NOT EXISTS idx_extraction_sources_profile_id
  ON public.extraction_sources (profile_id);

-- conversations: chat conversation sessions
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- chat_messages: individual messages in conversations
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  sources jsonb,
  llm_provider text,
  created_at timestamptz DEFAULT now()
);

-- FK indexes for conversations (Rule 4.2: index FK columns for JOIN/CASCADE)
CREATE INDEX IF NOT EXISTS idx_conversations_user_id
  ON public.conversations (user_id);

CREATE INDEX IF NOT EXISTS idx_conversations_profile_id
  ON public.conversations (profile_id);

-- FK index for chat_messages (Rule 4.2 + used in RLS EXISTS subquery)
CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation_id
  ON public.chat_messages (conversation_id);

-- terminology_cache: caches LLM normalization results
CREATE TABLE IF NOT EXISTS public.terminology_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  original_term text NOT NULL,
  category text NOT NULL,
  canonical_name text,
  canonical_code text,
  confidence numeric(3,2),
  created_at timestamptz DEFAULT now(),
  CONSTRAINT uq_terminology_cache_term_category UNIQUE (original_term, category)
);

-- diagnoses: extracted diagnosis entities from documents
CREATE TABLE IF NOT EXISTS public.diagnoses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  diagnosis_code text,           -- ICD-10 code
  code_system text DEFAULT 'ICD-10',
  diagnosis_date date,
  extraction_confidence numeric(3,2),
  mapping_method text,           -- "exact", "fuzzy", "llm", "unmapped"
  needs_review boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- FK indexes for diagnoses (Rule 4.2: index FK columns for JOIN/CASCADE)
CREATE INDEX IF NOT EXISTS idx_diagnoses_document_id
  ON public.diagnoses (document_id);

CREATE INDEX IF NOT EXISTS idx_diagnoses_profile_id
  ON public.diagnoses (profile_id);

CREATE INDEX IF NOT EXISTS idx_diagnoses_code
  ON public.diagnoses (diagnosis_code)
  WHERE diagnosis_code IS NOT NULL;

-- ============================================================================
-- 1D. Indexes for medication suggestions
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_medications_source_document
  ON public.medications (source_document_id)
  WHERE source_document_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_medications_ai_suggested
  ON public.medications (profile_id)
  WHERE ai_suggested = true AND user_confirmed = false;

-- ============================================================================
-- 1E. RPC functions
-- ============================================================================

-- save_extraction_results: atomic transactional save of all extraction data
-- Returns jsonb with entity IDs for linking extraction_sources
CREATE OR REPLACE FUNCTION public.save_extraction_results(
  p_document_id uuid,
  p_profile_id uuid,
  p_extraction_data jsonb,
  p_llm_provider text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _lab jsonb;
  _vital jsonb;
  _med jsonb;
  _diag jsonb;
  _source jsonb;
  _lab_id uuid;
  _vital_id uuid;
  _med_id uuid;
  _diag_id uuid;
  _result jsonb := '{"lab_result_ids": [], "vital_sign_ids": [], "medication_ids": [], "diagnosis_ids": []}'::jsonb;
BEGIN
  -- 0. Assert document belongs to profile (prevent cross-profile linkage)
  IF NOT EXISTS (
    SELECT 1 FROM documents WHERE id = p_document_id AND profile_id = p_profile_id
  ) THEN
    RAISE EXCEPTION 'document % does not belong to profile %', p_document_id, p_profile_id;
  END IF;

  -- 1. Update document with extracted text, summary, metadata
  UPDATE documents SET
    extracted_text     = p_extraction_data->>'extracted_text',
    ai_summary         = p_extraction_data->>'summary',
    ai_metadata        = COALESCE((p_extraction_data->'ai_metadata')::jsonb, '{}'::jsonb),
    llm_provider       = p_llm_provider
  WHERE id = p_document_id;

  -- 2. Insert lab_results
  FOR _lab IN SELECT * FROM jsonb_array_elements(p_extraction_data->'lab_results')
  LOOP
    INSERT INTO lab_results (
      document_id, profile_id,
      test_name, test_code, value, unit,
      reference_min, reference_max, is_abnormal, is_critical,
      test_date, extraction_confidence,
      canonical_name, canonical_unit, normalized_value,
      raw_value_text, mapping_method, category, needs_review
    ) VALUES (
      p_document_id, p_profile_id,
      _lab->>'test_name',
      _lab->>'test_code',
      (_lab->>'value')::numeric,
      _lab->>'unit',
      (_lab->>'reference_min')::numeric,
      (_lab->>'reference_max')::numeric,
      COALESCE((_lab->>'is_abnormal')::boolean, false),
      COALESCE((_lab->>'is_critical')::boolean, false),
      (_lab->>'test_date')::date,
      (_lab->>'extraction_confidence')::numeric,
      _lab->>'canonical_name',
      _lab->>'canonical_unit',
      (_lab->>'normalized_value')::numeric,
      _lab->>'raw_value_text',
      _lab->>'mapping_method',
      _lab->>'category',
      COALESCE((_lab->>'needs_review')::boolean, false)
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO _lab_id;

    IF _lab_id IS NOT NULL THEN
      _result := jsonb_set(_result, '{lab_result_ids}', _result->'lab_result_ids' || to_jsonb(_lab_id));
    END IF;
  END LOOP;

  -- 3. Insert vital_signs
  FOR _vital IN SELECT * FROM jsonb_array_elements(p_extraction_data->'vital_signs')
  LOOP
    INSERT INTO vital_signs (
      document_id, profile_id,
      vital_type, value_primary, value_secondary, unit,
      measurement_date
    ) VALUES (
      p_document_id, p_profile_id,
      _vital->>'vital_type',
      (_vital->>'value_primary')::numeric,
      (_vital->>'value_secondary')::numeric,
      _vital->>'unit',
      (_vital->>'measurement_date')::date
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO _vital_id;

    IF _vital_id IS NOT NULL THEN
      _result := jsonb_set(_result, '{vital_sign_ids}', _result->'vital_sign_ids' || to_jsonb(_vital_id));
    END IF;
  END LOOP;

  -- 4. Insert medications (with ai_suggested + source_document_id)
  FOR _med IN SELECT * FROM jsonb_array_elements(p_extraction_data->'medications')
  LOOP
    INSERT INTO medications (
      profile_id,
      source_document_id,
      name, dosage_amount, dosage_unit, frequency,
      medication_code,
      ai_suggested, user_confirmed
    ) VALUES (
      p_profile_id,
      p_document_id,
      _med->>'name',
      (_med->>'dosage_amount')::numeric,
      _med->>'dosage_unit',
      _med->>'frequency',
      _med->>'medication_code',
      COALESCE((_med->>'ai_suggested')::boolean, true),
      COALESCE((_med->>'user_confirmed')::boolean, false)
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO _med_id;

    IF _med_id IS NOT NULL THEN
      _result := jsonb_set(_result, '{medication_ids}', _result->'medication_ids' || to_jsonb(_med_id));
    END IF;
  END LOOP;

  -- 5. Insert diagnoses
  FOR _diag IN SELECT * FROM jsonb_array_elements(p_extraction_data->'diagnoses')
  LOOP
    INSERT INTO diagnoses (
      document_id, profile_id,
      name, diagnosis_code, code_system,
      diagnosis_date, extraction_confidence,
      mapping_method, needs_review
    ) VALUES (
      p_document_id, p_profile_id,
      _diag->>'name',
      _diag->>'diagnosis_code',
      COALESCE(_diag->>'code_system', 'ICD-10'),
      (_diag->>'diagnosis_date')::date,
      (_diag->>'extraction_confidence')::numeric,
      _diag->>'mapping_method',
      COALESCE((_diag->>'needs_review')::boolean, false)
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO _diag_id;

    IF _diag_id IS NOT NULL THEN
      _result := jsonb_set(_result, '{diagnosis_ids}', _result->'diagnosis_ids' || to_jsonb(_diag_id));
    END IF;
  END LOOP;

  -- 6. Insert extraction_sources
  FOR _source IN SELECT * FROM jsonb_array_elements(p_extraction_data->'extraction_sources')
  LOOP
    INSERT INTO extraction_sources (
      document_id, profile_id,
      entity_type, entity_table,
      entity_id,
      source_type,
      page_number, raw_text, confidence,
      bounding_box, char_interval
    ) VALUES (
      p_document_id, p_profile_id,
      _source->>'entity_type',
      _source->>'entity_table',
      (_source->>'entity_id')::uuid,
      _source->>'source_type',
      (_source->>'page_number')::integer,
      _source->>'raw_text',
      (_source->>'confidence')::numeric,
      _source->'bounding_box',
      _source->'char_interval'
    );
  END LOOP;

  RETURN _result;
END;
$$;

-- Restrict save_extraction_results to service_role only
REVOKE ALL ON FUNCTION public.save_extraction_results(uuid, uuid, jsonb, text) FROM public;
REVOKE ALL ON FUNCTION public.save_extraction_results(uuid, uuid, jsonb, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.save_extraction_results(uuid, uuid, jsonb, text) TO service_role;

-- match_document_embeddings: vector similarity search for RAG
CREATE OR REPLACE FUNCTION public.match_document_embeddings(
  query_embedding extensions.vector(768),
  p_profile_id uuid,
  threshold float DEFAULT 0.5,
  match_count int DEFAULT 10
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  chunk_text text,
  metadata jsonb,
  similarity float
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  RETURN QUERY
  SELECT
    de.id,
    de.document_id,
    de.chunk_text,
    de.metadata,
    (1 - (de.embedding <=> query_embedding))::float AS similarity
  FROM document_embeddings de
  WHERE de.profile_id = p_profile_id
    AND (1 - (de.embedding <=> query_embedding)) >= threshold
  ORDER BY de.embedding <=> query_embedding ASC
  LIMIT match_count;
END;
$$;

-- Restrict match_document_embeddings to service_role only
REVOKE ALL ON FUNCTION public.match_document_embeddings(extensions.vector, uuid, float, int) FROM public;
REVOKE ALL ON FUNCTION public.match_document_embeddings(extensions.vector, uuid, float, int) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.match_document_embeddings(extensions.vector, uuid, float, int) TO service_role;

-- ============================================================================
-- 1F. RLS policies for new tables
-- ============================================================================

-- document_embeddings
ALTER TABLE public.document_embeddings ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'document_embeddings' AND policyname = 'service_role_full_access') THEN
    CREATE POLICY "service_role_full_access" ON public.document_embeddings
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'document_embeddings' AND policyname = 'users_select_own_embeddings') THEN
    CREATE POLICY "users_select_own_embeddings" ON public.document_embeddings
      FOR SELECT TO authenticated
      USING ((select auth_owns_profile(profile_id)));
  END IF;
END $$;

-- extraction_sources
ALTER TABLE public.extraction_sources ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'extraction_sources' AND policyname = 'service_role_full_access') THEN
    CREATE POLICY "service_role_full_access" ON public.extraction_sources
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'extraction_sources' AND policyname = 'users_select_own_sources') THEN
    CREATE POLICY "users_select_own_sources" ON public.extraction_sources
      FOR SELECT TO authenticated
      USING ((select auth_owns_profile(profile_id)));
  END IF;
END $$;

-- conversations
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'conversations' AND policyname = 'service_role_full_access') THEN
    CREATE POLICY "service_role_full_access" ON public.conversations
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'conversations' AND policyname = 'users_select_own_conversations') THEN
    CREATE POLICY "users_select_own_conversations" ON public.conversations
      FOR SELECT TO authenticated
      USING ((select auth_is_user(user_id)));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'conversations' AND policyname = 'users_insert_own_conversations') THEN
    CREATE POLICY "users_insert_own_conversations" ON public.conversations
      FOR INSERT TO authenticated
      WITH CHECK ((select auth_is_user(user_id)));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'conversations' AND policyname = 'users_update_own_conversations') THEN
    CREATE POLICY "users_update_own_conversations" ON public.conversations
      FOR UPDATE TO authenticated
      USING ((select auth_is_user(user_id)));
  END IF;
END $$;

-- chat_messages
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'chat_messages' AND policyname = 'service_role_full_access') THEN
    CREATE POLICY "service_role_full_access" ON public.chat_messages
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'chat_messages' AND policyname = 'users_select_own_messages') THEN
    CREATE POLICY "users_select_own_messages" ON public.chat_messages
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM conversations c
          WHERE c.id = chat_messages.conversation_id
            AND (select auth_is_user(c.user_id))
        )
      );
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'chat_messages' AND policyname = 'users_insert_own_messages') THEN
    CREATE POLICY "users_insert_own_messages" ON public.chat_messages
      FOR INSERT TO authenticated
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM conversations c
          WHERE c.id = chat_messages.conversation_id
            AND (select auth_is_user(c.user_id))
        )
      );
  END IF;
END $$;

-- diagnoses
ALTER TABLE public.diagnoses ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'diagnoses' AND policyname = 'service_role_full_access') THEN
    CREATE POLICY "service_role_full_access" ON public.diagnoses
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'diagnoses' AND policyname = 'users_select_own_diagnoses') THEN
    CREATE POLICY "users_select_own_diagnoses" ON public.diagnoses
      FOR SELECT TO authenticated
      USING ((select auth_owns_profile(profile_id)));
  END IF;
END $$;

-- terminology_cache: service-only (no user RLS needed)
ALTER TABLE public.terminology_cache ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'terminology_cache' AND policyname = 'service_role_full_access') THEN
    CREATE POLICY "service_role_full_access" ON public.terminology_cache
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

-- ============================================================================
-- 1G. Updated_at triggers for new tables
-- ============================================================================

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'set_updated_at_conversations'
  ) THEN
    CREATE TRIGGER set_updated_at_conversations
      BEFORE UPDATE ON public.conversations
      FOR EACH ROW
      EXECUTE FUNCTION update_updated_at_column();
  END IF;
END $$;

-- ============================================================================
-- 1H. Realtime — enable for processing_jobs status changes
-- ============================================================================

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'processing_jobs'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.processing_jobs;
  END IF;
END $$;
