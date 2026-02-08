-- Migration: structured_dosage_frequency.sql
-- Purpose: Convert free-text dosage/frequency into structured, queryable fields.

-- Step 1: Drop old dosage column, add structured dosage fields
ALTER TABLE medications DROP COLUMN IF EXISTS dosage;
ALTER TABLE medications ADD COLUMN dosage_amount NUMERIC(10,2);
ALTER TABLE medications ADD COLUMN dosage_unit TEXT;

-- Step 2: Drop old frequency column, re-add with CHECK constraint
ALTER TABLE medications DROP COLUMN IF EXISTS frequency;
ALTER TABLE medications ADD COLUMN frequency TEXT;

-- Step 3: Add constraints

-- Valid dosage units
ALTER TABLE medications ADD CONSTRAINT medications_dosage_unit_valid
  CHECK (dosage_unit IS NULL OR dosage_unit IN (
    'mg', 'g', 'mcg', 'ml', 'IU',
    'tablet', 'capsule', 'drop', 'puff', 'patch', 'unit'
  ));

-- Valid frequency values
ALTER TABLE medications ADD CONSTRAINT medications_frequency_valid
  CHECK (frequency IS NULL OR frequency IN (
    'once_daily', 'twice_daily', 'three_times_daily', 'four_times_daily',
    'every_4_hours', 'every_6_hours', 'every_8_hours', 'every_12_hours',
    'once_weekly', 'as_needed'
  ));

-- Both-or-neither for dosage fields
ALTER TABLE medications ADD CONSTRAINT medications_dosage_both_or_neither
  CHECK (
    (dosage_amount IS NULL AND dosage_unit IS NULL) OR
    (dosage_amount IS NOT NULL AND dosage_unit IS NOT NULL)
  );

-- Positive dosage amount
ALTER TABLE medications ADD CONSTRAINT medications_dosage_amount_positive
  CHECK (dosage_amount IS NULL OR dosage_amount > 0);

COMMENT ON COLUMN medications.dosage_amount IS 'Numeric dosage amount, e.g. 500';
COMMENT ON COLUMN medications.dosage_unit IS 'Dosage unit: mg, g, mcg, ml, IU, tablet, capsule, drop, puff, patch, unit';
COMMENT ON COLUMN medications.frequency IS 'Frequency: once_daily, twice_daily, etc.';
