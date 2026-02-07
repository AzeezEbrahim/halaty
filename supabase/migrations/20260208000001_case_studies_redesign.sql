-- Case Studies Redesign Migration
-- Adds medication_id to case_study_items, drops unused columns from case_studies

-- 1. Add medication_id to case_study_items
ALTER TABLE case_study_items ADD COLUMN medication_id UUID REFERENCES medications(id) ON DELETE CASCADE;

-- 2. Update constraint: must have at least one of document_id, imaging_study_id, or medication_id
ALTER TABLE case_study_items DROP CONSTRAINT case_study_items_has_reference;
ALTER TABLE case_study_items ADD CONSTRAINT case_study_items_has_reference CHECK (
  document_id IS NOT NULL OR imaging_study_id IS NOT NULL OR medication_id IS NOT NULL
);

-- 3. Add index on medication_id
CREATE INDEX idx_case_study_items_medication_id ON case_study_items(medication_id) WHERE medication_id IS NOT NULL;

-- 4. Drop unused columns from case_studies
ALTER TABLE case_studies DROP COLUMN patient_display_name;
ALTER TABLE case_studies DROP COLUMN chief_complaint;
ALTER TABLE case_studies DROP COLUMN history_summary;

-- 5. Add comment clarifying repurposed description
COMMENT ON COLUMN case_studies.description IS 'Notes/message for the doctor viewing this case study';
