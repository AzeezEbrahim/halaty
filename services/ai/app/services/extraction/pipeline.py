"""Extraction pipeline v2.1 orchestrator.

Downloads document → smart routing (Reader OR OCR) → extraction (langextract OR LLM)
→ evidence fusion → normalize → confidence → save → embed.

Key changes from v2:
  - Dual extraction flow: langextract (Flow B) or LLM direct (Flow A)
  - extraction_flow parameter: "langextract", "llm", or "both"
  - 8 entity types (added patient_info, allergies, procedures, clinical_notes)
  - Removed visualization_html
"""

from datetime import UTC, datetime

import structlog

from app.config import settings
from app.models.health_data import HealthDataExtraction
from app.services.embedding_service import generate_document_embeddings
from app.services.extraction.confidence import apply_confidence_policy
from app.services.extraction.flow_a import run_llm_extraction
from app.services.extraction.flow_b import run_langextract
from app.services.normalization.normalizer import normalize_extraction
from app.services.ocr import OCRResult, run_gemini_ocr, run_glm_ocr, run_glm_ocr_zai
from app.services.readers import MIN_TEXT_LENGTH, is_image, read_file
from app.services.supabase_client import SupabaseClient

logger = structlog.get_logger()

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
    job_id: str | None = None,
    extraction_flow: str = "langextract",
) -> HealthDataExtraction:
    """Full extraction pipeline v2.1: download → route → extract → normalize → save."""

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

        # 3. Smart input routing
        text_result, ocr_result, input_method, ocr_provider = await _route_input(
            file_bytes, mime_type, document_id
        )

        if text_result is None:
            raise RuntimeError("All text extraction and OCR providers failed")

        text = text_result.md_results
        if not text or len(text.strip()) < MIN_TEXT_LENGTH:
            raise RuntimeError("Extracted text is too short for meaningful extraction")

        if job_id:
            await db.update_processing_job(job_id, {"progress_percent": 40})

        # 4. Run extraction (dispatch to chosen flow)
        if extraction_flow == "llm":
            extraction = await run_llm_extraction(text=text)
        else:
            extraction = await run_langextract(
                text=text,
                ocr_result=ocr_result,
            )

        extraction.page_count = text_result.num_pages
        extraction.input_method = input_method
        extraction.ocr_provider = ocr_provider
        extraction.extraction_flow = extraction_flow

        if job_id:
            await db.update_processing_job(job_id, {"progress_percent": 60})

        # 5. Normalize
        await normalize_extraction(extraction)

        # 6. Apply confidence policy
        apply_confidence_policy(extraction)

        if job_id:
            await db.update_processing_job(job_id, {"progress_percent": 75})

        # 7. Save results to DB
        await _save_results(db, document_id, profile_id, extraction)

        # 8. Deduct credits (non-fatal)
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
            await db.update_processing_job(job_id, {"progress_percent": 90})

        # 10. Create notification
        entity_count = (
            len(extraction.lab_results)
            + len(extraction.vital_signs)
            + len(extraction.medications)
            + len(extraction.diagnoses)
            + len(extraction.allergies)
            + len(extraction.procedures)
            + len(extraction.clinical_notes)
        )
        msg = f'"{doc.get("title", "Document")}" has been processed.'
        if entity_count > 0:
            msg += f" Found {entity_count} entities."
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
                    "lab_results_count": len(extraction.lab_results),
                    "vital_signs_count": len(extraction.vital_signs),
                    "medications_count": len(extraction.medications),
                    "diagnoses_count": len(extraction.diagnoses),
                    "allergies_count": len(extraction.allergies),
                    "procedures_count": len(extraction.procedures),
                    "clinical_notes_count": len(extraction.clinical_notes),
                    "has_patient_info": extraction.patient_info is not None,
                    "pages_processed": extraction.page_count,
                    "input_method": input_method,
                    "ocr_provider": ocr_provider,
                    "extraction_flow": extraction_flow,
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


# ---------------------------------------------------------------------------
# Input routing — the core v2 change
# ---------------------------------------------------------------------------


async def _route_input(
    file_bytes: bytes,
    mime_type: str,
    document_id: str,
) -> tuple[OCRResult | None, OCRResult | None, str, str | None]:
    """Smart input routing: Reader for text files, OCR for images.

    Returns:
        (text_result, ocr_result_for_evidence, input_method, ocr_provider)
        - text_result: The text to use for extraction (from reader or OCR)
        - ocr_result_for_evidence: OCR result with bboxes (for evidence map), or None
        - input_method: "reader" or "ocr"
        - ocr_provider: "glm", "zai", "gemini", or None
    """
    if is_image(mime_type):
        # Images ALWAYS go to OCR
        logger.info("route_to_ocr", document_id=document_id, reason="image_file", mime_type=mime_type)
        ocr_result, provider = await _run_ocr_chain(file_bytes, mime_type, document_id)
        return ocr_result, ocr_result, "ocr", provider

    # Try reader first (PDF, DOCX, TXT, CSV)
    try:
        reader_result = read_file(file_bytes, mime_type)
        if reader_result and len(reader_result.md_results.strip()) >= MIN_TEXT_LENGTH:
            logger.info(
                "route_to_reader",
                document_id=document_id,
                mime_type=mime_type,
                chars=len(reader_result.md_results),
                pages=reader_result.num_pages,
            )
            return reader_result, None, "reader", None
    except Exception as e:
        logger.warning("reader_failed", document_id=document_id, error=str(e))

    # Fallback to OCR (scanned PDF with no embedded text, or reader failed)
    logger.info("route_to_ocr", document_id=document_id, reason="reader_insufficient", mime_type=mime_type)
    ocr_result, provider = await _run_ocr_chain(file_bytes, mime_type, document_id)
    return ocr_result, ocr_result, "ocr", provider


async def _run_ocr_chain(
    file_bytes: bytes,
    mime_type: str,
    document_id: str,
) -> tuple[OCRResult | None, str | None]:
    """Run OCR chain: GLM self-hosted → Z.AI cloud → Gemini fallback.

    Returns (ocr_result, provider_name).
    """
    # Try GLM self-hosted
    try:
        result = await run_glm_ocr(file_bytes, mime_type)
        logger.info("ocr_glm_ok", document_id=document_id)
        return result, "glm"
    except Exception as e:
        logger.warning("ocr_glm_failed", document_id=document_id, error=str(e))

    # Try Z.AI cloud
    if settings.glm_api_key:
        try:
            result = await run_glm_ocr_zai(file_bytes, mime_type, settings.glm_api_key)
            logger.info("ocr_zai_ok", document_id=document_id)
            return result, "zai"
        except Exception as e:
            logger.warning("ocr_zai_failed", document_id=document_id, error=str(e))

    # Try Gemini fallback
    if settings.gemini_api_key:
        try:
            result = await run_gemini_ocr(file_bytes, mime_type)
            logger.info("ocr_gemini_ok", document_id=document_id)
            return result, "gemini"
        except Exception as e:
            logger.warning("ocr_gemini_failed", document_id=document_id, error=str(e))

    return None, None


# ---------------------------------------------------------------------------
# Save results
# ---------------------------------------------------------------------------


async def _save_results(
    db: SupabaseClient,
    document_id: str,
    profile_id: str,
    extraction: HealthDataExtraction,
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
    all_entities = (
        [(r, "lab_result") for r in extraction.lab_results]
        + [(v, "vital_sign") for v in extraction.vital_signs]
        + [(m, "medication") for m in extraction.medications]
        + [(d, "diagnosis") for d in extraction.diagnoses]
        + [(a, "allergy") for a in extraction.allergies]
        + [(p, "procedure") for p in extraction.procedures]
        + [(n, "clinical_note") for n in extraction.clinical_notes]
    )
    if extraction.patient_info:
        all_entities.append((extraction.patient_info, "patient_info"))

    for entity, entity_type in all_entities:
        if hasattr(entity, "source") and entity.source:
            source_rows.append({
                "entity_type": entity_type,
                "source_type": entity.source.source_type,
                "bounding_box": (
                    entity.source.bounding_box.model_dump()
                    if entity.source.bounding_box
                    else None
                ),
                "char_interval": (
                    entity.source.char_interval.model_dump()
                    if entity.source.char_interval
                    else None
                ),
            })

    extraction_data = {
        "extracted_text": extraction.extracted_text,
        "summary": extraction.summary,
        "lab_results": lab_rows,
        "vital_signs": vital_rows,
        "medications": med_rows,
        "extraction_sources": source_rows,
    }

    ok = await db.save_extraction_results(
        document_id=document_id,
        profile_id=profile_id,
        extraction_data=extraction_data,
        extraction_flow=extraction.extraction_flow or "langextract_v2",
        llm_provider="gemini" if extraction.extraction_flow != "llm" else "glm",
    )
    if not ok:
        raise RuntimeError(f"save_extraction_results RPC failed for document {document_id}")
