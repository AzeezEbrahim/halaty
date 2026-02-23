-- Add lifestyle & family disease fields to profiles
ALTER TABLE public.profiles
  ADD COLUMN is_smoker boolean DEFAULT false NOT NULL,
  ADD COLUMN is_nicotine_user boolean DEFAULT false NOT NULL,
  ADD COLUMN family_chronic_diseases text[] DEFAULT '{}'::text[] NOT NULL;

-- Update case_studies default profile_visibility to include new keys
ALTER TABLE public.case_studies
  ALTER COLUMN profile_visibility
  SET DEFAULT '{"showName":true,"showGender":true,"showAllergies":true,"showBloodType":true,"showContactInfo":true,"showDateOfBirth":true,"showMeasurements":true,"showProfileImage":true,"showImportantNotes":true,"showChronicConditions":true,"showSmokerStatus":true,"showNicotineStatus":true,"showFamilyChronicDiseases":true}'::jsonb;
