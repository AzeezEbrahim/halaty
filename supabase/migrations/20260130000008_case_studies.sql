-- Migration: 00008_case_studies.sql
-- Purpose: Create case_studies and case_study_items tables
-- Layer: Core (Portable PostgreSQL)

-- Case Studies (curated collections for sharing)
CREATE TABLE case_studies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    patient_display_name TEXT NOT NULL, -- Privacy-controlled name for sharing
    chief_complaint TEXT,
    history_summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT case_studies_title_length CHECK (char_length(title) BETWEEN 1 AND 255)
);

CREATE INDEX idx_case_studies_profile_id ON case_studies(profile_id);
CREATE INDEX idx_case_studies_user_id ON case_studies(created_by_user_id);

-- Case Study Items (links documents/imaging to case study)
CREATE TABLE case_study_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_study_id UUID NOT NULL REFERENCES case_studies(id) ON DELETE CASCADE,
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    imaging_study_id UUID REFERENCES imaging_studies(id) ON DELETE CASCADE,
    display_order INTEGER NOT NULL DEFAULT 1,
    context_notes TEXT NOT NULL DEFAULT '',
    include_ai_summary BOOLEAN NOT NULL DEFAULT true,
    include_extracted_data BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Must have either document or imaging study
    CONSTRAINT case_study_items_has_reference CHECK (
        document_id IS NOT NULL OR imaging_study_id IS NOT NULL
    ),
    CONSTRAINT case_study_items_display_order_positive CHECK (display_order > 0)
);

CREATE INDEX idx_case_study_items_case_id ON case_study_items(case_study_id);
CREATE INDEX idx_case_study_items_document_id ON case_study_items(document_id) WHERE document_id IS NOT NULL;
CREATE INDEX idx_case_study_items_imaging_id ON case_study_items(imaging_study_id) WHERE imaging_study_id IS NOT NULL;

COMMENT ON TABLE case_studies IS 'Curated collection of documents/images for sharing with healthcare providers';
COMMENT ON COLUMN case_studies.patient_display_name IS 'Privacy-controlled name shown to recipients';
COMMENT ON COLUMN case_studies.chief_complaint IS 'Main medical concern for this case';
COMMENT ON TABLE case_study_items IS 'Links documents/imaging to a case study with display options';
