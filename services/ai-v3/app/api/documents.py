"""Document API endpoints — prefill, process, status."""

import asyncio

import asyncpg
import structlog
from fastapi import APIRouter, Depends, HTTPException

from app.config import settings
from app.dependencies import verify_service_api_key
from app.models.documents import (
    DocumentStatusResponse,
    FixLabResultBatchRequest,
    FixLabResultRequest,
    FixLabResultResponse,
    PrefillRequest,
    PrefillResponse,
    ProcessRequest,
    ProcessResponse,
    RenormalizeLabResultBatchRequest,
    RenormalizeLabResultRequest,
    RenormalizeResponse,
)
from app.pipeline.layers.ingestion import is_image, read_file
from app.pipeline.layers.ocr import run_gemini_ocr, run_glm_ocr
from app.pipeline.prefill import preprocess_quick
from app.services.llm_client import MultiLLMClient, get_llm_client
from app.services.supabase_client import SupabaseClient, get_supabase_client

logger = structlog.get_logger()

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
    """Instant AI field suggestions for a newly uploaded document (<3s)."""
    mime_type = _FORMAT_TO_MIME.get(request.file_format, "application/pdf")

    # Download file
    try:
        file_bytes = await db.download_file("documents", request.storage_path)
    except Exception as e:
        logger.error("prefill_download_failed", error=str(e))
        raise HTTPException(status_code=404, detail="Could not download file")

    # Extract text (first page / limited chars)
    # Run in thread pool — read_file (PyMuPDF) is synchronous and blocks the event loop
    text = ""
    if not is_image(mime_type):
        reader_result = await asyncio.to_thread(read_file, file_bytes, mime_type)
        if reader_result and reader_result.text:
            text = reader_result.text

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
        result = await preprocess_quick(preview_text, llm)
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

    # Save suggestions to document row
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
    """Start full extraction pipeline (async). Returns job_id for status polling."""
    doc = await db.get_document(request.document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    job_data: dict = {
        "job_type": "ocr",
        "status": "pending",
        "document_id": request.document_id,
        "progress_percent": 0,
    }
    if request.start_from_layer:
        job_data["result"] = {"start_from_layer": request.start_from_layer}
    job = await db.create_processing_job(job_data)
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

    return ProcessResponse(job_id=job_id, status="pending")


@router.get("/{document_id}/status", response_model=DocumentStatusResponse)
async def get_document_status(
    document_id: str,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Poll processing status for a document."""
    doc = await db.get_document(document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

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


@router.post("/fix-lab-result", response_model=FixLabResultResponse)
async def fix_lab_result_endpoint(
    request: FixLabResultRequest,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """AI re-verification of a single flagged lab result against its source image."""
    from app.pipeline.fix_review import fix_lab_result

    # Get user_id from document for LiteLLM spend tracking
    doc = await db.get_document_with_owner(request.document_id)
    doc_user_id = doc.get("user_id") if doc else None

    try:
        suggestion = await fix_lab_result(request.lab_result_id, request.document_id, db, user_id=doc_user_id)
        return FixLabResultResponse(suggestions=[suggestion])
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        logger.error("fix_lab_result_failed", error=str(e))
        raise HTTPException(status_code=500, detail="AI fix failed")


@router.post("/fix-lab-results-batch", response_model=FixLabResultResponse)
async def fix_lab_results_batch_endpoint(
    request: FixLabResultBatchRequest,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """AI re-verification of multiple flagged lab results in batch."""
    from app.pipeline.fix_review import fix_lab_results_batch

    if not request.lab_result_ids:
        return FixLabResultResponse(suggestions=[])

    if len(request.lab_result_ids) > 50:
        raise HTTPException(status_code=400, detail="Maximum 50 lab results per batch")

    # Get user_id from document for LiteLLM spend tracking
    doc = await db.get_document_with_owner(request.document_id)
    doc_user_id = doc.get("user_id") if doc else None

    try:
        suggestions = await fix_lab_results_batch(
            request.document_id, request.lab_result_ids, db, user_id=doc_user_id
        )
        return FixLabResultResponse(suggestions=suggestions)
    except Exception as e:
        logger.error("fix_lab_results_batch_failed", error=str(e))
        raise HTTPException(status_code=500, detail="Batch AI fix failed")


@router.post("/renormalize-lab-result", response_model=RenormalizeResponse)
async def renormalize_lab_result_endpoint(
    request: RenormalizeLabResultRequest,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Re-normalize a single lab result after manual edit."""
    from app.pipeline.renormalize import renormalize_lab_result

    try:
        success = await renormalize_lab_result(request.lab_result_id, db)
        return RenormalizeResponse(normalized_count=1 if success else 0)
    except Exception as e:
        logger.error("renormalize_failed", error=str(e))
        raise HTTPException(status_code=500, detail="Re-normalization failed")


@router.post("/renormalize-lab-results-batch", response_model=RenormalizeResponse)
async def renormalize_lab_results_batch_endpoint(
    request: RenormalizeLabResultBatchRequest,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Re-normalize multiple lab results after manual edits."""
    from app.pipeline.renormalize import renormalize_lab_results_batch

    if not request.lab_result_ids:
        return RenormalizeResponse(normalized_count=0)

    if len(request.lab_result_ids) > 100:
        raise HTTPException(status_code=400, detail="Maximum 100 lab results per batch")

    try:
        count = await renormalize_lab_results_batch(request.lab_result_ids, db)
        return RenormalizeResponse(normalized_count=count)
    except Exception as e:
        logger.error("renormalize_batch_failed", error=str(e))
        raise HTTPException(status_code=500, detail="Batch re-normalization failed")


async def _ocr_first_page(file_bytes: bytes, mime_type: str):
    """Run OCR on first page only (for fast prefill).

    For PDFs: renders only page 0, not all pages.
    Order: PaddleOCR (fast, local) → GLM-OCR → Gemini fallback.

    CPU/GPU-bound ops run in thread pool to avoid blocking the event loop.
    """
    from app.models.ocr import GLMOCRResult
    from app.pipeline.layers.ocr import (
        _pdf_page_to_png,
        run_paddle_ocr_mobile,
    )

    is_pdf = mime_type == "application/pdf"

    # For PDFs, render only the first page to PNG
    # _pdf_page_to_png is synchronous (PyMuPDF) — run in thread pool
    first_page_bytes = file_bytes
    first_page_mime = mime_type
    if is_pdf:
        try:
            png_bytes, _w, _h = await asyncio.to_thread(_pdf_page_to_png, file_bytes, 0)
            first_page_bytes = png_bytes
            first_page_mime = "image/png"
        except Exception as e:
            logger.warning("prefill_pdf_render_failed", error=str(e))
            return None

    # 1. PaddleOCR mobile det — fast on GPU, local, no API call
    # run_paddle_ocr_mobile is synchronous — run in thread pool
    try:
        page = await asyncio.to_thread(run_paddle_ocr_mobile, first_page_bytes, 0)
        if page.boxes:
            text = "\n".join(box.text for box in page.boxes)
            return GLMOCRResult(md_results=text, num_pages=1)
    except Exception as e:
        logger.warning("prefill_paddle_ocr_failed", error=str(e))

    # 2. GLM-OCR (Ollama or Zhipu) — single page (already async)
    try:
        return await run_glm_ocr(first_page_bytes, first_page_mime)
    except Exception as e:
        logger.warning("prefill_glm_ocr_failed", error=str(e))

    # 3. Gemini Vision via LiteLLM (already async)
    try:
        return await run_gemini_ocr(first_page_bytes, first_page_mime)
    except Exception as e:
        logger.warning("prefill_gemini_failed", error=str(e))

    return None
