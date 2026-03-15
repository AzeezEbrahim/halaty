-- ==========================================================================
-- FILE: 15_case_studies.sql
-- SCHEMA: core
-- DESCRIPTION: Curated collections of records for sharing with doctors
--
-- TABLES: case_studies, case_study_items
-- DEPENDS ON: 00_extensions, 01_enums
--
-- NOTES:
--   - A case study groups documents, imaging, and medications for sharing
--   - case_study_items can link to documents, imaging_studies, or medications
--   - FKs are in 29_foreign_keys.sql
-- ==========================================================================

CREATE TABLE public.case_studies (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    created_by_user_id uuid NOT NULL,
    title text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    voice_note_id uuid,
    profile_visibility jsonb DEFAULT '{"showName": true, "showGender": true, "showAllergies": true, "showBloodType": true, "showContactInfo": true, "showDateOfBirth": true, "showMeasurements": true, "showProfileImage": true, "showImportantNotes": true, "showChronicConditions": true, "showSmokerStatus": true, "showNicotineStatus": true, "showFamilyChronicDiseases": true}'::jsonb NOT NULL,
    idempotency_key uuid,
    CONSTRAINT case_studies_pkey PRIMARY KEY (id),
    CONSTRAINT case_studies_title_length CHECK (char_length(title) >= 1 AND char_length(title) <= 255),
    CONSTRAINT case_studies_idempotency_key_unique UNIQUE (idempotency_key),
    CONSTRAINT case_studies_profile_title_unique UNIQUE (profile_id, title)
);
COMMENT ON TABLE public.case_studies IS 'Curated collection of documents/images for sharing with healthcare providers';
COMMENT ON COLUMN public.case_studies.description IS 'Notes/message for the doctor viewing this case study';
COMMENT ON COLUMN public.case_studies.voice_note_id IS 'Optional voice note attached to this case study';

CREATE INDEX idx_case_studies_profile_id ON public.case_studies USING btree (profile_id);
CREATE INDEX idx_case_studies_user_id ON public.case_studies USING btree (created_by_user_id);

-- ---------------------------------------------------------------------------

CREATE TABLE public.case_study_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    case_study_id uuid NOT NULL,
    document_id uuid,
    imaging_study_id uuid,
    display_order integer DEFAULT 1 NOT NULL,
    context_notes text DEFAULT ''::text NOT NULL,
    include_ai_summary boolean DEFAULT true NOT NULL,
    include_extracted_data boolean DEFAULT true NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    medication_id uuid,
    linked_imaging_item_id uuid,
    CONSTRAINT case_study_items_pkey PRIMARY KEY (id),
    CONSTRAINT case_study_items_display_order_positive CHECK (display_order > 0),
    CONSTRAINT case_study_items_has_reference CHECK (document_id IS NOT NULL OR imaging_study_id IS NOT NULL OR medication_id IS NOT NULL)
);
COMMENT ON TABLE public.case_study_items IS 'Links documents/imaging to a case study with display options';

CREATE INDEX idx_case_study_items_case_id ON public.case_study_items USING btree (case_study_id);
CREATE INDEX idx_case_study_items_document_id ON public.case_study_items USING btree (document_id) WHERE (document_id IS NOT NULL);
CREATE INDEX idx_case_study_items_imaging_id ON public.case_study_items USING btree (imaging_study_id) WHERE (imaging_study_id IS NOT NULL);
CREATE INDEX idx_case_study_items_medication_id ON public.case_study_items USING btree (medication_id) WHERE (medication_id IS NOT NULL);
CREATE INDEX idx_case_study_items_linked_imaging ON public.case_study_items USING btree (linked_imaging_item_id) WHERE (linked_imaging_item_id IS NOT NULL);
