"""Tests for pipeline/validator.py."""

from app.models.entities import NormalizedEntity
from app.pipeline.validator import validate_entities


def _make_entity(
    extraction_method: str = "regex",
    mapping_method: str = "exact",
    value: float | None = 14.2,
    unit: str = "g/dL",
    reference_min: float | None = None,
    reference_max: float | None = None,
    source_text: str = "Hemoglobin 14.2 g/dL",
    raw_value_text: str | None = None,
    entity_type: str = "lab_result",
) -> NormalizedEntity:
    return NormalizedEntity(
        entity_type=entity_type,
        name="Hemoglobin",
        value=value,
        unit=unit,
        extraction_method=extraction_method,
        confidence=0.50,
        mapping_method=mapping_method,
        source_text=source_text,
        reference_min=reference_min,
        reference_max=reference_max,
        raw_value_text=raw_value_text,
    )


class TestValidateEntities:
    def test_high_confidence_both_exact(self):
        """Both regex+LLM + exact mapping = highest confidence."""
        entity = _make_entity(
            extraction_method="both",
            mapping_method="exact",
            reference_min=12.0,
            reference_max=17.5,
        )
        result = validate_entities([entity])
        # base=0.65 + exact=0.20 + ref_range=0.05 + source=0.05 + numeric=0.05 = 1.00
        assert result.entities[0].confidence_tier == "HIGH"
        assert result.high_confidence_count == 1

    def test_medium_confidence_regex_fuzzy(self):
        """Regex only + fuzzy mapping = medium confidence."""
        entity = _make_entity(
            extraction_method="regex",
            mapping_method="fuzzy",
        )
        result = validate_entities([entity])
        # base=0.50 + fuzzy=0.10 + source=0.05 + numeric=0.05 = 0.70
        assert result.entities[0].confidence_tier == "MEDIUM"

    def test_low_confidence_llm_unmapped(self):
        """LLM only + unmapped = low confidence."""
        entity = _make_entity(
            extraction_method="llm",
            mapping_method="unmapped",
            unit="",
        )
        result = validate_entities([entity])
        # base=0.35 - unmapped=0.10 - no_unit=0.15 + numeric=0.05 + source=0.05 = 0.20
        assert result.entities[0].confidence_tier == "LOW"
        assert result.entities[0].needs_review is True

    def test_placeholder_value_penalty(self):
        """Value=0 with raw_value_text should get penalty."""
        entity = _make_entity(value=0.0, raw_value_text="positive")
        result = validate_entities([entity])
        # Should have placeholder penalty
        assert any("placeholder" in r for r in result.entities[0].review_reasons)

    def test_unmapped_always_needs_review(self):
        entity = _make_entity(mapping_method="unmapped")
        result = validate_entities([entity])
        assert result.entities[0].needs_review is True

    def test_confidence_capped_at_1(self):
        entity = _make_entity(
            extraction_method="both",
            mapping_method="exact",
            reference_min=12.0,
            reference_max=17.5,
        )
        result = validate_entities([entity])
        assert result.entities[0].final_confidence <= 1.0

    def test_confidence_floored_at_0(self):
        entity = _make_entity(
            extraction_method="llm",
            mapping_method="unmapped",
            value=0.0,
            unit="",
            raw_value_text="unknown",
        )
        result = validate_entities([entity])
        assert result.entities[0].final_confidence >= 0.0

    def test_validation_counts(self):
        entities = [
            _make_entity(extraction_method="both", mapping_method="exact", reference_min=12.0, reference_max=17.5),
            _make_entity(extraction_method="regex", mapping_method="fuzzy"),
            _make_entity(extraction_method="llm", mapping_method="unmapped", unit=""),
        ]
        result = validate_entities(entities)
        assert result.high_confidence_count >= 1
        assert result.needs_review_count >= 1
        assert len(result.entities) == 3
