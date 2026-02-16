"""Maps character offsets in OCR text to page bounding boxes.

After GLM-OCR runs, layout_details contains per-page elements with bbox_2d and content.
md_results contains the concatenated text. This module builds a mapping from character
offsets in md_results to the corresponding page bbox, enabling evidence fusion between
text-based extraction (langextract char_intervals) and spatial layout.
"""

import structlog

from app.models.common import BoundingBox, CharInterval, SourceReference
from app.services.ocr import OCRResult

logger = structlog.get_logger()


class EvidenceMap:
    """Mapping from character offsets in OCR text to page bounding boxes."""

    def __init__(self):
        # List of (char_start, char_end, page_idx, bbox_2d, page_width, page_height, content)
        self._entries: list[tuple[int, int, int, list[float], float, float, str]] = []

    @classmethod
    def from_ocr_result(cls, ocr_result: OCRResult) -> "EvidenceMap":
        """Build evidence map by walking through md_results and layout_details in parallel."""
        emap = cls()
        text = ocr_result.md_results
        if not text or not ocr_result.layout_details:
            return emap

        offset = 0
        for page_idx, page_elements in enumerate(ocr_result.layout_details):
            page_w = (
                ocr_result.page_info[page_idx].width
                if page_idx < len(ocr_result.page_info)
                else 1.0
            )
            page_h = (
                ocr_result.page_info[page_idx].height
                if page_idx < len(ocr_result.page_info)
                else 1.0
            )

            for elem in page_elements:
                content = elem.content
                if not content:
                    continue

                # Find this content in the text starting from current offset
                idx = text.find(content, offset)
                if idx == -1:
                    # Try fuzzy: search from beginning (content might be reordered)
                    idx = text.find(content)
                if idx == -1:
                    continue

                char_start = idx
                char_end = idx + len(content)

                emap._entries.append(
                    (char_start, char_end, page_idx, elem.bbox_2d, page_w, page_h, content)
                )

                # Advance offset past this content
                offset = char_end

        logger.info("evidence_map_built", entry_count=len(emap._entries))
        return emap

    def lookup(self, char_start: int, char_end: int) -> SourceReference | None:
        """Find the page bbox that contains the given character range."""
        best_overlap = 0
        best_entry = None

        for entry_start, entry_end, page_idx, bbox_2d, page_w, page_h, _ in self._entries:
            # Calculate overlap
            overlap_start = max(char_start, entry_start)
            overlap_end = min(char_end, entry_end)
            overlap = max(0, overlap_end - overlap_start)

            if overlap > best_overlap:
                best_overlap = overlap
                best_entry = (page_idx, bbox_2d, page_w, page_h)

        if best_entry and len(best_entry[1]) >= 4:
            page_idx, bbox_2d, page_w, page_h = best_entry
            return SourceReference(
                source_type="bounding_box",
                bounding_box=BoundingBox(
                    page=page_idx,
                    x1=bbox_2d[0],
                    y1=bbox_2d[1],
                    x2=bbox_2d[2],
                    y2=bbox_2d[3],
                    page_width=page_w,
                    page_height=page_h,
                ),
                char_interval=CharInterval(start=char_start, end=char_end),
            )
        return None

    def find_text(self, snippet: str, ocr_text: str) -> SourceReference | None:
        """Find a text snippet in OCR text and resolve to page bbox."""
        if not snippet:
            return None

        idx = ocr_text.find(snippet)
        if idx == -1:
            # Try case-insensitive
            lower_text = ocr_text.lower()
            lower_snippet = snippet.lower()
            idx = lower_text.find(lower_snippet)

        if idx == -1:
            return None

        return self.lookup(idx, idx + len(snippet))
