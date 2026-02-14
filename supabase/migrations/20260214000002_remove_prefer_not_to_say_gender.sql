-- Migration: Remove prefer_not_to_say gender default
-- Make gender nullable and clear existing prefer_not_to_say values

-- Make gender column nullable (was NOT NULL DEFAULT 'prefer_not_to_say')
ALTER TABLE profiles ALTER COLUMN gender DROP NOT NULL;
ALTER TABLE profiles ALTER COLUMN gender DROP DEFAULT;

-- Update existing prefer_not_to_say values to NULL
UPDATE profiles SET gender = NULL WHERE gender = 'prefer_not_to_say';
