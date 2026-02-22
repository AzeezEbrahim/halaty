"""Tests for pipeline/preprocessor.py."""

from app.pipeline.preprocessor import (
    clean_text,
    detect_language,
    detect_type,
    extract_date,
    extract_doctor,
    extract_hospital,
    preprocess_full,
)


class TestCleanText:
    def test_collapses_whitespace(self):
        assert clean_text("hello   world") == "hello world"

    def test_preserves_newlines(self):
        assert clean_text("line1\nline2") == "line1\nline2"

    def test_collapses_excess_newlines(self):
        assert clean_text("a\n\n\n\nb") == "a\n\nb"

    def test_strips_control_chars(self):
        assert clean_text("hello\x00world") == "helloworld"

    def test_unicode_normalization(self):
        # NFKC: ﬁ → fi
        assert "fi" in clean_text("\ufb01rst")


class TestDetectLanguage:
    def test_english(self):
        assert detect_language("Complete Blood Count results are normal") == "en"

    def test_arabic(self):
        assert detect_language("نتائج فحص الدم الكامل طبيعية") == "ar"


class TestExtractDate:
    def test_yyyy_mm_dd(self):
        assert extract_date("Date: 2024-03-15") == "2024-03-15"

    def test_dd_mm_yyyy(self):
        assert extract_date("Date: 15/03/2024") == "2024-03-15"

    def test_month_name(self):
        assert extract_date("Date: 15 March 2024") == "2024-03-15"

    def test_month_name_us(self):
        assert extract_date("Date: March 15, 2024") == "2024-03-15"

    def test_no_date(self):
        assert extract_date("No date here") is None


class TestDetectType:
    def test_lab_report(self, sample_lab_text):
        assert detect_type(sample_lab_text) == "Lab Report"

    def test_prescription(self, sample_prescription_text):
        assert detect_type(sample_prescription_text) == "Prescription"

    def test_unknown(self):
        assert detect_type("Some random text with no medical content") is None


class TestExtractHospital:
    def test_finds_hospital(self, sample_lab_text):
        result = extract_hospital(sample_lab_text)
        assert result is not None
        assert "Hospital" in result

    def test_no_hospital(self):
        assert extract_hospital("Just some text") is None


class TestExtractDoctor:
    def test_finds_doctor(self, sample_lab_text):
        result = extract_doctor(sample_lab_text)
        assert result is not None
        assert "Dr." in result

    def test_no_doctor(self):
        assert extract_doctor("No doctor mentioned here") is None


class TestPreprocessFull:
    def test_returns_result(self, sample_lab_text):
        result = preprocess_full(sample_lab_text)
        assert result.cleaned_text
        assert result.suggested_type == "Lab Report"
        assert result.suggested_date == "2024-03-15"
        assert result.language == "en"
