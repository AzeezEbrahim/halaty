"""Grounding utilities — map char_interval to bbox/paragraph via PaddleOCR boxes.

Given extracted text with character offsets, and PaddleOCR boxes with positions,
find which bbox contains the referenced text.
"""

import re

from app.models.common import BoundingBox, CharInterval
from app.models.ocr import PaddleOCRPage


def build_char_offset_map(
    paddle_pages: list[PaddleOCRPage],
) -> tuple[list[tuple[int, int, BoundingBox, str]], str]:
    """Build a sorted list of (char_start, char_end, bbox, text) from PaddleOCR pages.

    Returns (offset_entries, paddle_text) where paddle_text is the concatenated
    PaddleOCR text that the offsets refer to. Grounding must search against
    paddle_text (not GLM text) for correct bbox lookups.
    """
    entries: list[tuple[int, int, BoundingBox, str]] = []
    text_parts: list[str] = []
    char_pos = 0
    page_sep = "\n\n---\n\n"

    for page_idx, page in enumerate(paddle_pages):
        if page_idx > 0:
            char_pos += len(page_sep)
            text_parts.append(page_sep)

        for box_idx, box in enumerate(page.boxes):
            text = box.text
            start = char_pos
            end = char_pos + len(text)
            entries.append((start, end, box.bbox, text))
            text_parts.append(text)
            char_pos = end + 1  # +1 for newline between boxes
            if box_idx < len(page.boxes) - 1:
                text_parts.append("\n")

    paddle_text = "".join(text_parts)
    return entries, paddle_text


def find_bbox_for_interval(
    interval: CharInterval,
    offset_map: list[tuple[int, int, BoundingBox, str]],
) -> BoundingBox | None:
    """Find the best matching bbox for a character interval."""
    best_bbox = None
    best_overlap = 0

    for start, end, bbox, _text in offset_map:
        overlap_start = max(interval.start, start)
        overlap_end = min(interval.end, end)
        overlap = max(0, overlap_end - overlap_start)

        if overlap > best_overlap:
            best_overlap = overlap
            best_bbox = bbox

    return best_bbox


def find_bboxes_for_text(
    search_text: str,
    full_text: str,
    offset_map: list[tuple[int, int, BoundingBox, str]],
    entity_value: str | None = None,
) -> list[BoundingBox]:
    """Find all bboxes that contain parts of the search text.

    Uses exact substring match first, then falls back to fragment matching
    for lab results and other multi-box entities where PaddleOCR splits
    the text across multiple boxes with different formatting than GLM.

    When entity_value is provided (e.g., "14.8"), disambiguates between
    multiple occurrences by preferring the match that has the value in the
    same row (within 2% vertical distance). This prevents matching a section
    header like "LYMPHOCYTES" instead of the actual test row "LYMPH  45  K/uL".
    """
    search_lower = search_text.lower()

    # 1. Collect ALL exact substring matches (not just the first)
    candidates: list[list[BoundingBox]] = []
    start_search = 0
    text_lower = full_text.lower()
    while True:
        idx = text_lower.find(search_lower, start_search)
        if idx == -1:
            break
        interval = CharInterval(start=idx, end=idx + len(search_text), text=search_text)
        boxes = []
        for s, e, bbox, _text in offset_map:
            if max(interval.start, s) < min(interval.end, e):
                boxes.append(bbox)
        if boxes:
            candidates.append(boxes)
        start_search = idx + 1

    if candidates:
        # If only one match or no value to disambiguate, return the first
        if len(candidates) == 1 or not entity_value:
            return candidates[0]

        # Disambiguate: prefer the candidate whose row contains the value
        value_str = str(entity_value)
        for boxes in candidates:
            ref_bbox = boxes[0]
            for _s, _e, box_bbox, box_text in offset_map:
                if box_bbox.page != ref_bbox.page:
                    continue
                y_dist = abs(box_bbox.y1 - ref_bbox.y1) / max(box_bbox.page_height, 1)
                if y_dist < 0.02 and value_str in box_text:
                    return boxes
        # No value match found — return the first candidate
        return candidates[0]

    # 2. Fragment matching — search for key parts of the source text directly
    #    against individual PaddleOCR boxes. This handles lab results where
    #    GLM formats "WBC: 14.8 x 10^9/L (4.0-11.0)" but PaddleOCR has
    #    separate boxes for "WBC", "14.8", "x 10^9/L", "(4.0-11.0)".
    return _find_bboxes_by_fragments(search_text, offset_map)


def get_row_text(
    bboxes: list[BoundingBox],
    offset_map: list[tuple[int, int, BoundingBox, str]],
) -> str:
    """Get concatenated PaddleOCR text from the same row as the given bboxes.

    Finds all offset_map entries on the same page within 2% vertical distance
    of any of the input bboxes, and concatenates their text.
    """
    if not bboxes or not offset_map:
        return ""

    ref_bbox = bboxes[0]
    row_texts: list[str] = []

    for _start, _end, box_bbox, box_text in offset_map:
        if box_bbox.page != ref_bbox.page:
            continue
        y_distance = abs(box_bbox.y1 - ref_bbox.y1) / max(box_bbox.page_height, 1)
        if y_distance < 0.02:
            row_texts.append(box_text)

    return " ".join(row_texts)


def _find_bboxes_by_fragments(
    search_text: str,
    offset_map: list[tuple[int, int, BoundingBox, str]],
) -> list[BoundingBox]:
    """Find bboxes by matching fragments of search_text against individual boxes.

    Extracts meaningful tokens (words, numbers) from the search text, then
    finds PaddleOCR boxes that contain those tokens. Returns all matching
    boxes if enough tokens match.
    """
    # Extract meaningful tokens (words >= 2 chars, numbers with decimals)
    tokens = re.findall(r"\d+\.?\d*|\b[a-zA-Z]{2,}\b", search_text)
    if not tokens:
        return []

    # Score each box by how many tokens it contains
    matched_boxes: list[tuple[BoundingBox, int]] = []
    for _start, _end, bbox, box_text in offset_map:
        box_lower = box_text.lower()
        hits = sum(1 for t in tokens if t.lower() in box_lower)
        if hits > 0:
            matched_boxes.append((bbox, hits))

    if not matched_boxes:
        return []

    # Return boxes that contain at least 1 token, sorted by hit count desc.
    # For lab results, this typically finds the row with test name + value.
    matched_boxes.sort(key=lambda x: x[1], reverse=True)

    # Take boxes that are on the same page and vertically close to the best match
    best_bbox = matched_boxes[0][0]
    result = [best_bbox]

    for bbox, hits in matched_boxes[1:]:
        if bbox.page != best_bbox.page:
            continue
        # Within ~2% vertical distance (same row in a table)
        y_distance = abs(bbox.y1 - best_bbox.y1) / max(bbox.page_height, 1)
        if y_distance < 0.02:
            result.append(bbox)

    return result
