"""Extraction pipeline orchestrator.

Downloads document → runs OCR → runs extraction flow → normalizes → saves to DB.
"""

from datetime import UTC, datetime

import structlog

from app.config import settings
from app.models.health_data import HealthDataExtraction
from app.services.embedding_service import generate_document_embeddings
from app.services.extraction.confidence import apply_confidence_policy
from app.services.extraction.flow_a import FlowA
from app.services.extraction.flow_b import FlowB
from app.services.normalization.normalizer import normalize_extraction
from app.services.ocr import OCRResult, run_gemini_ocr, run_glm_ocr, run_glm_ocr_zai
from app.services.supabase_client import SupabaseClient
from app.services.text_extract import try_extract_text

logger = structlog.get_logger()

# MIME types where OCR should run (images + PDFs)
_OCR_ELIGIBLE_MIME = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
    "image/tiff",
    "image/gif",
    "image/bmp",
}

MIME_TYPES = {
    "pdf": "application/pdf",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
    "heic": "image/heic",
    "heif": "image/heif",
    "tiff": "image/tiff",
    "tif": "image/tiff",
    "gif": "image/gif",
    "bmp": "image/bmp",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "doc": "application/msword",
    "txt": "text/plain",
    "csv": "text/csv",
}


async def run_extraction_pipeline(
    document_id: str,
    db: SupabaseClient,
    extraction_flow: str = "flow_a",
    llm_provider: str | None = None,
    job_id: str | None = None,
) -> HealthDataExtraction:
    """Full extraction pipeline: download → OCR → extract → normalize → save."""

    # 1. Get document and owner info
    doc = await db.get_document_with_owner(document_id)
    if not doc:
        raise ValueError(f"Document {document_id} not found")

    profile_id = doc["profile_id"]
    user_id = doc.get("user_id")
    if not user_id:
        raise ValueError(f"Document {document_id} has no owner")

    # Update status
    await db.update_document(document_id, {"processing_status": "processing"})
    if job_id:
        await db.update_processing_job(job_id, {
            "status": "processing",
            "started_at": datetime.now(UTC).isoformat(),
            "progress_percent": 10,
        })

    try:
        # 2. Download file from storage
        file_bytes = await db.download_file("documents", doc["file_path"])
        mime_type = MIME_TYPES.get(doc["file_format"], "application/octet-stream")

        if job_id:
            await db.update_processing_job(job_id, {"progress_percent": 20})

        # 3. Text extraction — direct text + OCR run in parallel for PDFs
        direct_text: OCRResult | None = None
        ocr_result: OCRResult | None = None

        # 3a. Direct text extraction (instant, free, 100% character accurate)
        try:
            direct_text = try_extract_text(file_bytes, mime_type)
            if direct_text:
                logger.info(
                    "direct_text_extracted",
                    document_id=document_id,
                    num_pages=direct_text.num_pages,
                    text_length=len(direct_text.md_results),
                )
        except Exception as e:
            logger.warning("direct_text_extraction_failed", document_id=document_id, error=str(e))

        # 3b. OCR chain (always runs for PDFs and images — catches visual content)
        if mime_type in _OCR_ELIGIBLE_MIME:
            try:
                ocr_result = await run_glm_ocr(file_bytes, mime_type)
            except Exception as e:
                logger.warning("ocr_glm_self_hosted_failed", document_id=document_id, error=str(e))

            if ocr_result is None and settings.glm_api_key:
                try:
                    logger.info("ocr_fallback_zai", document_id=document_id)
                    ocr_result = await run_glm_ocr_zai(file_bytes, mime_type, settings.glm_api_key)
                except Exception as e:
                    logger.warning("ocr_zai_failed", document_id=document_id, error=str(e))

            if ocr_result is None and settings.gemini_api_key:
                try:
                    logger.info("ocr_fallback_gemini", document_id=document_id)
                    ocr_result = await run_gemini_ocr(file_bytes, mime_type)
                except Exception as e:
                    logger.warning("ocr_gemini_failed", document_id=document_id, error=str(e))

        # 3c. Merge results
        final_result = _merge_extraction_sources(direct_text, ocr_result, document_id)

        if final_result is None:
            raise RuntimeError("All text extraction and OCR providers failed")

        if job_id:
            await db.update_processing_job(job_id, {"progress_percent": 50})

        # 4. Run extraction flow
        if extraction_flow == "flow_b":
            flow = FlowB()
        else:
            flow = FlowA()

        extraction = await flow.extract(
            file_bytes=file_bytes,
            mime_type=mime_type,
            ocr_result=final_result,
            llm_provider=llm_provider,
        )

        if job_id:
            await db.update_processing_job(job_id, {"progress_percent": 70})

        # 5. Normalize
        await normalize_extraction(extraction)

        # 6. Apply confidence policy
        apply_confidence_policy(extraction)

        if job_id:
            await db.update_processing_job(job_id, {"progress_percent": 80})

        # 7. Save results to DB (before credit deduction — never lose results)
        await _save_results(db, document_id, profile_id, extraction, extraction_flow, llm_provider)

        # 8. Deduct credits (after save — non-fatal if this fails)
        try:
            credit_ok = await db.deduct_credits(
                user_id=user_id,
                credits=settings.ai_credits_per_extraction,
                operation="ocr",
                reference_type="document",
                reference_id=document_id,
            )
            if not credit_ok:
                logger.warning("credit_deduction_failed", user_id=user_id, document_id=document_id)
        except Exception as e:
            logger.warning("credit_deduction_error", user_id=user_id, document_id=document_id, error=str(e))

        # 9. Generate embeddings
        try:
            await generate_document_embeddings(
                document_id=document_id,
                profile_id=profile_id,
                extraction=extraction,
                db=db,
                document_title=doc.get("title"),
                document_date=doc.get("document_date"),
            )
        except Exception as e:
            logger.warning("embedding_generation_failed", document_id=document_id, error=str(e))

        if job_id:
            await db.update_processing_job(job_id, {"progress_percent": 95})

        # 10. Create notification
        biomarker_count = len(extraction.lab_results)
        msg = f'"{doc.get("title", "Document")}" has been processed.'
        if biomarker_count > 0:
            msg += f" Found {biomarker_count} biomarkers."
        await db.create_notification(
            user_id=user_id,
            notification_type="ai",
            title="AI Analysis Complete",
            message=msg,
            reference_type="document",
            reference_id=document_id,
        )

        # 11. Update job as completed
        await db.update_document(document_id, {"processing_status": "completed"})
        if job_id:
            await db.update_processing_job(job_id, {
                "status": "completed",
                "progress_percent": 100,
                "completed_at": datetime.now(UTC).isoformat(),
                "result": {
                    "lab_results_count": len(
                        extraction.lab_results
                    ),
                    "vital_signs_count": len(
                        extraction.vital_signs
                    ),
                    "medications_count": len(
                        extraction.medications
                    ),
                    "diagnoses_count": len(
                        extraction.diagnoses
                    ),
                    "pages_processed": extraction.page_count,
                },
            })

        return extraction

    except Exception as e:
        logger.error("extraction_pipeline_failed", document_id=document_id, error=str(e))
        await db.update_document(document_id, {"processing_status": "failed"})
        if job_id:
            await db.update_processing_job(job_id, {
                "status": "failed",
                "progress_percent": 100,
                "error": str(e),
                "completed_at": datetime.now(UTC).isoformat(),
            })
        if user_id:
            await db.create_notification(
                user_id=user_id,
                notification_type="ai",
                title="AI Analysis Failed",
                message=(
                    f'Failed to process "{doc.get("title", "Document")}".'
                    f" Error: {str(e)[:200]}"
                ),
                reference_type="document",
                reference_id=document_id,
            )
        raise


def _merge_extraction_sources(
    direct_text: OCRResult | None,
    ocr_result: OCRResult | None,
    document_id: str,
) -> OCRResult | None:
    """Merge direct text extraction and OCR results.

    - Both available (PDF): combine texts, keep OCR bounding boxes
    - Only direct text (DOCX/TXT, or OCR failed): use as-is
    - Only OCR (images, or direct extraction failed): use as-is
    - Neither: return None
    """
    if direct_text and ocr_result:
        # Both succeeded — combine for the richest LLM input
        direct_len = len(direct_text.md_results.strip())
        ocr_len = len(ocr_result.md_results.strip())

        # Build combined text: direct text (accurate) + OCR text (visual content)
        combined = direct_text.md_results.strip()
        if ocr_result.md_results.strip():
            combined += "\n\n--- OCR Visual Scan ---\n\n" + ocr_result.md_results.strip()

        logger.info(
            "merge_direct_and_ocr",
            document_id=document_id,
            direct_chars=direct_len,
            ocr_chars=ocr_len,
            combined_chars=len(combined),
        )

        return OCRResult(
            md_results=combined,
            layout_details=ocr_result.layout_details,  # Bounding boxes from OCR
            page_info=ocr_result.page_info,
            num_pages=max(direct_text.num_pages, ocr_result.num_pages),
        )

    if direct_text:
        logger.info("using_direct_text_only", document_id=document_id)
        return direct_text

    if ocr_result:
        logger.info("using_ocr_only", document_id=document_id)
        return ocr_result

    return None


async def _save_results(
    db: SupabaseClient,
    document_id: str,
    profile_id: str,
    extraction: HealthDataExtraction,
    extraction_flow: str,
    llm_provider: str | None,
) -> None:
    """Save extraction results to Supabase atomically via RPC."""
    doc_date = None
    doc = await db.get_document(document_id)
    if doc:
        doc_date = doc.get("document_date")

    # Build lab_results rows
    lab_rows = []
    for r in extraction.lab_results:
        lab_rows.append({
            "test_name": r.test_name,
            "test_code": r.test_code.code if r.test_code else None,
            "value": r.value,
            "unit": r.unit,
            "reference_min": r.reference_min,
            "reference_max": r.reference_max,
            "is_abnormal": r.is_abnormal,
            "is_critical": r.is_critical,
            "test_date": doc_date,
            "extraction_confidence": r.extraction_confidence,
            "canonical_name": r.canonical_name,
            "canonical_unit": r.canonical_unit,
            "normalized_value": r.normalized_value,
            "raw_value_text": r.raw_value_text or str(r.value),
            "mapping_method": r.mapping_method,
            "category": r.category,
            "needs_review": r.extraction_confidence < 0.85,
        })

    # Build vital_signs rows
    vital_rows = []
    for v in extraction.vital_signs:
        vital_rows.append({
            "vital_type": v.vital_type,
            "value_primary": v.value_primary,
            "value_secondary": v.value_secondary,
            "unit": v.unit,
            "measurement_date": doc_date,
        })

    # Build medications rows
    med_rows = []
    for m in extraction.medications:
        med_rows.append({
            "name": m.name,
            "dosage_amount": m.dosage_amount,
            "dosage_unit": m.dosage_unit,
            "frequency": m.frequency,
            "medication_code": m.medication_code.code if m.medication_code else None,
        })

    # Build extraction_sources rows
    source_rows = []
    for r in extraction.lab_results:
        if r.source:
            source_rows.append({
                "entity_type": "lab_result",
                "source_type": r.source.source_type,
                "bounding_box": (
                    r.source.bounding_box.model_dump()
                    if r.source.bounding_box
                    else None
                ),
                "char_interval": (
                    r.source.char_interval.model_dump()
                    if r.source.char_interval
                    else None
                ),
            })
    for v in extraction.vital_signs:
        if v.source:
            source_rows.append({
                "entity_type": "vital_sign",
                "source_type": v.source.source_type,
                "bounding_box": (
                    v.source.bounding_box.model_dump()
                    if v.source.bounding_box
                    else None
                ),
                "char_interval": (
                    v.source.char_interval.model_dump()
                    if v.source.char_interval
                    else None
                ),
            })

    extraction_data = {
        "extracted_text": extraction.extracted_text,
        "summary": extraction.summary,
        "visualization_html": extraction.visualization_html,
        "lab_results": lab_rows,
        "vital_signs": vital_rows,
        "medications": med_rows,
        "extraction_sources": source_rows,
    }

    ok = await db.save_extraction_results(
        document_id=document_id,
        profile_id=profile_id,
        extraction_data=extraction_data,
        extraction_flow=extraction_flow,
        llm_provider=llm_provider or "glm",
    )
    if not ok:
        raise RuntimeError(f"save_extraction_results RPC failed for document {document_id}")
