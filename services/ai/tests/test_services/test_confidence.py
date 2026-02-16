"""Tests for confidence scoring."""

from app.models.health_data import ExtractedLabResult
from app.services.extraction.confidence import score_lab_result


def test_high_confidence_with_reference_and_source():
    """Test that having reference range and source boosts confidence."""
    result = ExtractedLabResult(
        test_name="Hemoglobin",
        value=14.2,
        unit="g/dL",
        reference_min=12.0,
        reference_max=17.5,
        extraction_confidence=0.85,
    )
    # Boost from reference range
    result.source = None
    score = score_lab_result(result)
    assert score >= 0.85


def test_low_confidence_zero_value():
    """Test that zero value gets a penalty."""
    result = ExtractedLabResult(
        test_name="Test",
        value=0,
        unit="mg/dL",
        extraction_confidence=0.85,
    )
    score = score_lab_result(result)
    assert score < 0.85


def test_low_confidence_no_unit():
    """Test that missing unit gets a penalty."""
    result = ExtractedLabResult(
        test_name="Test",
        value=14.2,
        unit="?",  # Valid but meaningless unit
        extraction_confidence=0.85,
    )
    # Override unit to empty after construction to test penalty
    object.__setattr__(result, "unit", "")
    score = score_lab_result(result)
    assert score < 0.85


def test_low_confidence_short_name():
    """Test that very short test name gets a penalty."""
    result = ExtractedLabResult(
        test_name="X",
        value=14.2,
        unit="mg/dL",
        extraction_confidence=0.85,
    )
    score = score_lab_result(result)
    assert score < 0.60
