"""Tests for evidence map building and lookup."""

from app.services.extraction.evidence_map import EvidenceMap
from app.services.ocr import LayoutElement, OCRResult, PageInfo


def test_evidence_map_from_ocr_result():
    """Test building evidence map from OCR result."""
    ocr_result = OCRResult(
        md_results="Hello World\n\nThis is a test document.",
        layout_details=[
            [
                LayoutElement(
                    index=0,
                    label="text",
                    bbox_2d=[10, 10, 200, 50],
                    content="Hello World",
                ),
                LayoutElement(
                    index=1,
                    label="text",
                    bbox_2d=[10, 60, 300, 100],
                    content="This is a test document.",
                ),
            ]
        ],
        page_info=[PageInfo(width=612, height=792)],
        num_pages=1,
    )

    emap = EvidenceMap.from_ocr_result(ocr_result)

    # Lookup "Hello World" should find the first element
    ref = emap.find_text("Hello World", ocr_result.md_results)
    assert ref is not None
    assert ref.bounding_box is not None
    assert ref.bounding_box.page == 0
    assert ref.bounding_box.x1 == 10

    # Lookup "test document" should find the second element
    ref = emap.find_text("This is a test document.", ocr_result.md_results)
    assert ref is not None
    assert ref.bounding_box is not None
    assert ref.bounding_box.y1 == 60


def test_evidence_map_empty():
    """Test evidence map with empty OCR result."""
    ocr_result = OCRResult(md_results="", layout_details=[], page_info=[], num_pages=0)
    emap = EvidenceMap.from_ocr_result(ocr_result)
    assert emap.find_text("anything", "") is None


def test_evidence_map_char_interval_lookup():
    """Test looking up by character interval."""
    ocr_result = OCRResult(
        md_results="Hemoglobin: 14.2 g/dL",
        layout_details=[
            [
                LayoutElement(
                    index=0,
                    label="text",
                    bbox_2d=[10, 10, 300, 50],
                    content="Hemoglobin: 14.2 g/dL",
                ),
            ]
        ],
        page_info=[PageInfo(width=612, height=792)],
        num_pages=1,
    )

    emap = EvidenceMap.from_ocr_result(ocr_result)
    ref = emap.lookup(0, 21)
    assert ref is not None
    assert ref.bounding_box is not None
    assert ref.bounding_box.page == 0
