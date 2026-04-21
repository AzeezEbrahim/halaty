-- ==========================================================================
-- FILE: 14_medications.sql
-- SCHEMA: core
-- DESCRIPTION: Tracked medications with dosage, frequency, and AI suggestions
--
-- TABLES: medications
-- DEPENDS ON: 00_extensions, 01_enums
--
-- NOTES:
--   - AI columns (medication_code, source_document_id, ai_suggested,
--     user_confirmed) merged from the former 10_ai_service_schema.sql
--   - FKs are in 29_foreign_keys.sql
-- ==========================================================================

CREATE TABLE public.medications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    name text NOT NULL,
    instructions text DEFAULT ''::text NOT NULL,
    start_date date,
    end_date date,
    is_active boolean DEFAULT true NOT NULL,
    photo_path text,
    prescribed_by text,
    prescribed_for text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    prescription_document_id uuid,
    related_imaging_id uuid,
    dosage_amount numeric(10,2),
    dosage_unit text,
    frequency_count integer,
    frequency_unit text,
    -- AI extraction columns
    medication_code text,
    source_document_id uuid,
    ai_suggested boolean DEFAULT false,
    user_confirmed boolean DEFAULT false,
    ai_notes text,
    CONSTRAINT medications_pkey PRIMARY KEY (id),
    CONSTRAINT medications_profile_name_unique UNIQUE (profile_id, name),
    CONSTRAINT medications_name_length CHECK (char_length(name) >= 1 AND char_length(name) <= 255),
    CONSTRAINT medications_date_order CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date),
    CONSTRAINT medications_dosage_amount_positive CHECK (dosage_amount IS NULL OR dosage_amount > 0),
    CONSTRAINT medications_dosage_both_or_neither CHECK ((dosage_amount IS NULL AND dosage_unit IS NULL) OR (dosage_amount IS NOT NULL AND dosage_unit IS NOT NULL)),
    CONSTRAINT medications_dosage_unit_valid CHECK (dosage_unit IS NULL OR dosage_unit = ANY (ARRAY['mg','g','mcg','ml','IU','tablet','capsule','drop','puff','patch','unit'])),
    CONSTRAINT medications_frequency_unit_valid CHECK (frequency_unit IS NULL OR frequency_unit = ANY (ARRAY['hour','day','week','month','year','as_needed'])),
    CONSTRAINT medications_frequency_consistency CHECK (
        (frequency_unit IS NULL AND frequency_count IS NULL) OR
        (frequency_unit = 'as_needed' AND frequency_count IS NULL) OR
        (frequency_unit IN ('hour','day','week','month','year') AND frequency_count IS NOT NULL AND frequency_count >= 1)
    )
);
COMMENT ON TABLE public.medications IS 'Tracked medication with dosage, frequency, and status';
COMMENT ON COLUMN public.medications.is_active IS 'Currently taking this medication';
COMMENT ON COLUMN public.medications.photo_path IS 'Storage path: {user_id}/{profile_id}/{med_id}.{ext}';
COMMENT ON COLUMN public.medications.prescription_document_id IS 'Optional link to prescription document';
COMMENT ON COLUMN public.medications.related_imaging_id IS 'Optional link to related imaging study';
COMMENT ON COLUMN public.medications.dosage_amount IS 'Numeric dosage amount, e.g. 500';
COMMENT ON COLUMN public.medications.dosage_unit IS 'Dosage unit: mg, g, mcg, ml, IU, tablet, capsule, drop, puff, patch, unit';
COMMENT ON COLUMN public.medications.frequency_count IS 'Interval count, e.g. 4 for every 4 hours, 1 for daily, 3 for every 3 months';
COMMENT ON COLUMN public.medications.frequency_unit IS 'Interval unit: hour, day, week, month, year, as_needed';
COMMENT ON COLUMN public.medications.medication_code IS 'ATC code for the medication';
COMMENT ON COLUMN public.medications.source_document_id IS 'Document from which this medication was AI-extracted';
COMMENT ON COLUMN public.medications.ai_suggested IS 'Whether this medication was suggested by AI extraction';
COMMENT ON COLUMN public.medications.user_confirmed IS 'Whether the user has confirmed this AI suggestion';

CREATE INDEX idx_medications_profile_id ON public.medications USING btree (profile_id);
CREATE INDEX idx_medications_name ON public.medications USING btree (name);
CREATE INDEX idx_medications_active ON public.medications USING btree (profile_id) WHERE (is_active = true);
CREATE INDEX idx_medications_document ON public.medications USING btree (prescription_document_id) WHERE (prescription_document_id IS NOT NULL);
CREATE INDEX idx_medications_imaging ON public.medications USING btree (related_imaging_id) WHERE (related_imaging_id IS NOT NULL);
CREATE INDEX idx_medications_source_document ON public.medications USING btree (source_document_id) WHERE (source_document_id IS NOT NULL);
CREATE INDEX idx_medications_ai_suggested ON public.medications USING btree (profile_id) WHERE (ai_suggested = true AND user_confirmed = false);
