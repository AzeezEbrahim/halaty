-- Migration: 00006_imaging.sql
-- Purpose: Create imaging tables (DICOM studies, series, instances)
-- Layer: Core (Portable PostgreSQL)

-- Imaging Studies (top-level DICOM container)
CREATE TABLE imaging_studies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    study_instance_uid TEXT UNIQUE NOT NULL,
    study_date DATE,
    modality imaging_modality NOT NULL,
    body_part TEXT,
    series_count INTEGER NOT NULL DEFAULT 0,
    image_count INTEGER NOT NULL DEFAULT 0,
    folder_path TEXT NOT NULL,
    total_size_bytes BIGINT NOT NULL DEFAULT 0,
    processing_status processing_status NOT NULL DEFAULT 'pending',
    ai_summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_imaging_studies_profile_id ON imaging_studies(profile_id);
CREATE INDEX idx_imaging_studies_study_uid ON imaging_studies(study_instance_uid);
CREATE INDEX idx_imaging_studies_study_date ON imaging_studies(study_date DESC NULLS LAST);
CREATE INDEX idx_imaging_studies_modality ON imaging_studies(modality);

-- Imaging Series (within a study)
CREATE TABLE imaging_series (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    study_id UUID NOT NULL REFERENCES imaging_studies(id) ON DELETE CASCADE,
    series_instance_uid TEXT UNIQUE NOT NULL,
    series_number INTEGER,
    modality imaging_modality NOT NULL,
    image_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_imaging_series_study_id ON imaging_series(study_id);

-- Imaging Instances (individual DICOM images)
CREATE TABLE imaging_instances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    series_id UUID NOT NULL REFERENCES imaging_series(id) ON DELETE CASCADE,
    sop_instance_uid TEXT UNIQUE NOT NULL,
    instance_number INTEGER,
    file_path TEXT NOT NULL,
    width INTEGER,
    height INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_imaging_instances_series_id ON imaging_instances(series_id);

COMMENT ON TABLE imaging_studies IS 'DICOM medical imaging study containing series and instances';
COMMENT ON COLUMN imaging_studies.study_instance_uid IS 'DICOM Study Instance UID (globally unique)';
COMMENT ON COLUMN imaging_studies.folder_path IS 'Storage folder: {user_id}/{profile_id}/{study_id}/';
COMMENT ON TABLE imaging_series IS 'DICOM series within a study';
COMMENT ON TABLE imaging_instances IS 'Individual DICOM image within a series';
