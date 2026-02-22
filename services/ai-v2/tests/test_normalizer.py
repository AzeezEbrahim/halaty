"""Tests for pipeline/normalizer.py."""

from app.models.entities import MappedEntity
from app.pipeline.normalizer import normalize_entities


def _make_lab(
    name: str = "Hemoglobin",
    value: float = 14.2,
    unit: str = "g/dL",
    canonical_name: str = "Hemoglobin",
    canonical_unit: str = "g/dL",
    reference_min: float | None = None,
    reference_max: float | None = None,
    mapping_method: str = "exact",
    normal_ranges: dict | None = None,
    unit_type: str = "numeric",
) -> MappedEntity:
    return MappedEntity(
        entity_type="lab_result",
        name=name,
        value=value,
        unit=unit,
        extraction_method="regex",
        confidence=0.50,
        canonical_name=canonical_name,
        canonical_unit=canonical_unit,
        mapping_method=mapping_method,
        normal_ranges=normal_ranges or {},
        unit_type=unit_type,
        reference_min=reference_min,
        reference_max=reference_max,
    )


class TestNormalize:
    def test_normal_value_not_flagged(self):
        entity = _make_lab(value=14.2, reference_min=12.0, reference_max=17.5)
        results = normalize_entities([entity])
        assert len(results) == 1
        assert results[0].is_abnormal is not True

    def test_high_value_flagged(self):
        entity = _make_lab(value=20.0, reference_min=12.0, reference_max=17.5)
        results = normalize_entities([entity])
        assert results[0].is_abnormal is True
        assert results[0].abnormal_direction == "high"

    def test_low_value_flagged(self):
        entity = _make_lab(value=8.0, reference_min=12.0, reference_max=17.5)
        results = normalize_entities([entity])
        assert results[0].is_abnormal is True
        assert results[0].abnormal_direction == "low"

    def test_critical_detection(self):
        # Range is 12-17.5, width = 5.5, critical threshold = 17.5 + 11 = 28.5
        entity = _make_lab(value=30.0, reference_min=12.0, reference_max=17.5)
        results = normalize_entities([entity])
        assert results[0].is_abnormal is True
        assert results[0].is_critical is True

    def test_catalog_ranges_fallback(self):
        entity = _make_lab(
            value=20.0,
            reference_min=None,
            reference_max=None,
            normal_ranges={"default": [12.0, 17.5]},
        )
        results = normalize_entities([entity])
        assert results[0].is_abnormal is True

    def test_unit_conversion_same_unit(self):
        entity = _make_lab(value=14.2, unit="g/dL", canonical_unit="g/dL")
        results = normalize_entities([entity])
        # Same unit, no conversion needed
        assert results[0].normalized_value == 14.2

    def test_non_numeric_handling(self):
        entity = _make_lab(name="HBsAg", value=0.0)
        entity.raw_value_text = "positive"
        results = normalize_entities([entity])
        assert results[0].confidence < 0.50  # Reduced for non-numeric

    def test_multiple_entities(self):
        entities = [
            _make_lab(name="Hemoglobin", value=14.2),
            _make_lab(name="WBC", value=8.3, canonical_name="WBC", canonical_unit="K/uL"),
        ]
        results = normalize_entities(entities)
        assert len(results) == 2
