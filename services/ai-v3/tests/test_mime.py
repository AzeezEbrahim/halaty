"""Tests for the shared MIME type utility."""
import pytest
from app.utils.mime import FORMAT_TO_MIME


class TestFormatToMime:
    """Test the FORMAT_TO_MIME mapping."""

    def test_pdf_mime_type(self):
        assert FORMAT_TO_MIME["pdf"] == "application/pdf"

    def test_image_formats(self):
        assert FORMAT_TO_MIME["jpg"] == "image/jpeg"
        assert FORMAT_TO_MIME["jpeg"] == "image/jpeg"
        assert FORMAT_TO_MIME["png"] == "image/png"
        assert FORMAT_TO_MIME["webp"] == "image/webp"
        assert FORMAT_TO_MIME["heic"] == "image/heic"
        assert FORMAT_TO_MIME["tiff"] == "image/tiff"
        assert FORMAT_TO_MIME["gif"] == "image/gif"
        assert FORMAT_TO_MIME["bmp"] == "image/bmp"

    def test_document_formats(self):
        assert FORMAT_TO_MIME["docx"] == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        assert FORMAT_TO_MIME["doc"] == "application/msword"
        assert FORMAT_TO_MIME["txt"] == "text/plain"
        assert FORMAT_TO_MIME["csv"] == "text/csv"
        assert FORMAT_TO_MIME["html"] == "text/html"

    def test_all_values_are_valid_mime(self):
        for ext, mime in FORMAT_TO_MIME.items():
            assert "/" in mime, f"Invalid MIME type for {ext}: {mime}"

    def test_no_duplicate_values_for_same_media_type(self):
        """jpg and jpeg should map to the same MIME type."""
        assert FORMAT_TO_MIME["jpg"] == FORMAT_TO_MIME["jpeg"]

    def test_dict_is_not_empty(self):
        assert len(FORMAT_TO_MIME) > 0

    def test_all_keys_are_lowercase(self):
        for key in FORMAT_TO_MIME:
            assert key == key.lower(), f"Key {key} is not lowercase"
