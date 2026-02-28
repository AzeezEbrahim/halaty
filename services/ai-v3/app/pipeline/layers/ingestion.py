"""Layer 1: Ingestion — file routing + text extraction.

Routes by MIME type:
  - PDF -> PyMuPDF embedded text
  - DOCX -> python-docx
  - Plain text -> UTF-8/Latin-1
  - Images -> flagged for OCR (Layer 2)

Returns extracted text or None if OCR is needed.
"""

import structlog

from app.models.ocr import MergedOCRResult

logger = structlog.get_logger()

IMAGE_MIMES = {
    "image/jpeg", "image/png", "image/webp", "image/heic",
    "image/heif", "image/tiff", "image/gif", "image/bmp",
}

DOCX_MIMES = {
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
}

TEXT_MIMES = {"text/plain", "text/csv", "text/html"}

MIN_TEXT_LENGTH = 10


def is_image(mime_type: str) -> bool:
    """Check if a MIME type is an image that always requires OCR."""
    return mime_type in IMAGE_MIMES


def needs_ocr(text: str | None) -> bool:
    """Check if text extraction was insufficient and OCR is needed."""
    if not text:
        return True
    return len(text.strip()) < MIN_TEXT_LENGTH


def read_file(file_bytes: bytes, mime_type: str) -> MergedOCRResult | None:
    """Extract text from text-based files. Returns None if not a text format."""
    if mime_type == "application/pdf":
        return _read_pdf(file_bytes)
    elif mime_type in DOCX_MIMES:
        return _read_docx(file_bytes)
    elif mime_type in TEXT_MIMES:
        return _read_plain(file_bytes)
    return None


def _read_pdf(file_bytes: bytes) -> MergedOCRResult | None:
    """Extract embedded text + word-level bboxes from a PDF using PyMuPDF."""
    import fitz

    from app.models.common import BoundingBox
    from app.models.ocr import PaddleOCRBox, PaddleOCRPage

    doc = fitz.open(stream=file_bytes, filetype="pdf")
    num_pages = len(doc)

    if num_pages == 0:
        doc.close()
        return None

    page_texts: list[str] = []
    paddle_pages: list[PaddleOCRPage] = []

    for page_index, page in enumerate(doc):
        page_texts.append(page.get_text("text").strip())

        # Extract word-level bboxes for grounding (same format as PaddleOCR)
        pw, ph = page.rect.width, page.rect.height
        words = page.get_text("words", sort=True)
        boxes: list[PaddleOCRBox] = []
        for w in words:
            x0, y0, x1, y1, text = w[0], w[1], w[2], w[3], w[4]
            boxes.append(PaddleOCRBox(
                text=text,
                confidence=1.0,
                bbox=BoundingBox(
                    page=page_index,
                    x1=x0, y1=y0, x2=x1, y2=y1,
                    page_width=pw, page_height=ph,
                ),
            ))
        paddle_pages.append(PaddleOCRPage(
            page_index=page_index,
            boxes=boxes,
            page_width=pw,
            page_height=ph,
        ))

    doc.close()

    total_chars = sum(len(t) for t in page_texts)
    if total_chars == 0:
        logger.info("pdf_no_embedded_text", num_pages=num_pages)
        return None

    combined = "\n\n---\n\n".join(page_texts)

    logger.info("reader_pdf", num_pages=num_pages, total_chars=total_chars,
                total_words=sum(len(p.boxes) for p in paddle_pages))

    return MergedOCRResult(
        text=combined,
        num_pages=num_pages,
        paddle_pages=paddle_pages,
        method="reader",
    )


def _read_docx(file_bytes: bytes) -> MergedOCRResult | None:
    """Extract text from a DOCX file using python-docx."""
    import io

    from docx import Document

    doc = Document(io.BytesIO(file_bytes))

    paragraphs: list[str] = []
    for para in doc.paragraphs:
        text = para.text.strip()
        if text:
            paragraphs.append(text)

    for table in doc.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                paragraphs.append(" | ".join(cells))

    if not paragraphs:
        return None

    combined = "\n\n".join(paragraphs)

    logger.info("reader_docx", total_chars=len(combined))

    return MergedOCRResult(
        text=combined,
        num_pages=max(1, len(combined) // 3000),
        method="reader",
    )


def _read_plain(file_bytes: bytes) -> MergedOCRResult | None:
    """Extract text from plain text files."""
    try:
        text = file_bytes.decode("utf-8").strip()
    except UnicodeDecodeError:
        try:
            text = file_bytes.decode("latin-1").strip()
        except Exception:
            return None

    if not text:
        return None

    logger.info("reader_plain", total_chars=len(text))

    return MergedOCRResult(
        text=text,
        num_pages=max(1, len(text) // 3000),
        method="reader",
    )
