"""Tests for pipeline/extractor.py."""

from app.pipeline.extractor import extract_regex, merge_entities
from app.pipeline.segmenter import segment_text


class TestExtractRegex:
    def test_lab_pattern_spaced_columns(self):
        text = "Hemoglobin         14.2      g/dL      12.0 - 17.5"
        segments = segment_text(text)
        entities = extract_regex(segments)
        assert len(entities) >= 1
        lab = entities[0]
        assert lab.name.strip() in ("Hemoglobin", "hemoglobin")
        assert lab.value == 14.2
        assert "dL" in (lab.unit or "")
        assert lab.entity_type == "lab_result"
        assert lab.extraction_method == "regex"

    def test_lab_pattern_colon(self):
        text = "Creatinine : 1.1 mg/dL"
        segments = segment_text(text)
        entities = extract_regex(segments)
        assert len(entities) >= 1
        assert any(e.name.strip() == "Creatinine" for e in entities)

    def test_lab_pattern_h_l_flag(self):
        text = "Glucose, Fasting   105       mg/dL     70 - 100      H"
        segments = segment_text(text)
        entities = extract_regex(segments)
        assert len(entities) >= 1

    def test_vital_signs(self, sample_mixed_text):
        segments = segment_text(sample_mixed_text)
        entities = extract_regex(segments)
        vital_types = [e.vital_type for e in entities if e.entity_type == "vital_sign"]
        assert "blood_pressure" in vital_types or any("bp" in (v or "").lower() for v in vital_types)

    def test_medications(self, sample_prescription_text):
        segments = segment_text(sample_prescription_text)
        entities = extract_regex(segments)
        meds = [e for e in entities if e.entity_type == "medication"]
        assert len(meds) >= 1

    def test_medication_iu_unit_preserved(self):
        """IU must stay uppercase to satisfy DB constraint medications_dosage_unit_valid."""
        text = "Insulin 10 IU once daily"
        segments = segment_text(text)
        entities = extract_regex(segments)
        meds = [e for e in entities if e.entity_type == "medication"]
        assert len(meds) == 1
        assert meds[0].dosage_unit == "IU"  # NOT "iu"

    def test_medication_frequency_every_hours(self):
        """'every N hours' patterns should map to a known frequency."""
        text = "Ibuprofen 400 mg every 6 hours"
        segments = segment_text(text)
        entities = extract_regex(segments)
        meds = [e for e in entities if e.entity_type == "medication"]
        assert len(meds) == 1
        assert meds[0].frequency == "every_6_hours"

    def test_full_lab_report(self, sample_lab_text):
        segments = segment_text(sample_lab_text)
        entities = extract_regex(segments)
        lab_results = [e for e in entities if e.entity_type == "lab_result"]
        # Should find most of the lab results
        assert len(lab_results) >= 5


class TestMergeEntities:
    def test_merge_deduplicates(self):
        from app.models.entities import RawEntity

        e1 = RawEntity(
            entity_type="lab_result", name="Hemoglobin", value=14.2,
            unit="g/dL", extraction_method="regex", confidence=0.50,
        )
        e2 = RawEntity(
            entity_type="lab_result", name="Hemoglobin", value=14.2,
            unit="g/dL", extraction_method="llm", confidence=0.35,
        )
        merged = merge_entities([e1], [e2])
        assert len(merged) == 1
        assert merged[0].extraction_method == "both"
        assert merged[0].confidence > 0.50  # Boosted

    def test_merge_different_entities(self):
        from app.models.entities import RawEntity

        e1 = RawEntity(
            entity_type="lab_result", name="Hemoglobin", value=14.2,
            unit="g/dL", extraction_method="regex", confidence=0.50,
        )
        e2 = RawEntity(
            entity_type="lab_result", name="WBC", value=8.3,
            unit="K/uL", extraction_method="llm", confidence=0.35,
        )
        merged = merge_entities([e1], [e2])
        assert len(merged) == 2
