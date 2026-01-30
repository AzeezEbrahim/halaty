-- Migration: 00013_jobs.sql
-- Purpose: Create processing_jobs table for background task tracking
-- Layer: Core (Portable PostgreSQL)

CREATE TABLE processing_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pgboss_job_id TEXT, -- Reference to pgboss job if using pgboss
    job_type TEXT NOT NULL, -- ocr, ai_summary, dicom_parse, thumbnail, etc.
    status processing_status NOT NULL DEFAULT 'pending',
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    imaging_study_id UUID REFERENCES imaging_studies(id) ON DELETE CASCADE,
    progress_percent INTEGER NOT NULL DEFAULT 0,
    result JSONB, -- Job output/result data
    error TEXT, -- Error message if failed
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT processing_jobs_has_reference CHECK (
        document_id IS NOT NULL OR imaging_study_id IS NOT NULL
    ),
    CONSTRAINT processing_jobs_progress_range CHECK (progress_percent >= 0 AND progress_percent <= 100)
);

CREATE INDEX idx_processing_jobs_document_id ON processing_jobs(document_id) WHERE document_id IS NOT NULL;
CREATE INDEX idx_processing_jobs_imaging_id ON processing_jobs(imaging_study_id) WHERE imaging_study_id IS NOT NULL;
CREATE INDEX idx_processing_jobs_status ON processing_jobs(status);
CREATE INDEX idx_processing_jobs_type ON processing_jobs(job_type);
CREATE INDEX idx_processing_jobs_pending ON processing_jobs(created_at) WHERE status = 'pending';

COMMENT ON TABLE processing_jobs IS 'Background task tracking for async processing workflows';
COMMENT ON COLUMN processing_jobs.pgboss_job_id IS 'Reference to pgboss job queue if using pgboss';
COMMENT ON COLUMN processing_jobs.result IS 'JSON output from job completion';
