"""Document API endpoints — prefill, process, status."""

import asyncio

import asyncpg
import structlog
from fastapi import APIRouter, Depends, HTTPException

from app.config import settings
from app.dependencies import verify_service_api_key
from app.models.documents import (
    DeepAnalyzeRequest,
    DeepAnalyzeResponse,
    DocumentStatusResponse,
    FixLabResultBatchRequest,
    FixLabResultRequest,
    FixLabResultResponse,
    LabResultSuggestion,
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

    # Run LLM prefill with timeout
    try:
        result = await asyncio.wait_for(
            preprocess_quick(preview_text, llm),
            timeout=settings.prefill_timeout_seconds,
        )
    except asyncio.TimeoutError:
        logger.warning("prefill_timeout", timeout=settings.prefill_timeout_seconds)
        return PrefillResponse(ai_assisted=False)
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


@router.post("/deep-analyze", response_model=DeepAnalyzeResponse)
async def deep_analyze_endpoint(
    request: DeepAnalyzeRequest,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
    llm: MultiLLMClient = Depends(get_llm_client),
):
    """On-demand full-document vision verification of ALL lab results."""
    from app.pipeline.layers.ocr import _pdf_page_to_png

    doc = await db.get_document_with_owner(request.document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    user_id = doc.get("user_id")

    # Fetch all lab results for this document (include normalized fields)
    labs = await db.query("lab_results", {
        "select": "id,test_name,value,unit,reference_min,reference_max,is_abnormal,ai_notes,normalized_value,canonical_unit,original_reference_min,original_reference_max,verified_by_user",
        "document_id": f"eq.{request.document_id}",
    })
    if not labs:
        return DeepAnalyzeResponse()

    # Fetch extraction sources for page mapping
    sources = await db.query("extraction_sources", {
        "select": "entity_id,page_number",
        "document_id": f"eq.{request.document_id}",
        "entity_type": "eq.lab_result",
    })
    entity_page_map: dict[str, int] = {}
    for src in sources:
        if src.get("entity_id"):
            entity_page_map[src["entity_id"]] = src.get("page_number") or 0

    # Group labs by page
    page_labs: dict[int, list[dict]] = {}
    for lr in labs:
        page = entity_page_map.get(lr["id"], 0)
        page_labs.setdefault(page, []).append(lr)

    # Download file and render pages
    file_path = doc.get("file_path", "")
    file_format = doc.get("file_format", "pdf")
    mime_type = _FORMAT_TO_MIME.get(file_format, "application/pdf")

    file_bytes = await db.download_file("documents", file_path)

    is_pdf = mime_type == "application/pdf"
    page_cache: dict[int, bytes] = {}

    for page_num in page_labs:
        if is_pdf:
            try:
                png_bytes, _w, _h = await asyncio.to_thread(
                    _pdf_page_to_png, file_bytes, page_num, dpi=200,
                )
                page_cache[page_num] = png_bytes
            except Exception as e:
                logger.warning("deep_analyze_render_failed", page=page_num, error=str(e))
        elif is_image(mime_type):
            page_cache[page_num] = file_bytes

    # Verify all labs in parallel
    from app.pipeline.fix_review import _verify_with_gemini

    from app.utils.unit_converter import check_abnormal

    async def _verify_one(lr: dict, page_png: bytes) -> LabResultSuggestion | None:
        # Skip user-verified labs — user already confirmed these
        if lr.get("verified_by_user"):
            return None

        has_normalized = lr.get("normalized_value") is not None
        raw_ref_min = lr.get("original_reference_min") if has_normalized else lr.get("reference_min")
        raw_ref_max = lr.get("original_reference_max") if has_normalized else lr.get("reference_max")

        result = await _verify_with_gemini(
            page_png=page_png,
            test_name=lr.get("test_name", ""),
            current_value=lr.get("value"),
            current_unit=lr.get("unit"),
            current_ref_min=raw_ref_min,
            current_ref_max=raw_ref_max,
            ai_notes=lr.get("ai_notes"),
            user_id=user_id,
            normalized_value=lr.get("normalized_value"),
            canonical_unit=lr.get("canonical_unit"),
            normalized_ref_min=lr.get("reference_min") if has_normalized else None,
            normalized_ref_max=lr.get("reference_max") if has_normalized else None,
        )

        # After vision check, also verify abnormality logic against current DB values
        # This catches cases where OCR values are correct but abnormality flag is wrong
        cur_value = lr.get("value")
        # Use normalized refs for abnormality check, raw refs for suggestion comparison
        norm_ref_min = lr.get("reference_min")
        norm_ref_max = lr.get("reference_max")
        cur_is_abnormal = lr.get("is_abnormal", False)
        # Use normalized value for abnormality check (refs are already normalized)
        check_val = lr.get("normalized_value") if has_normalized else cur_value

        def _close(a: float | None, b: float | None) -> bool:
            if a is None and b is None:
                return True
            if a is None or b is None:
                return False
            return abs(a - b) < 1e-6

        if result.get("correct"):
            # Vision says OCR is correct — but still check abnormality logic
            if check_val is not None and (norm_ref_min is not None or norm_ref_max is not None):
                computed_abnormal, _ = check_abnormal(
                    check_val, lr.get("test_name", ""),
                    ref_min=norm_ref_min, ref_max=norm_ref_max,
                )
                if computed_abnormal != cur_is_abnormal:
                    return LabResultSuggestion(
                        lab_result_id=lr["id"],
                        current_value=cur_value,
                        suggested_value=cur_value,
                        current_unit=lr.get("unit"),
                        suggested_unit=lr.get("unit"),
                        current_ref_min=raw_ref_min,
                        suggested_ref_min=raw_ref_min,
                        current_ref_max=raw_ref_max,
                        suggested_ref_max=raw_ref_max,
                        suggested_is_abnormal=computed_abnormal,
                        confidence=1.0,
                        reasoning=f"Abnormality flag incorrect: value {check_val} vs ref {'<' if norm_ref_min is None else norm_ref_min}–{'>' if norm_ref_max is None else norm_ref_max}",
                    )

            return LabResultSuggestion(
                lab_result_id=lr["id"],
                current_value=cur_value,
                suggested_value=cur_value,
                current_unit=lr.get("unit"),
                suggested_unit=lr.get("unit"),
                current_ref_min=raw_ref_min,
                suggested_ref_min=raw_ref_min,
                current_ref_max=raw_ref_max,
                suggested_ref_max=raw_ref_max,
                confidence=result.get("confidence", 1.0),
                reasoning=result.get("reasoning", "Values are correct"),
            )

        # Vision found corrections — also compute correct abnormality
        sug_value = result.get("value")
        sug_ref_min = result.get("reference_min")
        sug_ref_max = result.get("reference_max")
        sug_is_abnormal = result.get("is_abnormal")

        # If AI's suggested ref matches the raw ref, don't treat as change
        if _close(sug_ref_min, raw_ref_min):
            sug_ref_min = raw_ref_min
        if _close(sug_ref_max, raw_ref_max):
            sug_ref_max = raw_ref_max

        # Recompute abnormality from suggested values if vision didn't provide it
        if sug_is_abnormal is None and sug_value is not None:
            r_min = sug_ref_min if sug_ref_min is not None else raw_ref_min
            r_max = sug_ref_max if sug_ref_max is not None else raw_ref_max
            if r_min is not None or r_max is not None:
                sug_is_abnormal, _ = check_abnormal(
                    sug_value, lr.get("test_name", ""), ref_min=r_min, ref_max=r_max,
                )

        return LabResultSuggestion(
            lab_result_id=lr["id"],
            current_value=cur_value,
            suggested_value=sug_value,
            current_unit=lr.get("unit"),
            suggested_unit=result.get("unit"),
            current_ref_min=raw_ref_min,
            suggested_ref_min=sug_ref_min,
            current_ref_max=raw_ref_max,
            suggested_ref_max=sug_ref_max,
            suggested_is_abnormal=sug_is_abnormal,
            confidence=result.get("confidence", 0.0),
            reasoning=result.get("reasoning", ""),
        )

    tasks = []
    for page_num, page_lab_list in page_labs.items():
        page_png = page_cache.get(page_num)
        if not page_png:
            continue
        for lr in page_lab_list:
            tasks.append(_verify_one(lr, page_png))

    results = await asyncio.gather(*tasks, return_exceptions=True)

    suggestions: list[LabResultSuggestion] = []
    corrections = 0
    for r in results:
        if isinstance(r, Exception):
            logger.warning("deep_analyze_verify_failed", error=str(r))
            continue
        if r is None:
            continue  # Skipped user-verified labs
        suggestions.append(r)
        # Count as correction if suggested differs from current
        if (r.suggested_value != r.current_value or
            r.suggested_unit != r.current_unit or
            r.suggested_ref_min != r.current_ref_min or
            r.suggested_ref_max != r.current_ref_max):
            corrections += 1

    return DeepAnalyzeResponse(
        suggestions=suggestions,
        total_labs_checked=len(labs),
        corrections_found=corrections,
    )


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
