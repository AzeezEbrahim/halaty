-- Migration: AI Service Schema
-- Adds tables, columns, RPC functions, and RLS policies needed by the Python AI service.
-- Depends on: 02_tables.sql, 03_functions_and_triggers.sql, 04_auth_helper_functions.sql

-- ============================================================================
-- 1A. Enable pgvector extension
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- ============================================================================
-- 1B. ALTER existing tables — add missing columns
-- ============================================================================

-- documents: add extraction metadata columns
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS extraction_visualization text,
  ADD COLUMN IF NOT EXISTS extraction_flow text,
  ADD COLUMN IF NOT EXISTS llm_provider text;

-- lab_results: add normalization and categorization columns
ALTER TABLE public.lab_results
  ADD COLUMN IF NOT EXISTS canonical_name text,
  ADD COLUMN IF NOT EXISTS canonical_unit text,
  ADD COLUMN IF NOT EXISTS normalized_value numeric(18,6),
  ADD COLUMN IF NOT EXISTS raw_value_text text,
  ADD COLUMN IF NOT EXISTS mapping_method text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS needs_review boolean DEFAULT false;

-- medications: add ATC code column
ALTER TABLE public.medications
  ADD COLUMN IF NOT EXISTS medication_code text;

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
  embedding extensions.vector(1536) NOT NULL,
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

-- extraction_sources: bounding box provenance for extracted entities
CREATE TABLE IF NOT EXISTS public.extraction_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  source_type text,
  bounding_box jsonb,
  char_interval jsonb,
  created_at timestamptz DEFAULT now()
);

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

-- ============================================================================
-- 1D. RPC functions
-- ============================================================================

-- save_extraction_results: atomic transactional save of all extraction data
CREATE OR REPLACE FUNCTION public.save_extraction_results(
  p_document_id uuid,
  p_profile_id uuid,
  p_extraction_data jsonb,
  p_extraction_flow text,
  p_llm_provider text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _lab jsonb;
  _vital jsonb;
  _med jsonb;
  _source jsonb;
BEGIN
  -- 1. Update document with extracted text, summary, visualization, flow, provider
  UPDATE documents SET
    extracted_text     = p_extraction_data->>'extracted_text',
    ai_summary         = p_extraction_data->>'summary',
    extraction_visualization = p_extraction_data->>'visualization_html',
    extraction_flow    = p_extraction_flow,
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
    ON CONFLICT DO NOTHING;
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
    ON CONFLICT DO NOTHING;
  END LOOP;

  -- 4. Insert medications
  FOR _med IN SELECT * FROM jsonb_array_elements(p_extraction_data->'medications')
  LOOP
    INSERT INTO medications (
      profile_id,
      name, dosage_amount, dosage_unit, frequency,
      medication_code
    ) VALUES (
      p_profile_id,
      _med->>'name',
      (_med->>'dosage_amount')::numeric,
      _med->>'dosage_unit',
      _med->>'frequency',
      _med->>'medication_code'
    )
    ON CONFLICT DO NOTHING;
  END LOOP;

  -- 5. Insert extraction_sources
  FOR _source IN SELECT * FROM jsonb_array_elements(p_extraction_data->'extraction_sources')
  LOOP
    INSERT INTO extraction_sources (
      document_id, profile_id,
      entity_type, source_type,
      bounding_box, char_interval
    ) VALUES (
      p_document_id, p_profile_id,
      _source->>'entity_type',
      _source->>'source_type',
      _source->'bounding_box',
      _source->'char_interval'
    );
  END LOOP;

  RETURN true;
END;
$$;

-- match_document_embeddings: vector similarity search for RAG
CREATE OR REPLACE FUNCTION public.match_document_embeddings(
  query_embedding extensions.vector(1536),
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

-- ============================================================================
-- 1E. RLS policies for new tables
-- ============================================================================

-- document_embeddings
ALTER TABLE public.document_embeddings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_full_access" ON public.document_embeddings
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_select_own_embeddings" ON public.document_embeddings
  FOR SELECT TO authenticated
  USING (auth_owns_profile(profile_id));

-- extraction_sources
ALTER TABLE public.extraction_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_full_access" ON public.extraction_sources
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_select_own_sources" ON public.extraction_sources
  FOR SELECT TO authenticated
  USING (auth_owns_profile(profile_id));

-- conversations
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_full_access" ON public.conversations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_select_own_conversations" ON public.conversations
  FOR SELECT TO authenticated
  USING (auth_is_user(user_id));

CREATE POLICY "users_insert_own_conversations" ON public.conversations
  FOR INSERT TO authenticated
  WITH CHECK (auth_is_user(user_id));

CREATE POLICY "users_update_own_conversations" ON public.conversations
  FOR UPDATE TO authenticated
  USING (auth_is_user(user_id));

-- chat_messages
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_full_access" ON public.chat_messages
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_select_own_messages" ON public.chat_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = chat_messages.conversation_id
        AND auth_is_user(c.user_id)
    )
  );

CREATE POLICY "users_insert_own_messages" ON public.chat_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = chat_messages.conversation_id
        AND auth_is_user(c.user_id)
    )
  );

-- terminology_cache: service-only (no user RLS needed)
ALTER TABLE public.terminology_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_full_access" ON public.terminology_cache
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ============================================================================
-- 1F. Updated_at triggers for new tables
-- ============================================================================

CREATE TRIGGER set_updated_at_conversations
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 1G. Realtime — enable for processing_jobs status changes
-- ============================================================================

ALTER PUBLICATION supabase_realtime ADD TABLE public.processing_jobs;
