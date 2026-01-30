-- Migration: 00007_health_data.sql
-- Purpose: Create lab_results and vital_signs tables
-- Layer: Core (Portable PostgreSQL)

-- Lab Results (extracted from documents)
CREATE TABLE lab_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    test_name TEXT NOT NULL,
    test_code TEXT, -- LOINC code if available
    value DECIMAL(18,6) NOT NULL,
    unit TEXT NOT NULL,
    reference_min DECIMAL(18,6),
    reference_max DECIMAL(18,6),
    is_abnormal BOOLEAN NOT NULL DEFAULT false,
    is_critical BOOLEAN NOT NULL DEFAULT false,
    test_date DATE,
    extraction_confidence DECIMAL(3,2), -- 0.00 to 1.00
    verified_by_user BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT lab_results_confidence_range CHECK (
        extraction_confidence IS NULL OR (extraction_confidence >= 0 AND extraction_confidence <= 1)
    )
);

CREATE INDEX idx_lab_results_document_id ON lab_results(document_id);
CREATE INDEX idx_lab_results_profile_id ON lab_results(profile_id);
CREATE INDEX idx_lab_results_test_date ON lab_results(test_date DESC NULLS LAST);
CREATE INDEX idx_lab_results_test_name ON lab_results(test_name);
CREATE INDEX idx_lab_results_abnormal ON lab_results(profile_id) WHERE is_abnormal = true;

-- Vital Signs (health measurements)
CREATE TABLE vital_signs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    document_id UUID REFERENCES documents(id) ON DELETE SET NULL, -- NULL if manually entered
    vital_type TEXT NOT NULL, -- bp, hr, temp, weight, spo2, etc.
    value_primary DECIMAL(10,2) NOT NULL, -- Primary value (or systolic for BP)
    value_secondary DECIMAL(10,2), -- Secondary value (diastolic for BP)
    unit TEXT NOT NULL, -- mmHg, bpm, F, C, kg, lb, etc.
    measurement_date DATE,
    measurement_method TEXT, -- manual, device, extracted
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_vital_signs_profile_id ON vital_signs(profile_id);
CREATE INDEX idx_vital_signs_type_date ON vital_signs(vital_type, measurement_date DESC NULLS LAST);

COMMENT ON TABLE lab_results IS 'Extracted test result from a document';
COMMENT ON COLUMN lab_results.test_code IS 'LOINC code if available for interoperability';
COMMENT ON COLUMN lab_results.extraction_confidence IS 'AI confidence score 0.00-1.00';
COMMENT ON TABLE vital_signs IS 'Health measurement (blood pressure, heart rate, etc.)';
COMMENT ON COLUMN vital_signs.value_primary IS 'Primary value (systolic for BP)';
COMMENT ON COLUMN vital_signs.value_secondary IS 'Secondary value (diastolic for BP)';
