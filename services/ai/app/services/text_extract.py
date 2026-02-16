"""Direct text extraction for digital documents (no OCR needed).

Handles:
- Digital PDFs (with embedded/selectable text) via PyMuPDF
- DOCX files via python-docx
- Plain text files (TXT, CSV, etc.)

Returns None if the document is a scanned image (no extractable text),
signalling the caller to fall back to OCR.
"""

import structlog

from app.services.ocr import OCRResult

logger = structlog.get_logger()

# Minimum characters per page to consider it a "digital" (text-based) PDF.
# Below this threshold, the page is likely a scanned image.
_MIN_CHARS_PER_PAGE = 50


def try_extract_pdf_text(file_bytes: bytes) -> OCRResult | None:
    """Try to extract text directly from a PDF using PyMuPDF.

    Returns OCRResult if the PDF has meaningful embedded text.
    Returns None if the PDF is scanned/image-only (needs OCR).
    """
    import fitz  # pymupdf

    doc = fitz.open(stream=file_bytes, filetype="pdf")
    num_pages = len(doc)

    if num_pages == 0:
        doc.close()
        return None

    page_texts: list[str] = []
    text_pages = 0

    for page in doc:
        text = page.get_text("text").strip()
        page_texts.append(text)
        if len(text) >= _MIN_CHARS_PER_PAGE:
            text_pages += 1

    doc.close()

    # If less than half the pages have meaningful text, it's likely scanned
    if text_pages < (num_pages / 2):
        logger.info(
            "pdf_text_extraction_insufficient",
            num_pages=num_pages,
            text_pages=text_pages,
        )
        return None

    combined = "\n\n---\n\n".join(page_texts)
    total_chars = sum(len(t) for t in page_texts)

    logger.info(
        "pdf_text_extracted_directly",
        num_pages=num_pages,
        total_chars=total_chars,
    )

    return OCRResult(md_results=combined, num_pages=num_pages)


def try_extract_docx_text(file_bytes: bytes) -> OCRResult | None:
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

    logger.info("docx_text_extracted", total_chars=len(combined))

    return OCRResult(md_results=combined, num_pages=max(1, len(combined) // 3000))


def try_extract_plain_text(file_bytes: bytes) -> OCRResult | None:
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

    logger.info("plain_text_extracted", total_chars=len(text))

    return OCRResult(md_results=text, num_pages=max(1, len(text) // 3000))


def try_extract_text(file_bytes: bytes, mime_type: str) -> OCRResult | None:
    """Smart text extraction — tries direct extraction before OCR.

    Returns OCRResult if text was extracted directly.
    Returns None if OCR is needed (scanned document / image).
    """
    if mime_type == "application/pdf":
        return try_extract_pdf_text(file_bytes)

    if mime_type in (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/msword",
    ):
        return try_extract_docx_text(file_bytes)

    if mime_type in ("text/plain", "text/csv", "text/html"):
        return try_extract_plain_text(file_bytes)

    # Images and other formats — need OCR
    return None
