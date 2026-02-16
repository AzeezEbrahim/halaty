"""Shared test fixtures."""

import os

import pytest

# Set test environment variables before importing app modules
os.environ.setdefault("SUPABASE_URL", "http://127.0.0.1:54321")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-jwt-secret-at-least-32-chars-long")
os.environ.setdefault("AI_SERVICE_API_KEY", "test-api-key")
os.environ.setdefault("GLM_OCR_BASE_URL", "http://localhost:8080/v1")
os.environ.setdefault("GLM_API_KEY", "test-glm-key")
os.environ.setdefault("OPENAI_API_KEY", "test-openai-key")
os.environ.setdefault("GEMINI_API_KEY", "test-gemini-key")


@pytest.fixture
def sample_ocr_response():
    """Sample GLM-OCR response for testing."""
    return {
        "md_results": (
            "# Lab Report\n\n"
            "Patient: John Doe\n"
            "Date: 2026-01-15\n\n"
            "## CBC\n"
            "Hemoglobin: 14.2 g/dL (12.0-17.5)\n"
            "WBC: 8.5 x10^3/uL (4.5-11.0)\n"
            "Platelets: 250 x10^3/uL (150-400)\n\n"
            "## Metabolic Panel\n"
            "Glucose: 95 mg/dL (70-100)\n"
            "Creatinine: 1.1 mg/dL (0.7-1.3)\n"
        ),
        "layout_details": [
            [
                {
                    "index": 0,
                    "label": "text",
                    "bbox_2d": [10, 10, 500, 50],
                    "content": "# Lab Report",
                    "height": 40,
                    "width": 490,
                },
                {
                    "index": 1,
                    "label": "text",
                    "bbox_2d": [10, 60, 500, 100],
                    "content": "Patient: John Doe",
                    "height": 40,
                    "width": 490,
                },
                {
                    "index": 2,
                    "label": "text",
                    "bbox_2d": [10, 110, 500, 300],
                    "content": (
                        "Hemoglobin: 14.2 g/dL (12.0-17.5)\n"
                        "WBC: 8.5 x10^3/uL (4.5-11.0)\n"
                        "Platelets: 250 x10^3/uL (150-400)"
                    ),
                    "height": 190,
                    "width": 490,
                },
            ]
        ],
        "data_info": {
            "num_pages": 1,
            "pages": [{"width": 612, "height": 792}],
        },
    }


@pytest.fixture
def sample_extraction_result():
    """Sample LLM extraction JSON for testing."""
    return {
        "document_type": "Lab Report",
        "summary": "CBC and metabolic panel results for John Doe",
        "lab_results": [
            {
                "test_name": "Hemoglobin",
                "value": 14.2,
                "unit": "g/dL",
                "reference_min": 12.0,
                "reference_max": 17.5,
                "is_abnormal": False,
                "is_critical": False,
                "source_text": "Hemoglobin: 14.2 g/dL (12.0-17.5)",
            },
            {
                "test_name": "WBC",
                "value": 8.5,
                "unit": "x10^3/uL",
                "reference_min": 4.5,
                "reference_max": 11.0,
                "is_abnormal": False,
                "is_critical": False,
                "source_text": "WBC: 8.5 x10^3/uL (4.5-11.0)",
            },
            {
                "test_name": "Glucose",
                "value": 95,
                "unit": "mg/dL",
                "reference_min": 70,
                "reference_max": 100,
                "is_abnormal": False,
                "is_critical": False,
                "source_text": "Glucose: 95 mg/dL (70-100)",
            },
        ],
        "vital_signs": [],
        "medications": [],
        "diagnoses": [],
    }
