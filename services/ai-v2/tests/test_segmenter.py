"""Tests for pipeline/segmenter.py."""

from app.pipeline.segmenter import segment_text


class TestSegmentText:
    def test_table_detection(self):
        text = "Test Name    | Result | Unit\nHemoglobin   | 14.2   | g/dL\nWBC          | 8.3    | K/uL"
        segments = segment_text(text)
        assert any(s.segment_type == "table" for s in segments)

    def test_header_detection(self):
        text = "COMPLETE BLOOD COUNT\nHemoglobin 14.2 g/dL"
        segments = segment_text(text)
        assert any(s.segment_type == "header" for s in segments)

    def test_list_detection(self):
        text = "Medications:\n- Metformin 500mg\n- Lisinopril 10mg\n- Atorvastatin 20mg"
        segments = segment_text(text)
        assert any(s.segment_type == "list" for s in segments)

    def test_page_break_splitting(self):
        text = "Page 1 content\n---\nPage 2 content"
        segments = segment_text(text)
        assert len(segments) >= 2

    def test_paragraph_fallback(self):
        text = "This is a simple paragraph of text with no special formatting."
        segments = segment_text(text)
        assert any(s.segment_type == "paragraph" for s in segments)

    def test_empty_text(self):
        assert segment_text("") == []

    def test_preserves_offsets(self):
        text = "HEADER LINE\nSome content here"
        segments = segment_text(text)
        for seg in segments:
            assert seg.start_offset >= 0
            assert seg.end_offset > seg.start_offset
            assert text[seg.start_offset:seg.end_offset] == seg.text
