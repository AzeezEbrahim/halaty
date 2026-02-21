-- =============================================================================
-- Migration: Redesign medication frequency from enum to count + unit
-- =============================================================================
-- Replaces the rigid `frequency` text column (10 hardcoded values) with
-- `frequency_count` (integer) + `frequency_unit` (text) for flexible intervals
-- like "every 3 months", "every 2 weeks", etc.
-- =============================================================================

-- Step 1: Add new columns
ALTER TABLE public.medications
    ADD COLUMN frequency_count integer,
    ADD COLUMN frequency_unit text;

-- Step 2: Migrate existing data
UPDATE public.medications SET
    frequency_count = CASE frequency
        WHEN 'once_daily' THEN 1
        WHEN 'twice_daily' THEN 12
        WHEN 'three_times_daily' THEN 8
        WHEN 'four_times_daily' THEN 6
        WHEN 'every_4_hours' THEN 4
        WHEN 'every_6_hours' THEN 6
        WHEN 'every_8_hours' THEN 8
        WHEN 'every_12_hours' THEN 12
        WHEN 'once_weekly' THEN 1
        WHEN 'as_needed' THEN NULL
        ELSE NULL
    END,
    frequency_unit = CASE frequency
        WHEN 'once_daily' THEN 'day'
        WHEN 'twice_daily' THEN 'hour'
        WHEN 'three_times_daily' THEN 'hour'
        WHEN 'four_times_daily' THEN 'hour'
        WHEN 'every_4_hours' THEN 'hour'
        WHEN 'every_6_hours' THEN 'hour'
        WHEN 'every_8_hours' THEN 'hour'
        WHEN 'every_12_hours' THEN 'hour'
        WHEN 'once_weekly' THEN 'week'
        WHEN 'as_needed' THEN 'as_needed'
        ELSE NULL
    END
WHERE frequency IS NOT NULL;

-- Step 3: Drop old column and constraint
ALTER TABLE public.medications DROP CONSTRAINT IF EXISTS medications_frequency_valid;
ALTER TABLE public.medications DROP COLUMN frequency;

-- Step 4: Add new constraints
ALTER TABLE public.medications
    ADD CONSTRAINT medications_frequency_unit_valid
        CHECK (frequency_unit IS NULL OR frequency_unit = ANY (ARRAY['hour','day','week','month','year','as_needed'])),
    ADD CONSTRAINT medications_frequency_consistency
        CHECK (
            (frequency_unit IS NULL AND frequency_count IS NULL) OR
            (frequency_unit = 'as_needed' AND frequency_count IS NULL) OR
            (frequency_unit IN ('hour','day','week','month','year') AND frequency_count IS NOT NULL AND frequency_count >= 1)
        );

-- Step 5: Add comments
COMMENT ON COLUMN public.medications.frequency_count IS 'Interval count, e.g. 4 for every 4 hours, 1 for daily, 3 for every 3 months';
COMMENT ON COLUMN public.medications.frequency_unit IS 'Interval unit: hour, day, week, month, year, as_needed';
