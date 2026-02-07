-- Migration: dicom_metadata_cache
-- Purpose: Add DICOM metadata cache columns to imaging_instances for DICOMweb API
-- These columns cache parsed DICOM metadata so the WADO-RS metadata endpoint
-- doesn't need to re-download and re-parse DICOM files on every request.

ALTER TABLE imaging_instances
  ADD COLUMN IF NOT EXISTS dicom_metadata JSONB,
  ADD COLUMN IF NOT EXISTS sop_class_uid TEXT;

-- Index on sop_instance_uid for DICOMweb lookups (WADO-RS uses SOP Instance UID)
CREATE INDEX IF NOT EXISTS idx_imaging_instances_sop_uid
  ON imaging_instances(sop_instance_uid);

COMMENT ON COLUMN imaging_instances.dicom_metadata IS 'Cached DICOMweb JSON metadata parsed from the DICOM file';
COMMENT ON COLUMN imaging_instances.sop_class_uid IS 'DICOM SOP Class UID for OHIF display set matching';
