"""Tests for embedding service chunking."""

from app.models.health_data import (
    ExtractedLabResult,
    ExtractedMedication,
    ExtractedVitalSign,
    HealthDataExtraction,
)
from app.services.embedding_service import build_canonical_facts, chunk_text


def test_chunk_text_short():
    """Short text returns single chunk."""
    chunks = chunk_text("Hello world")
    assert len(chunks) == 1
    assert chunks[0] == "Hello world"


def test_chunk_text_empty():
    """Empty text returns empty list."""
    assert chunk_text("") == []
    assert chunk_text("   ") == []


def test_chunk_text_long():
    """Long text gets split into overlapping chunks."""
    text = "word " * 1000  # ~5000 chars
    chunks = chunk_text(text, chunk_size=128, overlap=16)
    assert len(chunks) > 1
    # Chunks should overlap
    assert chunks[0][-100:] in chunks[1] or chunks[1][:100] in chunks[0]


def test_build_canonical_facts():
    """Test building canonical facts from extraction."""
    extraction = HealthDataExtraction(
        lab_results=[
            ExtractedLabResult(
                test_name="Hemoglobin",
                value=14.2,
                unit="g/dL",
                canonical_name="Hemoglobin",
                canonical_unit="g/dL",
                reference_min=12.0,
                reference_max=17.5,
                category="CBC",
            )
        ],
        vital_signs=[
            ExtractedVitalSign(
                vital_type="blood_pressure",
                value_primary=120,
                value_secondary=80,
                unit="mmHg",
            )
        ],
        medications=[
            ExtractedMedication(name="Metformin", dosage_amount=500, dosage_unit="mg")
        ],
    )

    facts = build_canonical_facts(extraction)
    assert len(facts) == 3
    assert "Hemoglobin" in facts[0]
    assert "14.2" in facts[0]
    assert "blood_pressure" in facts[1]
    assert "Metformin" in facts[2]
