-- ==========================================================================
-- FILE: 12_imaging.sql
-- SCHEMA: core
-- DESCRIPTION: DICOM medical imaging studies, series, and instances
--
-- TABLES: imaging_studies, imaging_series, imaging_instances
-- DEPENDS ON: 00_extensions, 01_enums
--
-- NOTES:
--   - Follows DICOM hierarchy: Study → Series → Instance
--   - study_instance_uid is globally unique per DICOM standard
--   - FKs are in 29_foreign_keys.sql
-- ==========================================================================

CREATE TABLE public.imaging_studies (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    title text NOT NULL,
    study_instance_uid text NOT NULL,
    study_date date,
    modality public.imaging_modality NOT NULL,
    body_part text,
    series_count integer DEFAULT 0 NOT NULL,
    image_count integer DEFAULT 0 NOT NULL,
    folder_path text NOT NULL,
    processing_status public.processing_status DEFAULT 'pending'::public.processing_status NOT NULL,
    ai_summary text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT imaging_studies_pkey PRIMARY KEY (id),
    CONSTRAINT imaging_studies_profile_study_uid_unique UNIQUE (profile_id, study_instance_uid)
);
COMMENT ON TABLE public.imaging_studies IS 'DICOM medical imaging study containing series and instances';
COMMENT ON COLUMN public.imaging_studies.study_instance_uid IS 'DICOM Study Instance UID (globally unique)';
COMMENT ON COLUMN public.imaging_studies.folder_path IS 'Storage folder: {user_id}/{profile_id}/{study_id}/';

CREATE INDEX idx_imaging_studies_profile_id ON public.imaging_studies USING btree (profile_id);
CREATE INDEX idx_imaging_studies_study_date ON public.imaging_studies USING btree (study_date DESC NULLS LAST);
CREATE INDEX idx_imaging_studies_modality ON public.imaging_studies USING btree (modality);
CREATE INDEX idx_imaging_studies_study_uid ON public.imaging_studies USING btree (study_instance_uid);

-- ---------------------------------------------------------------------------

CREATE TABLE public.imaging_series (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    study_id uuid NOT NULL,
    series_instance_uid text NOT NULL,
    series_number integer,
    modality public.imaging_modality NOT NULL,
    image_count integer DEFAULT 0 NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    series_description text,
    CONSTRAINT imaging_series_pkey PRIMARY KEY (id),
    CONSTRAINT imaging_series_study_series_uid_unique UNIQUE (study_id, series_instance_uid)
);
COMMENT ON TABLE public.imaging_series IS 'DICOM series within a study';
COMMENT ON COLUMN public.imaging_series.series_description IS 'DICOM SeriesDescription (0008,103E) - descriptive name of the series';

CREATE INDEX idx_imaging_series_study_id ON public.imaging_series USING btree (study_id);

-- ---------------------------------------------------------------------------

CREATE TABLE public.imaging_instances (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    series_id uuid NOT NULL,
    sop_instance_uid text NOT NULL,
    instance_number integer,
    file_path text NOT NULL,
    width integer,
    height integer,
    created_at timestamptz DEFAULT now() NOT NULL,
    dicom_metadata jsonb,
    sop_class_uid text,
    CONSTRAINT imaging_instances_pkey PRIMARY KEY (id),
    CONSTRAINT imaging_instances_sop_instance_uid_key UNIQUE (sop_instance_uid)
);
COMMENT ON TABLE public.imaging_instances IS 'Individual DICOM image within a series';
COMMENT ON COLUMN public.imaging_instances.dicom_metadata IS 'Cached DICOMweb JSON metadata parsed from the DICOM file';
COMMENT ON COLUMN public.imaging_instances.sop_class_uid IS 'DICOM SOP Class UID for OHIF display set matching';

CREATE INDEX idx_imaging_instances_series_id ON public.imaging_instances USING btree (series_id);
CREATE INDEX idx_imaging_instances_sop_uid ON public.imaging_instances USING btree (sop_instance_uid);
