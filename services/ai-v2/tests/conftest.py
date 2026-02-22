"""Shared test fixtures."""

import os

# Set dummy env vars before any app module imports trigger Settings()
os.environ.setdefault("SUPABASE_URL", "http://localhost:54321")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-key")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-secret")
os.environ.setdefault("AI_SERVICE_API_KEY", "test-api-key")

import pytest


@pytest.fixture
def sample_lab_text():
    """Sample lab report text for testing."""
    return """
COMPLETE BLOOD COUNT (CBC)
Date: 15/03/2024
Hospital: King Faisal Specialist Hospital

Test Name          Result    Unit      Reference Range
Hemoglobin         14.2      g/dL      12.0 - 17.5
Hematocrit         42.5      %         36.0 - 50.0
WBC                8.3       K/uL      4.0 - 11.0
RBC                4.85      M/uL      4.0 - 5.5
Platelets          245       K/uL      150 - 400
MCV                87.6      fL        80 - 100
MCH                29.3      pg        27 - 33
MCHC               33.4      g/dL      32 - 36

METABOLIC PANEL
Glucose, Fasting   105       mg/dL     70 - 100      H
Creatinine         1.1       mg/dL     0.6 - 1.2
BUN                15        mg/dL     7 - 20
Sodium             140       mEq/L     136 - 145
Potassium          4.2       mEq/L     3.5 - 5.0

Physician: Dr. Ahmad Al-Rashid
"""


@pytest.fixture
def sample_prescription_text():
    """Sample prescription text for testing."""
    return """
Prescription
Date: 2024-03-15
Dr. Sarah Johnson
City Medical Center

Patient: John Doe

Rx:
1. Metformin 500mg twice daily
2. Lisinopril 10mg once daily
3. Atorvastatin 20mg at bedtime

Refill: 3 months
"""


@pytest.fixture
def sample_mixed_text():
    """Sample text with vital signs and diagnoses."""
    return """
Discharge Summary
Admission Date: 10/01/2024
Discharge Date: 15/01/2024

Vital Signs at Discharge:
BP: 130/85 mmHg
HR: 78 bpm
Temp: 37.2 C
SpO2: 98%
RR: 16 breaths/min

Diagnoses:
1. Type 2 Diabetes Mellitus
2. Essential Hypertension
3. Hyperlipidemia
"""
