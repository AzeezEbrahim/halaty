"""Document API endpoints — prefill, process, status."""

import asyncpg
import structlog
from fastapi import APIRouter, Depends, HTTPException

from app.config import settings
from app.dependencies import verify_service_api_key
from app.models.documents import (
    DocumentStatusResponse,
    PrefillRequest,
    PrefillResponse,
    ProcessRequest,
    ProcessResponse,
)
from app.pipeline.preprocessor import preprocess_quick
from app.services.llm_client import MultiLLMClient, get_llm_client
from app.services.ocr import run_glm_ocr, run_glm_ocr_zai, run_gemini_ocr
from app.services.readers import is_image, read_file
from app.services.supabase_client import SupabaseClient, get_supabase_client

logger = structlog.get_logger()

# MIME type detection from file format
_FORMAT_TO_MIME = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "doc": "application/msword",
    "txt": "text/plain",
    "csv": "text/csv",
    "html": "text/html",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
    "heic": "image/heic",
    "tiff": "image/tiff",
    "gif": "image/gif",
    "bmp": "image/bmp",
}

router = APIRouter()


@router.post("/prefill", response_model=PrefillResponse)
async def prefill_document(
    request: PrefillRequest,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
    llm: MultiLLMClient = Depends(get_llm_client),
):
    """Instant AI field suggestions for a newly uploaded document.

    Synchronous, fast (<3s). Called right after file upload completes.
    Flow: download → text extract (first page) → if no text, OCR first page → LLM prefill → return.
    """
    mime_type = _FORMAT_TO_MIME.get(request.file_format, "application/pdf")

    # Download file
    try:
        file_bytes = await db.download_file("documents", request.storage_path)
    except Exception as e:
        logger.error("prefill_download_failed", error=str(e))
        raise HTTPException(status_code=404, detail="Could not download file")

    # Extract text (first page / limited chars)
    text = ""
    if not is_image(mime_type):
        reader_result = read_file(file_bytes, mime_type)
        if reader_result and reader_result.md_results:
            text = reader_result.md_results

    # If no text, try OCR on first page
    if not text:
        try:
            ocr_result = await _ocr_first_page(file_bytes, mime_type)
            if ocr_result:
                text = ocr_result.md_results
        except Exception as e:
            logger.warning("prefill_ocr_failed", error=str(e))

    if not text:
        return PrefillResponse(ai_assisted=False)

    # Limit text for fast LLM call
    preview_text = text[:settings.prefill_max_chars]

    # Run LLM prefill
    try:
        result = await preprocess_quick(preview_text, llm, settings.prefill_llm_provider)
    except Exception as e:
        logger.warning("prefill_llm_failed", error=str(e))
        return PrefillResponse(ai_assisted=False)

    response = PrefillResponse(
        title=result.suggested_title,
        document_date=result.suggested_date,
        hospital_name=result.suggested_hospital,
        doctor_name=result.suggested_doctor,
        tags=result.suggested_tags,
        notes=result.suggested_notes,
        document_type=result.suggested_type,
        ai_assisted=True,
    )

    # Save suggestions to document row (only if document_id was provided)
    if request.document_id:
        try:
            await db.update_document(request.document_id, {
                "ai_suggestions": {
                    "title": response.title,
                    "date": response.document_date,
                    "hospital": response.hospital_name,
                    "doctor": response.doctor_name,
                    "tags": response.tags,
                    "notes": response.notes,
                    "type": response.document_type,
                },
            })
        except Exception as e:
            logger.warning("prefill_save_failed", error=str(e))

    return response


@router.post("/process", response_model=ProcessResponse, status_code=202)
async def process_document(
    request: ProcessRequest,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Start full extraction pipeline (async). Returns job_id for status polling.

    Auth: Service API key (Next.js server action -> Python service).
    """
    # Verify document exists
    doc = await db.get_document(request.document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    # Create processing job
    job = await db.create_processing_job({
        "job_type": "ocr",
        "status": "pending",
        "document_id": request.document_id,
        "progress_percent": 0,
    })
    job_id = job["id"]

    # Notify worker via PostgreSQL NOTIFY
    try:
        conn = await asyncpg.connect(settings.pg_dsn)
        try:
            await conn.execute("SELECT pg_notify('new_extraction_job', $1)", job_id)
        finally:
            await conn.close()
    except Exception as e:
        logger.warning("notify_failed", job_id=job_id, error=str(e))
        # Worker will pick it up via polling fallback

    return ProcessResponse(job_id=job_id, status="pending")


@router.get("/{document_id}/status", response_model=DocumentStatusResponse)
async def get_document_status(
    document_id: str,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Poll processing status for a document."""
    # Find latest processing job for this document
    doc = await db.get_document(document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    # Get the latest processing job for this document
    job = await db.get_latest_processing_job(document_id)
    if not job:
        return DocumentStatusResponse(
            document_id=document_id,
            status=doc.get("processing_status", "unknown"),
        )

    return DocumentStatusResponse(
        document_id=document_id,
        status=job["status"],
        progress_percent=job.get("progress_percent", 0),
        result=job.get("result"),
        error=job.get("error"),
    )


async def _ocr_first_page(file_bytes: bytes, mime_type: str):
    """Run OCR on first page only (for fast prefill)."""
    # Try self-hosted GLM-OCR
    try:
        return await run_glm_ocr(file_bytes, mime_type)
    except Exception as e:
        logger.warning("prefill_glm_ocr_failed", error=str(e))

    # Fallback: GLM-OCR via Z.AI
    if settings.glm_api_key:
        try:
            return await run_glm_ocr_zai(file_bytes, mime_type, settings.glm_api_key)
        except Exception as e:
            logger.warning("prefill_glm_zai_failed", error=str(e))

    # Final fallback: Gemini Vision
    if settings.gemini_api_key:
        try:
            return await run_gemini_ocr(file_bytes, mime_type)
        except Exception as e:
            logger.warning("prefill_gemini_failed", error=str(e))

    return None
