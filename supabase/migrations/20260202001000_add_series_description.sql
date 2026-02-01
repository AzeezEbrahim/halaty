-- Add series_description column to imaging_series table
-- This stores the DICOM SeriesDescription (0008,103E) tag value
-- which describes the imaging series (e.g., "dADC", "sB0", "T2W_TSE", "MRA", etc.)

ALTER TABLE imaging_series
ADD COLUMN IF NOT EXISTS series_description TEXT;

-- Add a comment for documentation
COMMENT ON COLUMN imaging_series.series_description IS 'DICOM SeriesDescription (0008,103E) - descriptive name of the series';
