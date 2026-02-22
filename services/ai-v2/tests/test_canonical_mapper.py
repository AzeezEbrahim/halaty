"""Tests for pipeline/canonical_mapper.py."""

from app.pipeline.canonical_mapper import (
    _build_synonym_index,
    _fuzzy_match,
    _get_diag_index,
    _get_lab_index,
    _get_med_index,
    _levenshtein_distance,
)


class TestLevenshteinDistance:
    def test_identical(self):
        assert _levenshtein_distance("hello", "hello") == 0

    def test_single_edit(self):
        assert _levenshtein_distance("hello", "hallo") == 1

    def test_insertion(self):
        assert _levenshtein_distance("hello", "helloo") == 1

    def test_deletion(self):
        assert _levenshtein_distance("hello", "helo") == 1

    def test_empty(self):
        assert _levenshtein_distance("", "hello") == 5


class TestSynonymIndex:
    def test_builds_index(self):
        catalog = [
            {"canonical_name": "WBC", "synonyms": ["White Blood Cells", "Leukocytes"]},
        ]
        index = _build_synonym_index(catalog, "canonical_name")
        assert "wbc" in index
        assert "white blood cells" in index
        assert "leukocytes" in index

    def test_case_insensitive(self):
        catalog = [
            {"canonical_name": "Hemoglobin", "synonyms": ["Hb", "HGB"]},
        ]
        index = _build_synonym_index(catalog, "canonical_name")
        assert "hemoglobin" in index
        assert "hb" in index
        assert "hgb" in index


class TestLabIndex:
    def test_loads_catalog(self):
        catalog, index = _get_lab_index()
        assert len(catalog) == 87
        assert "hemoglobin" in index
        assert "wbc" in index
        assert "hba1c" in index

    def test_exact_match(self):
        _, index = _get_lab_index()
        entry = index.get("hemoglobin")
        assert entry is not None
        assert entry["canonical_name"] == "Hemoglobin"
        assert entry["loinc_code"] == "718-7"

    def test_synonym_match(self):
        _, index = _get_lab_index()
        # "Hb" is a synonym for Hemoglobin
        entry = index.get("hb")
        assert entry is not None
        assert entry["canonical_name"] == "Hemoglobin"

    def test_has_new_fields(self):
        catalog, _ = _get_lab_index()
        for entry in catalog:
            assert "type" in entry, f"Missing type in {entry['canonical_name']}"
            assert "unit_type" in entry, f"Missing unit_type in {entry['canonical_name']}"
            assert "normal_ranges" in entry, f"Missing normal_ranges in {entry['canonical_name']}"


class TestMedIndex:
    def test_loads_catalog(self):
        catalog, index = _get_med_index()
        assert len(catalog) > 0
        assert "metformin" in index


class TestDiagIndex:
    def test_loads_catalog(self):
        catalog, index = _get_diag_index()
        assert len(catalog) > 0


class TestFuzzyMatch:
    def test_close_match(self):
        _, index = _get_lab_index()
        catalog, _ = _get_lab_index()
        # "Hemoglobn" is 1 edit from "Hemoglobin"
        result = _fuzzy_match("Hemoglobn", index, catalog)
        assert result is not None
        assert result["canonical_name"] == "Hemoglobin"

    def test_too_far(self):
        _, index = _get_lab_index()
        catalog, _ = _get_lab_index()
        # "XYZ" is too far from anything
        result = _fuzzy_match("XYZtest", index, catalog)
        assert result is None

    def test_too_short(self):
        _, index = _get_lab_index()
        catalog, _ = _get_lab_index()
        # Short term should not fuzzy match
        result = _fuzzy_match("HB", index, catalog)
        assert result is None  # Too short for fuzzy (< 5 chars)
