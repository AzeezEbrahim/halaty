"""Smart file reader — extracts text from text-based files without OCR.

Routes by MIME type:
  - PDF → PyMuPDF embedded text
  - DOCX → python-docx
  - Plain text (TXT, CSV, HTML) → UTF-8/Latin-1

Returns None for images and other non-text formats (those need OCR).
"""

import structlog

from app.services.ocr import OCRResult

logger = structlog.get_logger()

# MIME types that are always images → always need OCR
IMAGE_MIMES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
    "image/tiff",
    "image/gif",
    "image/bmp",
}

DOCX_MIMES = {
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
}

TEXT_MIMES = {
    "text/plain",
    "text/csv",
    "text/html",
}

# Minimum characters for text to be considered usable
MIN_TEXT_LENGTH = 10


def is_image(mime_type: str) -> bool:
    """Check if a MIME type is an image that always requires OCR."""
    return mime_type in IMAGE_MIMES


def read_file(file_bytes: bytes, mime_type: str) -> OCRResult | None:
    """Extract text from text-based files. Returns None if not a text format.

    For PDFs, extracts embedded/selectable text. Returns None if the PDF
    has no embedded text (scanned PDF → needs OCR).
    """
    if mime_type == "application/pdf":
        return _read_pdf(file_bytes)
    elif mime_type in DOCX_MIMES:
        return _read_docx(file_bytes)
    elif mime_type in TEXT_MIMES:
        return _read_plain(file_bytes)
    return None  # Not a text format → needs OCR


def _read_pdf(file_bytes: bytes) -> OCRResult | None:
    """Extract embedded text from a PDF using PyMuPDF."""
    import fitz  # pymupdf

    doc = fitz.open(stream=file_bytes, filetype="pdf")
    num_pages = len(doc)

    if num_pages == 0:
        doc.close()
        return None

    page_texts: list[str] = []
    for page in doc:
        page_texts.append(page.get_text("text").strip())

    doc.close()

    total_chars = sum(len(t) for t in page_texts)
    if total_chars == 0:
        logger.info("pdf_no_embedded_text", num_pages=num_pages)
        return None

    combined = "\n\n---\n\n".join(page_texts)

    logger.info("reader_pdf", num_pages=num_pages, total_chars=total_chars)

    return OCRResult(md_results=combined, num_pages=num_pages)


def _read_docx(file_bytes: bytes) -> OCRResult | None:
    """Extract text from a DOCX file using python-docx."""
    import io

    from docx import Document

    doc = Document(io.BytesIO(file_bytes))

    paragraphs: list[str] = []
    for para in doc.paragraphs:
        text = para.text.strip()
        if text:
            paragraphs.append(text)

    # Also extract text from tables
    for table in doc.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                paragraphs.append(" | ".join(cells))

    if not paragraphs:
        return None

    combined = "\n\n".join(paragraphs)

    logger.info("reader_docx", total_chars=len(combined))

    return OCRResult(md_results=combined, num_pages=max(1, len(combined) // 3000))


def _read_plain(file_bytes: bytes) -> OCRResult | None:
    """Extract text from plain text files (TXT, CSV, etc.)."""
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

    return OCRResult(md_results=text, num_pages=max(1, len(text) // 3000))
