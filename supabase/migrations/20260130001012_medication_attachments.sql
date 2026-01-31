-- Migration: 01012_medication_attachments.sql
-- Purpose: Add optional document and imaging attachments to medications
-- Layer: Core (Portable PostgreSQL)

-- Add prescription document link (e.g., prescription receipt)
ALTER TABLE medications
ADD COLUMN prescription_document_id UUID REFERENCES documents(id) ON DELETE SET NULL;

-- Add related imaging study link (e.g., X-ray that led to this medication)
ALTER TABLE medications
ADD COLUMN related_imaging_id UUID REFERENCES imaging_studies(id) ON DELETE SET NULL;

-- Create indexes for the new foreign keys
CREATE INDEX idx_medications_document ON medications(prescription_document_id) WHERE prescription_document_id IS NOT NULL;
CREATE INDEX idx_medications_imaging ON medications(related_imaging_id) WHERE related_imaging_id IS NOT NULL;

COMMENT ON COLUMN medications.prescription_document_id IS 'Optional link to prescription document';
COMMENT ON COLUMN medications.related_imaging_id IS 'Optional link to related imaging study';
