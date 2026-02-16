"""Tests for normalization mapper and unit converter."""

from app.services.normalization import mapper
from app.services.normalization.unit_converter import convert_value


def test_mapper_lookup_exact():
    """Test exact canonical name lookup."""
    entry = mapper.lookup("Hemoglobin")
    assert entry is not None
    assert entry["canonical_name"] == "Hemoglobin"
    assert entry["loinc_code"] == "718-7"
    assert entry["canonical_unit"] == "g/dL"


def test_mapper_lookup_synonym():
    """Test synonym lookup (case-insensitive)."""
    entry = mapper.lookup("Hgb")
    assert entry is not None
    assert entry["canonical_name"] == "Hemoglobin"

    entry = mapper.lookup("hgb")
    assert entry is not None
    assert entry["canonical_name"] == "Hemoglobin"


def test_mapper_lookup_miss():
    """Test lookup for unknown term."""
    entry = mapper.lookup("Some Unknown Test XYZ")
    assert entry is None


def test_unit_conversion_hemoglobin():
    """Test g/L to g/dL conversion for hemoglobin."""
    converted, unit = convert_value(142.0, "g/L", "g/dL", {"g/L": 0.1})
    assert converted is not None
    assert abs(converted - 14.2) < 0.01
    assert unit == "g/dL"


def test_unit_conversion_same_unit():
    """Test that same unit returns None (no conversion needed)."""
    converted, unit = convert_value(14.2, "g/dL", "g/dL", {"g/L": 0.1})
    assert converted is None
    assert unit is None


def test_unit_conversion_unknown():
    """Test that unknown unit returns None."""
    converted, unit = convert_value(14.2, "weird_unit", "g/dL", {"g/L": 0.1})
    assert converted is None
    assert unit is None
