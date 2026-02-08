-- Add profile_visibility column to case_studies
-- Controls which profile fields are visible in the shared report.
-- Default: all fields visible.

ALTER TABLE case_studies
ADD COLUMN profile_visibility JSONB NOT NULL DEFAULT '{
  "showProfileImage": true,
  "showName": true,
  "showContactInfo": true,
  "showDateOfBirth": true,
  "showGender": true,
  "showBloodType": true,
  "showAllergies": true,
  "showChronicConditions": true,
  "showMeasurements": true,
  "showImportantNotes": true
}'::jsonb;
