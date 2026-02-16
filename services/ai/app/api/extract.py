"""Extraction API endpoints."""

import asyncpg
import structlog
from fastapi import APIRouter, Depends, HTTPException

from app.config import settings
from app.dependencies import verify_service_api_key
from app.models.extraction import ExtractionJobResponse, ExtractionRequest, ExtractionStatusResponse
from app.services.supabase_client import SupabaseClient, get_supabase_client

logger = structlog.get_logger()

router = APIRouter()


@router.post("", response_model=ExtractionJobResponse, status_code=202)
async def create_extraction(
    request: ExtractionRequest,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Create an extraction job. The worker process picks it up asynchronously.

    Auth: Service API key (Next.js server action → Python service).
    user_id/profile_id are derived from document_id via DB lookup.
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
        "result": {
            "extraction_flow": request.extraction_flow or "flow_a",
            "llm_provider": request.llm_provider,
        },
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

    return ExtractionJobResponse(job_id=job_id, status="pending")


@router.get("/{job_id}", response_model=ExtractionStatusResponse)
async def get_extraction_status(
    job_id: str,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Get the status of an extraction job."""
    job = await db.get_processing_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    return ExtractionStatusResponse(
        job_id=job_id,
        status=job["status"],
        progress_percent=job.get("progress_percent", 0),
        result=job.get("result"),
        error=job.get("error"),
    )


@router.get("/{job_id}/visualization")
async def get_extraction_visualization(
    job_id: str,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Get the langextract visualization HTML for an extraction job."""
    job = await db.get_processing_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    document_id = job.get("document_id")
    if not document_id:
        raise HTTPException(status_code=404, detail="No document associated with job")

    doc = await db.get_document(document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    html = doc.get("extraction_visualization")
    if not html:
        raise HTTPException(status_code=404, detail="No visualization available")

    from fastapi.responses import HTMLResponse

    return HTMLResponse(content=html)


