"""Word-level position extraction for document viewer overlay.

Two strategies:
  - PDFs: exact word bboxes via PyMuPDF fitz
  - Images: approximate from OCR block bboxes (proportional word width distribution)
"""

from __future__ import annotations

from dataclasses import dataclass, field

import structlog

from app.models.health_data import HealthDataExtraction
from app.services.ocr import OCRResult

logger = structlog.get_logger()

# Entity category colors for the document viewer
ENTITY_COLORS = {
    "lab_result": "#22c55e",    # green
    "medication": "#f59e0b",    # orange
    "diagnosis": "#ef4444",     # red
    "vital_sign": "#3b82f6",    # blue
    "patient_info": "#a855f7",  # purple
    "allergy": "#ec4899",       # pink
    "procedure": "#14b8a6",     # teal
    "clinical_note": "#6b7280", # gray
}


@dataclass
class EntityTag:
    category: str
    name: str
    details: str = ""


@dataclass
class WordPosition:
    text: str
    x0: float
    y0: float
    x1: float
    y1: float
    page: int
    page_width: float = 0.0
    page_height: float = 0.0
    entities: list[EntityTag] = field(default_factory=list)


def get_pdf_word_positions(file_bytes: bytes, page_num: int) -> list[WordPosition]:
    """Extract exact word-level bounding boxes from a PDF page using PyMuPDF."""
    import fitz

    doc = fitz.open(stream=file_bytes, filetype="pdf")
    if page_num < 0 or page_num >= len(doc):
        doc.close()
        return []

    page = doc[page_num]
    rect = page.rect
    page_width = rect.width
    page_height = rect.height

    # get_text("words") → list of (x0, y0, x1, y1, word, block_no, line_no, word_no)
    raw_words = page.get_text("words")
    doc.close()

    words = []
    for w in raw_words:
        x0, y0, x1, y1, text = w[0], w[1], w[2], w[3], w[4]
        if text.strip():
            words.append(WordPosition(
                text=text,
                x0=x0, y0=y0, x1=x1, y1=y1,
                page=page_num,
                page_width=page_width,
                page_height=page_height,
            ))

    return words


def get_image_word_positions(ocr_result: OCRResult, page_num: int) -> list[WordPosition]:
    """Approximate word-level positions from OCR block bounding boxes.

    Splits block text into words and proportionally distributes
    the block's bbox width across the words.
    """
    words = []

    if not ocr_result or not ocr_result.layout_details:
        return words

    # layout_details is a list of pages, each page is a list of LayoutElement
    if page_num >= len(ocr_result.layout_details):
        return words

    page_elements = ocr_result.layout_details[page_num]
    page_info = ocr_result.page_info[page_num] if page_num < len(ocr_result.page_info) else None
    page_width = page_info.width if page_info else 1000
    page_height = page_info.height if page_info else 1000

    for element in page_elements:
        content = element.content
        if not content or not content.strip():
            continue

        bbox = element.bbox_2d
        if not bbox or len(bbox) < 4:
            continue

        x0, y0, x1, y1 = bbox[0], bbox[1], bbox[2], bbox[3]
        block_words = content.split()
        if not block_words:
            continue

        # Proportionally distribute width across words
        total_chars = sum(len(w) for w in block_words)
        if total_chars == 0:
            continue

        block_width = x1 - x0
        current_x = x0

        for bw in block_words:
            word_width = (len(bw) / total_chars) * block_width
            words.append(WordPosition(
                text=bw,
                x0=current_x,
                y0=y0,
                x1=current_x + word_width,
                y1=y1,
                page=page_num,
                page_width=page_width,
                page_height=page_height,
            ))
            current_x += word_width

    return words


def annotate_words(
    words: list[WordPosition],
    extraction: HealthDataExtraction,
) -> list[WordPosition]:
    """Tag words with matching entity information.

    For each entity's source_text, find matching words and tag them
    with the entity category and details.
    """
    if not words or not extraction:
        return words

    # Build concatenated text for substring matching
    word_texts_lower = [w.text.lower() for w in words]

    # Collect all entities with their source_text and metadata
    entity_sources: list[tuple[str, str, str]] = []  # (source_text, category, details)

    for r in extraction.lab_results:
        if r.source_text:
            details = f"{r.test_name}: {r.value} {r.unit}"
            entity_sources.append((r.source_text, "lab_result", details))

    for v in extraction.vital_signs:
        if v.source_text:
            val = f"{v.value_primary}/{v.value_secondary}" if v.value_secondary else str(v.value_primary)
            details = f"{v.vital_type}: {val} {v.unit}"
            entity_sources.append((v.source_text, "vital_sign", details))

    for m in extraction.medications:
        if m.source_text:
            details = f"{m.name}"
            if m.dosage_amount:
                details += f" {m.dosage_amount}{m.dosage_unit or ''}"
            entity_sources.append((m.source_text, "medication", details))

    for d in extraction.diagnoses:
        if d.source_text:
            entity_sources.append((d.source_text, "diagnosis", d.name))

    if extraction.patient_info and extraction.patient_info.source_text:
        pi = extraction.patient_info
        details = pi.name or "Patient Info"
        entity_sources.append((pi.source_text, "patient_info", details))

    for a in extraction.allergies:
        if a.source_text:
            details = f"{a.substance}"
            if a.severity:
                details += f" ({a.severity})"
            entity_sources.append((a.source_text, "allergy", details))

    for p in extraction.procedures:
        if p.source_text:
            entity_sources.append((p.source_text, "procedure", p.name))

    for n in extraction.clinical_notes:
        if n.source_text:
            entity_sources.append((n.source_text, "clinical_note", n.note_type))

    # For each entity, find which words match
    for source_text, category, details in entity_sources:
        source_words = source_text.lower().split()
        if not source_words:
            continue

        # Sliding window over document words
        window_size = len(source_words)
        for i in range(len(word_texts_lower) - window_size + 1):
            window = word_texts_lower[i:i + window_size]
            if _words_match(window, source_words):
                tag = EntityTag(category=category, name=details, details=details)
                for j in range(i, i + window_size):
                    words[j].entities.append(tag)

    return words


def _words_match(window: list[str], target: list[str]) -> bool:
    """Check if two word lists approximately match (case-insensitive)."""
    if len(window) != len(target):
        return False
    for w, t in zip(window, target):
        # Strip punctuation for matching
        w_clean = w.strip(".,;:!?()[]{}\"'")
        t_clean = t.strip(".,;:!?()[]{}\"'")
        if w_clean != t_clean:
            return False
    return True
