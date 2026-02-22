"""Direct text extraction for documents with embedded text.

Handles:
- PDFs (with embedded/selectable text) via PyMuPDF
- DOCX files via python-docx
- Plain text files (TXT, CSV, etc.)

This runs alongside OCR, not instead of it. For PDFs, both direct text
extraction and OCR run — the results are merged in the pipeline. Direct
text gives 100% character accuracy; OCR catches visual content (images,
charts, scanned sections within the PDF).

Returns None only if no text could be extracted at all (pure image, etc.).
"""

import structlog

from app.services.ocr import OCRResult

logger = structlog.get_logger()


def try_extract_pdf_text(file_bytes: bytes) -> OCRResult | None:
    """Extract embedded text from a PDF using PyMuPDF.

    Returns whatever text is found — even partial. The pipeline merges
    this with OCR results, so we never discard content.
    Returns None only if the PDF has zero pages or zero text.
    """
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

    logger.info(
        "pdf_text_extracted",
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
