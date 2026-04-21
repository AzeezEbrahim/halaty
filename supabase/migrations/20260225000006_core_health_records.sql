-- ==========================================================================
-- FILE: 13_health_records.sql
-- SCHEMA: core
-- DESCRIPTION: Lab results, vital signs, and diagnoses
--
-- TABLES: lab_results, vital_signs, diagnoses
-- DEPENDS ON: 00_extensions, 01_enums
--
-- NOTES:
--   - lab_results AI columns (canonical_name, canonical_unit, normalized_value,
--     raw_value_text, mapping_method, category, needs_review) merged from
--     the former 10_ai_service_schema.sql ALTER TABLE
--   - diagnoses table moved from 10_ai_service_schema.sql
--   - FKs are in 29_foreign_keys.sql
-- ==========================================================================

CREATE TABLE public.lab_results (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    test_name text NOT NULL,
    test_code text,
    value numeric(18,6) NOT NULL,
    unit text NOT NULL,
    reference_min numeric(18,6),
    reference_max numeric(18,6),
    is_abnormal boolean DEFAULT false NOT NULL,
    is_critical boolean DEFAULT false NOT NULL,
    test_date date,
    extraction_confidence numeric(3,2),
    verified_by_user boolean DEFAULT false NOT NULL,
    -- Original reference range (before unit conversion)
    original_reference_min numeric(18,6),
    original_reference_max numeric(18,6),
    -- DB-driven reference range (from canonical_concepts.metadata)
    db_reference_min numeric(18,6),
    db_reference_max numeric(18,6),
    -- AI normalization columns
    canonical_name text,
    canonical_unit text,
    normalized_value numeric(18,6),
    raw_value_text text,
    mapping_method text,
    category text,
    needs_review boolean DEFAULT false,
    notes text,
    ai_notes text,
    sort_order smallint DEFAULT 0 NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT lab_results_pkey PRIMARY KEY (id),
    CONSTRAINT lab_results_confidence_range CHECK (extraction_confidence IS NULL OR (extraction_confidence >= 0 AND extraction_confidence <= 1))
);
COMMENT ON TABLE public.lab_results IS 'Extracted test result from a document';
COMMENT ON COLUMN public.lab_results.test_code IS 'LOINC code if available for interoperability';
COMMENT ON COLUMN public.lab_results.extraction_confidence IS 'AI confidence score 0.00-1.00';
COMMENT ON COLUMN public.lab_results.canonical_name IS 'Normalized test name from terminology mapping';
COMMENT ON COLUMN public.lab_results.canonical_unit IS 'Normalized unit from terminology mapping';
COMMENT ON COLUMN public.lab_results.mapping_method IS 'How the term was mapped: exact, fuzzy, llm, unmapped';
COMMENT ON COLUMN public.lab_results.db_reference_min IS 'Reference range from canonical_concepts metadata (when document has no range)';
COMMENT ON COLUMN public.lab_results.db_reference_max IS 'Reference range from canonical_concepts metadata (when document has no range)';

CREATE INDEX idx_lab_results_profile_id ON public.lab_results USING btree (profile_id);
CREATE INDEX idx_lab_results_document_id ON public.lab_results USING btree (document_id);
CREATE INDEX idx_lab_results_test_name ON public.lab_results USING btree (test_name);
CREATE INDEX idx_lab_results_test_date ON public.lab_results USING btree (test_date DESC NULLS LAST);
CREATE INDEX idx_lab_results_abnormal ON public.lab_results USING btree (profile_id) WHERE (is_abnormal = true);

-- Cross-document dedup: same profile, canonical test name, date, value, unit = duplicate
-- Uses canonical_name when available (post-mapping), falls back to test_name for unmapped.
CREATE UNIQUE INDEX idx_lab_results_dedup
  ON public.lab_results (profile_id, lower(trim(COALESCE(canonical_name, test_name))), COALESCE(test_date, '1900-01-01'::date), value, lower(trim(COALESCE(canonical_unit, unit))));

-- ---------------------------------------------------------------------------

CREATE TABLE public.vital_signs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    document_id uuid,
    vital_type text NOT NULL,
    value_primary numeric(10,2) NOT NULL,
    value_secondary numeric(10,2),
    unit text NOT NULL,
    measurement_date date,
    measurement_method text,
    notes text DEFAULT ''::text NOT NULL,
    ai_notes text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT vital_signs_pkey PRIMARY KEY (id)
);
COMMENT ON TABLE public.vital_signs IS 'Health measurement (blood pressure, heart rate, etc.)';
COMMENT ON COLUMN public.vital_signs.value_primary IS 'Primary value (systolic for BP)';
COMMENT ON COLUMN public.vital_signs.value_secondary IS 'Secondary value (diastolic for BP)';

CREATE INDEX idx_vital_signs_profile_id ON public.vital_signs USING btree (profile_id);
CREATE INDEX idx_vital_signs_type_date ON public.vital_signs USING btree (vital_type, measurement_date DESC NULLS LAST);

-- Cross-document dedup: same profile, type, date, value, unit = duplicate
CREATE UNIQUE INDEX idx_vital_signs_dedup
  ON public.vital_signs (profile_id, lower(trim(vital_type)), COALESCE(measurement_date, '1900-01-01'::date), value_primary, lower(trim(unit)));

-- ---------------------------------------------------------------------------

CREATE TABLE public.diagnoses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    name text NOT NULL,
    diagnosis_code text,
    code_system text DEFAULT 'ICD-10',
    diagnosis_date date,
    extraction_confidence numeric(3,2),
    mapping_method text,
    needs_review boolean DEFAULT false,
    ai_notes text,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT diagnoses_pkey PRIMARY KEY (id)
);
COMMENT ON TABLE public.diagnoses IS 'Extracted diagnosis entities from documents';
COMMENT ON COLUMN public.diagnoses.diagnosis_code IS 'ICD-10 code';
COMMENT ON COLUMN public.diagnoses.mapping_method IS 'How the code was mapped: exact, fuzzy, llm, unmapped';

CREATE INDEX idx_diagnoses_document_id ON public.diagnoses USING btree (document_id);
CREATE INDEX idx_diagnoses_profile_id ON public.diagnoses USING btree (profile_id);
CREATE INDEX idx_diagnoses_code ON public.diagnoses USING btree (diagnosis_code) WHERE diagnosis_code IS NOT NULL;

-- Cross-document dedup: same profile, name, date = duplicate
CREATE UNIQUE INDEX idx_diagnoses_dedup
  ON public.diagnoses (profile_id, lower(trim(name)), COALESCE(diagnosis_date, '1900-01-01'::date));
