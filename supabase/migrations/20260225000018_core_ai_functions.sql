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
  _lab_sort_order int := 0;
  _lab_ids uuid[] := '{}';
  _vital_ids uuid[] := '{}';
  _med_ids uuid[] := '{}';
  _diag_ids uuid[] := '{}';
  _result jsonb := '{"lab_result_ids": [], "vital_sign_ids": [], "medication_ids": [], "diagnosis_ids": []}'::jsonb;
  -- Duplicate tracking
  _dup_lab_count int := 0;
  _dup_vital_count int := 0;
  _dup_med_count int := 0;
  _dup_diag_count int := 0;
  _dup_doc_ids uuid[] := '{}';
  _existing_doc_id uuid;
BEGIN
  -- 0. Assert document belongs to profile (prevent cross-profile linkage)
  IF NOT EXISTS (
    SELECT 1 FROM documents WHERE id = p_document_id AND profile_id = p_profile_id
  ) THEN
    RAISE EXCEPTION 'document % does not belong to profile %', p_document_id, p_profile_id;
  END IF;

  -- 0b. Delete old extraction data for this document (idempotent re-analysis)
  -- Preserve user-verified lab results — they represent manual corrections
  DELETE FROM extraction_sources WHERE document_id = p_document_id;
  DELETE FROM document_embeddings WHERE document_id = p_document_id;
  DELETE FROM lab_results WHERE document_id = p_document_id AND verified_by_user = false;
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
    -- Skip if a user-verified row for this test already exists in this document
    -- (preserved from the DELETE above — user corrections take priority over AI re-extraction)
    -- Still add the verified lab's ID to _lab_ids to keep entity_index alignment
    -- so extraction_sources (bboxes) get correctly re-linked.
    SELECT lr.id INTO _lab_id FROM lab_results lr
    WHERE lr.document_id = p_document_id
      AND lr.verified_by_user = true
      AND lower(trim(COALESCE(lr.canonical_name, lr.test_name))) = lower(trim(COALESCE(_lab->>'canonical_name', _lab->>'test_name')))
    LIMIT 1;
    IF _lab_id IS NOT NULL THEN
      -- Update sort_order for the preserved verified row
      UPDATE lab_results SET sort_order = _lab_sort_order WHERE id = _lab_id;
      _lab_ids := array_append(_lab_ids, _lab_id);
      _result := jsonb_set(_result, '{lab_result_ids}', _result->'lab_result_ids' || to_jsonb(_lab_id));
      _lab_id := NULL;
      _lab_sort_order := _lab_sort_order + 1;
      CONTINUE;
    END IF;

    -- Deduplicate: skip if same test result already exists for this profile (cross-document)
    -- Uses canonical_name when available, falls back to test_name for unmapped results.
    SELECT lr.document_id INTO _existing_doc_id
    FROM lab_results lr
    WHERE lr.profile_id = p_profile_id
      AND lower(trim(COALESCE(lr.canonical_name, lr.test_name))) = lower(trim(COALESCE(_lab->>'canonical_name', _lab->>'test_name')))
      AND lr.test_date IS NOT DISTINCT FROM (_lab->>'test_date')::date
      AND lr.value = COALESCE((_lab->>'value')::numeric, 0)
      AND lower(trim(COALESCE(lr.canonical_unit, lr.unit))) = lower(trim(COALESCE(_lab->>'canonical_unit', _lab->>'unit', '')))
    LIMIT 1;
    IF _existing_doc_id IS NOT NULL THEN
      _dup_lab_count := _dup_lab_count + 1;
      IF NOT (_existing_doc_id = ANY(_dup_doc_ids)) THEN
        _dup_doc_ids := array_append(_dup_doc_ids, _existing_doc_id);
      END IF;
      _existing_doc_id := NULL;
      CONTINUE;
    END IF;

    INSERT INTO lab_results (
      document_id, profile_id,
      test_name, test_code, value, unit,
      reference_min, reference_max,
      original_reference_min, original_reference_max,
      is_abnormal, is_critical,
      test_date, extraction_confidence,
      canonical_name, canonical_unit, normalized_value,
      raw_value_text, mapping_method, category, needs_review,
      notes, ai_notes, sort_order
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
      _lab->>'ai_notes',
      _lab_sort_order
    )
    ON CONFLICT (profile_id, lower(trim(COALESCE(canonical_name, test_name))), COALESCE(test_date, '1900-01-01'::date), value, lower(trim(COALESCE(canonical_unit, unit)))) DO NOTHING
    RETURNING id INTO _lab_id;

    IF _lab_id IS NOT NULL THEN
      _lab_ids := array_append(_lab_ids, _lab_id);
      _result := jsonb_set(_result, '{lab_result_ids}', _result->'lab_result_ids' || to_jsonb(_lab_id));
    END IF;
    _lab_sort_order := _lab_sort_order + 1;
  END LOOP;

  -- 3. Insert vital_signs
  FOR _vital IN SELECT * FROM jsonb_array_elements(p_extraction_data->'vital_signs')
  LOOP
    -- Deduplicate: skip if same vital sign already exists for this profile (cross-document)
    SELECT vs.document_id INTO _existing_doc_id
    FROM vital_signs vs
    WHERE vs.profile_id = p_profile_id
      AND lower(trim(vs.vital_type)) = lower(trim(_vital->>'vital_type'))
      AND vs.measurement_date IS NOT DISTINCT FROM (_vital->>'measurement_date')::date
      AND vs.value_primary = COALESCE((_vital->>'value_primary')::numeric, 0)
      AND lower(trim(vs.unit)) = lower(trim(COALESCE(_vital->>'unit', '')))
    LIMIT 1;
    IF _existing_doc_id IS NOT NULL THEN
      _dup_vital_count := _dup_vital_count + 1;
      IF NOT (_existing_doc_id = ANY(_dup_doc_ids)) THEN
        _dup_doc_ids := array_append(_dup_doc_ids, _existing_doc_id);
      END IF;
      _existing_doc_id := NULL;
      CONTINUE;
    END IF;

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
    ON CONFLICT (profile_id, lower(trim(vital_type)), COALESCE(measurement_date, '1900-01-01'::date), value_primary, lower(trim(unit))) DO NOTHING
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
    -- Use m.id (never NULL) to detect existence; source_document_id may be NULL
    -- (e.g. after the linked document was deleted via ON DELETE SET NULL).
    SELECT m.id, m.source_document_id INTO _med_id, _existing_doc_id
    FROM medications m
    WHERE m.profile_id = p_profile_id
      AND lower(trim(m.name)) = lower(trim(_med->>'name'))
    LIMIT 1;
    IF _med_id IS NOT NULL THEN
      _dup_med_count := _dup_med_count + 1;
      IF _existing_doc_id IS NOT NULL AND NOT (_existing_doc_id = ANY(_dup_doc_ids)) THEN
        _dup_doc_ids := array_append(_dup_doc_ids, _existing_doc_id);
      END IF;
      _med_id := NULL;
      _existing_doc_id := NULL;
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
    -- Deduplicate: skip if same diagnosis already exists for this profile (cross-document)
    SELECT d.document_id INTO _existing_doc_id
    FROM diagnoses d
    WHERE d.profile_id = p_profile_id
      AND lower(trim(d.name)) = lower(trim(_diag->>'name'))
      AND d.diagnosis_date IS NOT DISTINCT FROM (_diag->>'diagnosis_date')::date
    LIMIT 1;
    IF _existing_doc_id IS NOT NULL THEN
      _dup_diag_count := _dup_diag_count + 1;
      IF NOT (_existing_doc_id = ANY(_dup_doc_ids)) THEN
        _dup_doc_ids := array_append(_dup_doc_ids, _existing_doc_id);
      END IF;
      _existing_doc_id := NULL;
      CONTINUE;
    END IF;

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
    ON CONFLICT (profile_id, lower(trim(name)), COALESCE(diagnosis_date, '1900-01-01'::date)) DO NOTHING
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

  -- Store duplicate info in document ai_metadata for list display
  IF _dup_lab_count + _dup_vital_count + _dup_med_count + _dup_diag_count > 0 THEN
    UPDATE documents SET
      ai_metadata = COALESCE(ai_metadata, '{}'::jsonb) || jsonb_build_object(
        'duplicates', jsonb_build_object(
          'total', _dup_lab_count + _dup_vital_count + _dup_med_count + _dup_diag_count,
          'source_document_ids', to_jsonb(_dup_doc_ids)
        )
      )
    WHERE id = p_document_id;
  END IF;

  -- Append duplicate tracking info
  _result := _result || jsonb_build_object(
    'duplicates', jsonb_build_object(
      'lab_results', _dup_lab_count,
      'vital_signs', _dup_vital_count,
      'medications', _dup_med_count,
      'diagnoses', _dup_diag_count,
      'total', _dup_lab_count + _dup_vital_count + _dup_med_count + _dup_diag_count,
      'source_document_ids', to_jsonb(_dup_doc_ids)
    )
  );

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


-- ==========================================================================
-- Pipeline monitoring stats (sandbox dashboard)
-- ==========================================================================

-- Job status breakdown
CREATE OR REPLACE FUNCTION public.pipeline_job_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'total', COUNT(*),
    'completed', COUNT(*) FILTER (WHERE status = 'completed'),
    'failed', COUNT(*) FILTER (WHERE status = 'failed'),
    'pending', COUNT(*) FILTER (WHERE status = 'pending'),
    'processing', COUNT(*) FILTER (WHERE status = 'processing'),
    'avg_duration_ms', ROUND(AVG(
      EXTRACT(EPOCH FROM (completed_at - started_at)) * 1000
    ) FILTER (WHERE status = 'completed' AND started_at IS NOT NULL AND completed_at IS NOT NULL)),
    'total_duration_ms', ROUND(SUM(
      EXTRACT(EPOCH FROM (completed_at - started_at)) * 1000
    ) FILTER (WHERE status = 'completed' AND started_at IS NOT NULL AND completed_at IS NOT NULL))
  )
  FROM processing_jobs
  WHERE job_type = 'ocr';
$$;

-- Lab result quality metrics
CREATE OR REPLACE FUNCTION public.pipeline_lab_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'total_labs', COUNT(*),
    'canonical_mapped', COUNT(*) FILTER (WHERE canonical_name IS NOT NULL),
    'normalized', COUNT(*) FILTER (WHERE normalized_value IS NOT NULL),
    'needs_review', COUNT(*) FILTER (WHERE needs_review = true),
    'abnormal', COUNT(*) FILTER (WHERE is_abnormal = true),
    'has_ref_range', COUNT(*) FILTER (WHERE reference_min IS NOT NULL OR reference_max IS NOT NULL),
    'avg_confidence', ROUND(AVG(extraction_confidence)::numeric, 3),
    'docs_with_labs', COUNT(DISTINCT document_id),
    'total_docs', (SELECT COUNT(*) FROM documents)
  )
  FROM lab_results;
$$;

-- Mapping method distribution
CREATE OR REPLACE FUNCTION public.pipeline_mapping_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'method', COALESCE(mapping_method, 'unmapped'),
    'count', cnt
  )), '[]'::jsonb)
  FROM (
    SELECT mapping_method, COUNT(*) as cnt
    FROM lab_results
    GROUP BY mapping_method
    ORDER BY cnt DESC
  ) sub;
$$;
