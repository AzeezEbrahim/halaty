-- Fix imaging unique constraints to be per-profile instead of global.
-- DICOM UIDs are globally unique in the DICOM standard, but in our app
-- different profiles (family members) may need the same study independently.
-- Also, the global constraint causes INSERT failures when RLS blocks the
-- duplicate check from seeing records owned by other profiles.

-- imaging_studies: change study_instance_uid from globally unique to per-profile unique
ALTER TABLE imaging_studies DROP CONSTRAINT IF EXISTS imaging_studies_study_instance_uid_key;
ALTER TABLE imaging_studies ADD CONSTRAINT imaging_studies_profile_study_uid_unique
    UNIQUE (profile_id, study_instance_uid);

-- imaging_series: change series_instance_uid from globally unique to per-study unique
ALTER TABLE imaging_series DROP CONSTRAINT IF EXISTS imaging_series_series_instance_uid_key;
ALTER TABLE imaging_series ADD CONSTRAINT imaging_series_study_series_uid_unique
    UNIQUE (study_id, series_instance_uid);
