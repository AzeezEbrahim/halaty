-- ==========================================================================
-- FILE: 31_ai_functions.sql
-- SCHEMA: core
-- DESCRIPTION: AI service RPC functions — extraction save, vector search
--
-- FUNCTIONS: save_extraction_results, match_document_embeddings
-- DEPENDS ON: 11_documents, 13_health_records, 14_medications,
--             20_ai_tables, 29_foreign_keys
--
-- NOTES:
--   - Both functions are SECURITY DEFINER (run as owner)
--   - REVOKE/GRANT for service_role access is in 90_ai_grants.sql
--   - BUG FIX: save_extraction_results now uses frequency_count/frequency_unit
--     instead of the nonexistent "frequency" column
-- ==========================================================================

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
SET search_path TO 'public', 'extensions'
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
  _source_id uuid;
  _entity_index int;
  _lab_ids uuid[] := '{}';
  _vital_ids uuid[] := '{}';
  _med_ids uuid[] := '{}';
  _diag_ids uuid[] := '{}';
  _result jsonb := '{"lab_result_ids": [], "vital_sign_ids": [], "medication_ids": [], "diagnosis_ids": []}'::jsonb;
BEGIN
  -- 0. Assert document belongs to profile (prevent cross-profile linkage)
  IF NOT EXISTS (
    SELECT 1 FROM documents WHERE id = p_document_id AND profile_id = p_profile_id
  ) THEN
    RAISE EXCEPTION 'document % does not belong to profile %', p_document_id, p_profile_id;
  END IF;

  -- 0b. Delete old extraction data for this document (idempotent re-analysis)
  DELETE FROM extraction_sources WHERE document_id = p_document_id;
  DELETE FROM document_embeddings WHERE document_id = p_document_id;
  DELETE FROM lab_results WHERE document_id = p_document_id;
  DELETE FROM vital_signs WHERE document_id = p_document_id;
  DELETE FROM diagnoses WHERE document_id = p_document_id;
  DELETE FROM medications WHERE source_document_id = p_document_id AND ai_suggested = true;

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
      reference_min, reference_max,
      original_reference_min, original_reference_max,
      is_abnormal, is_critical,
      test_date, extraction_confidence,
      canonical_name, canonical_unit, normalized_value,
      raw_value_text, mapping_method, category, needs_review,
      notes, ai_notes
    ) VALUES (
      p_document_id, p_profile_id,
      _lab->>'test_name',
      _lab->>'test_code',
      COALESCE((_lab->>'value')::numeric, 0),
      COALESCE(_lab->>'unit', ''),
      (_lab->>'reference_min')::numeric,
      (_lab->>'reference_max')::numeric,
      (_lab->>'original_reference_min')::numeric,
      (_lab->>'original_reference_max')::numeric,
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
      COALESCE((_lab->>'needs_review')::boolean, false),
      _lab->>'notes',
      _lab->>'ai_notes'
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO _lab_id;

    IF _lab_id IS NOT NULL THEN
      _lab_ids := array_append(_lab_ids, _lab_id);
      _result := jsonb_set(_result, '{lab_result_ids}', _result->'lab_result_ids' || to_jsonb(_lab_id));
    END IF;
  END LOOP;

  -- 3. Insert vital_signs
  FOR _vital IN SELECT * FROM jsonb_array_elements(p_extraction_data->'vital_signs')
  LOOP
    INSERT INTO vital_signs (
      document_id, profile_id,
      vital_type, value_primary, value_secondary, unit,
      measurement_date, ai_notes
    ) VALUES (
      p_document_id, p_profile_id,
      _vital->>'vital_type',
      COALESCE((_vital->>'value_primary')::numeric, 0),
      (_vital->>'value_secondary')::numeric,
      COALESCE(_vital->>'unit', ''),
      (_vital->>'measurement_date')::date,
      _vital->>'ai_notes'
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO _vital_id;

    IF _vital_id IS NOT NULL THEN
      _vital_ids := array_append(_vital_ids, _vital_id);
      _result := jsonb_set(_result, '{vital_sign_ids}', _result->'vital_sign_ids' || to_jsonb(_vital_id));
    END IF;
  END LOOP;

  -- 4. Insert medications (with ai_suggested + source_document_id)
  -- Skip duplicates: don't insert if a medication with the same name already exists for this profile
  FOR _med IN SELECT * FROM jsonb_array_elements(p_extraction_data->'medications')
  LOOP
    -- Deduplicate: skip if medication with same name (case-insensitive) already exists
    IF EXISTS (
      SELECT 1 FROM medications
      WHERE profile_id = p_profile_id
        AND lower(trim(name)) = lower(trim(_med->>'name'))
    ) THEN
      CONTINUE;
    END IF;

    INSERT INTO medications (
      profile_id,
      source_document_id,
      name, dosage_amount, dosage_unit,
      frequency_count, frequency_unit,
      medication_code,
      ai_suggested, user_confirmed,
      instructions, ai_notes,
      start_date, end_date
    ) VALUES (
      p_profile_id,
      p_document_id,
      _med->>'name',
      (_med->>'dosage_amount')::numeric,
      _med->>'dosage_unit',
      (_med->>'frequency_count')::integer,
      _med->>'frequency_unit',
      _med->>'medication_code',
      COALESCE((_med->>'ai_suggested')::boolean, true),
      COALESCE((_med->>'user_confirmed')::boolean, false),
      COALESCE(_med->>'instructions', ''),
      _med->>'ai_notes',
      (_med->>'start_date')::date,
      (_med->>'end_date')::date
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO _med_id;

    IF _med_id IS NOT NULL THEN
      _med_ids := array_append(_med_ids, _med_id);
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
      mapping_method, needs_review, ai_notes
    ) VALUES (
      p_document_id, p_profile_id,
      _diag->>'name',
      _diag->>'diagnosis_code',
      COALESCE(_diag->>'code_system', 'ICD-10'),
      (_diag->>'diagnosis_date')::date,
      (_diag->>'extraction_confidence')::numeric,
      _diag->>'mapping_method',
      COALESCE((_diag->>'needs_review')::boolean, false),
      _diag->>'ai_notes'
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO _diag_id;

    IF _diag_id IS NOT NULL THEN
      _diag_ids := array_append(_diag_ids, _diag_id);
      _result := jsonb_set(_result, '{diagnosis_ids}', _result->'diagnosis_ids' || to_jsonb(_diag_id));
    END IF;
  END LOOP;

  -- 6. Insert extraction_sources (with entity_id resolved via entity_index)
  FOR _source IN SELECT * FROM jsonb_array_elements(p_extraction_data->'extraction_sources')
  LOOP
    -- Resolve entity_id from the collected ID arrays using entity_index
    _entity_index := (_source->>'entity_index')::int;
    _source_id := NULL;
    IF _entity_index IS NOT NULL THEN
      CASE _source->>'entity_type'
        WHEN 'lab_result' THEN
          IF _entity_index + 1 <= array_length(_lab_ids, 1) THEN
            _source_id := _lab_ids[_entity_index + 1]; -- 1-based array
          END IF;
        WHEN 'vital_sign' THEN
          IF _entity_index + 1 <= array_length(_vital_ids, 1) THEN
            _source_id := _vital_ids[_entity_index + 1];
          END IF;
        WHEN 'medication' THEN
          IF _entity_index + 1 <= array_length(_med_ids, 1) THEN
            _source_id := _med_ids[_entity_index + 1];
          END IF;
        WHEN 'diagnosis' THEN
          IF _entity_index + 1 <= array_length(_diag_ids, 1) THEN
            _source_id := _diag_ids[_entity_index + 1];
          END IF;
        ELSE NULL;
      END CASE;
    END IF;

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
      _source_id,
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

-- ---------------------------------------------------------------------------

-- match_canonical_concepts: vector similarity search on canonical_concepts
CREATE OR REPLACE FUNCTION public.match_canonical_concepts(
  query_embedding extensions.vector(768),
  p_concept_type text,
  p_user_id uuid DEFAULT NULL,
  threshold float DEFAULT 0.65,
  match_count int DEFAULT 5
)
RETURNS TABLE (
  id uuid,
  canonical_name text,
  canonical_code text,
  code_system text,
  category text,
  canonical_unit text,
  aliases text[],
  metadata jsonb,
  similarity float
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
BEGIN
  RETURN QUERY
  SELECT
    cc.id,
    cc.canonical_name,
    cc.canonical_code,
    cc.code_system,
    cc.category,
    cc.canonical_unit,
    cc.aliases,
    cc.metadata,
    (1 - (cc.embedding <=> query_embedding))::float AS similarity
  FROM canonical_concepts cc
  WHERE cc.concept_type = p_concept_type
    AND cc.embedding IS NOT NULL
    AND (cc.user_id IS NULL OR cc.user_id = p_user_id)
    AND (1 - (cc.embedding <=> query_embedding)) >= threshold
  ORDER BY cc.embedding <=> query_embedding ASC
  LIMIT match_count;
END;
$$;

-- ---------------------------------------------------------------------------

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
SET search_path TO 'public', 'extensions'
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
