"""Orchestrator — sequences all pipeline stages, reports progress.

Progress stages:
  10% - File downloaded
  20% - Text extracted (readers + OCR)
  35% - Preprocessed
  50% - Segmented + entities extracted
  65% - Canonical mapping done
  75% - Normalized + validated
  85% - Saved to DB
  95% - Embeddings generated
  100% - Complete
"""

import structlog

from app.config import settings
from app.models.entities import (
    DiagnosisCandidate,
    ExtractionSourceCandidate,
    LabResultCandidate,
    MedicationCandidate,
    ValidatedEntity,
    VitalSignCandidate,
)
from app.models.pipeline import PipelineResult
from app.pipeline.canonical_mapper import map_entities
from app.pipeline.embedder import generate_embeddings
from app.pipeline.extractor import extract_llm, extract_regex, merge_entities
from app.pipeline.normalizer import normalize_entities
from app.pipeline.preprocessor import preprocess_full
from app.pipeline.segmenter import segment_text
from app.pipeline.validator import validate_entities
from app.services.llm_client import MultiLLMClient, get_llm_client
from app.services.ocr import run_gemini_ocr, run_glm_ocr, run_glm_ocr_zai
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


async def run_extraction_pipeline(
    document_id: str,
    db: SupabaseClient | None = None,
    job_id: str | None = None,
    llm: MultiLLMClient | None = None,
) -> PipelineResult:
    """Run the full extraction pipeline on a document."""
    if db is None:
        db = get_supabase_client()
    if llm is None:
        llm = get_llm_client()

    async def _progress(percent: int) -> None:
        if job_id:
            await db.update_processing_job(job_id, {"progress_percent": percent})

    try:
        # ── 1. Download document ──────────────────────────────────────
        doc = await db.get_document_with_owner(document_id)
        if not doc:
            raise RuntimeError(f"Document {document_id} not found")

        profile_id = doc["profile_id"]
        user_id = doc.get("user_id")
        file_path = doc.get("file_path", "")
        file_format = doc.get("file_format", "pdf")
        mime_type = _FORMAT_TO_MIME.get(file_format, "application/pdf")

        await _progress(10)

        file_bytes = await db.download_file("documents", file_path)

        # ── 2. Text extraction ────────────────────────────────────────
        text = ""
        input_method = "reader"
        ocr_provider = None
        num_pages = 1

        if not is_image(mime_type):
            reader_result = read_file(file_bytes, mime_type)
            if reader_result and reader_result.md_results:
                text = reader_result.md_results
                num_pages = reader_result.num_pages

        if not text:
            input_method = "ocr"
            ocr_result = await _run_ocr(file_bytes, mime_type)
            if ocr_result:
                text = ocr_result.md_results
                num_pages = ocr_result.num_pages
                ocr_provider = "glm"  # Default, could track actual provider

        if not text:
            raise RuntimeError("Could not extract text from document")

        await _progress(20)

        # ── 3. Preprocess ──────────────────────────────────────────────
        preprocess_result = preprocess_full(text)
        cleaned_text = preprocess_result.cleaned_text

        await _progress(35)

        # ── 4. Segment + Extract ───────────────────────────────────────
        segments = segment_text(cleaned_text)

        # Run regex and LLM extraction in parallel
        regex_entities = extract_regex(segments)
        llm_entities = await extract_llm(cleaned_text, llm, settings.extraction_llm_provider)

        # Merge results
        raw_entities = merge_entities(regex_entities, llm_entities)

        await _progress(50)

        # ── 5. Canonical mapping ───────────────────────────────────────
        mapped_entities = await map_entities(raw_entities, llm, db, settings.extraction_llm_provider)

        await _progress(65)

        # ── 6. Normalize + Validate ────────────────────────────────────
        normalized = normalize_entities(mapped_entities)
        validation = validate_entities(normalized)

        await _progress(75)

        # ── 7. Build pipeline result ───────────────────────────────────
        result = _build_result(
            validation.entities,
            document_id=document_id,
            profile_id=profile_id,
            text=cleaned_text,
            num_pages=num_pages,
            input_method=input_method,
            ocr_provider=ocr_provider,
            preprocess=preprocess_result,
            validation=validation,
        )

        # ── 8. Save to DB ─────────────────────────────────────────────
        await _save_results(db, document_id, profile_id, result)

        await _progress(85)

        # ── 9. Deduct credits ──────────────────────────────────────────
        if user_id:
            try:
                await db.deduct_credits(
                    user_id=user_id,
                    credits=settings.ai_credits_per_extraction,
                    operation="ocr",
                    reference_type="document",
                    reference_id=document_id,
                )
            except Exception as e:
                logger.warning("credit_deduction_error", document_id=document_id, error=str(e))

        # ── 10. Generate embeddings ────────────────────────────────────
        try:
            await generate_embeddings(
                document_id=document_id,
                profile_id=profile_id,
                result=result,
                db=db,
                document_title=doc.get("title"),
                document_date=doc.get("document_date"),
            )
        except Exception as e:
            logger.warning("embedding_generation_error", document_id=document_id, error=str(e))

        await _progress(95)

        # ── 11. Complete ───────────────────────────────────────────────
        if job_id:
            await db.update_processing_job(job_id, {
                "status": "completed",
                "progress_percent": 100,
                "result": {
                    "lab_results": len(result.lab_results),
                    "medications": len(result.medications),
                    "vital_signs": len(result.vital_signs),
                    "diagnoses": len(result.diagnoses),
                },
            })

        # Notify user
        if user_id:
            await db.create_notification(
                user_id=user_id,
                notification_type="ai",
                title="Document Processed",
                message=f"Extracted {result.total_entities} entities from your document.",
                reference_type="document",
                reference_id=document_id,
            )

        logger.info(
            "pipeline_complete",
            document_id=document_id,
            entities=result.total_entities,
            high=result.high_confidence_count,
            medium=result.medium_confidence_count,
            low=result.low_confidence_count,
        )
        return result

    except Exception as e:
        logger.error("pipeline_failed", document_id=document_id, error=str(e))
        # Revert document status so it doesn't stay "completed" with partial data
        try:
            await db.update_document(document_id, {"processing_status": "failed"})
        except Exception:
            logger.error("failed_to_revert_document_status", document_id=document_id)
        if job_id:
            await db.update_processing_job(job_id, {
                "status": "failed",
                "error": str(e)[:500],
            })
        raise


async def _run_ocr(file_bytes: bytes, mime_type: str):
    """Run OCR with fallback chain: GLM self-hosted → Z.AI → Gemini."""
    from app.services.ocr import OCRResult

    # Try self-hosted GLM-OCR
    try:
        return await run_glm_ocr(file_bytes, mime_type)
    except Exception as e:
        logger.warning("glm_ocr_self_hosted_failed", error=str(e))

    # Fallback: GLM-OCR via Z.AI
    if settings.glm_api_key:
        try:
            return await run_glm_ocr_zai(file_bytes, mime_type, settings.glm_api_key)
        except Exception as e:
            logger.warning("glm_ocr_zai_failed", error=str(e))

    # Final fallback: Gemini Vision
    if settings.gemini_api_key:
        try:
            return await run_gemini_ocr(file_bytes, mime_type)
        except Exception as e:
            logger.warning("gemini_ocr_failed", error=str(e))

    return None


def _build_summary(
    lab_results: list,
    medications: list,
    vital_signs: list,
    diagnoses: list,
    doc_type: str | None,
    notes: str | None,
) -> str:
    """Build a human-readable summary from extracted entities."""
    parts: list[str] = []

    if doc_type:
        parts.append(doc_type)

    if lab_results:
        names = [lr.test_name for lr in lab_results[:5]]
        abnormal = sum(1 for lr in lab_results if lr.is_abnormal)
        s = f"{len(lab_results)} lab results ({', '.join(names)})"
        if abnormal:
            s += f" — {abnormal} abnormal"
        parts.append(s)

    if diagnoses:
        names = [d.name for d in diagnoses[:5]]
        parts.append(f"Diagnoses: {', '.join(names)}")

    if medications:
        names = [m.name for m in medications[:5]]
        parts.append(f"Medications: {', '.join(names)}")

    if vital_signs:
        names = [vs.vital_type.replace("_", " ") for vs in vital_signs[:5]]
        parts.append(f"Vitals: {', '.join(names)}")

    if notes:
        parts.append(notes)

    return ". ".join(parts) if parts else ""


def _build_result(
    entities: list[ValidatedEntity],
    document_id: str,
    profile_id: str,
    text: str,
    num_pages: int,
    input_method: str,
    ocr_provider: str | None,
    preprocess,
    validation,
) -> PipelineResult:
    """Convert validated entities into PipelineResult with DB-ready candidates."""
    lab_results = []
    medications = []
    vital_signs = []
    diagnoses = []
    extraction_sources = []

    for entity in entities:
        if entity.entity_type == "lab_result":
            lab_results.append(LabResultCandidate(
                test_name=entity.canonical_name or entity.name,
                test_code=entity.canonical_code,
                value=entity.normalized_value if entity.normalized_value is not None else (entity.value or 0.0),
                unit=entity.canonical_unit or entity.unit or "",
                reference_min=entity.reference_min,
                reference_max=entity.reference_max,
                is_abnormal=entity.is_abnormal,
                is_critical=entity.is_critical,
                test_date=entity.date,
                extraction_confidence=entity.final_confidence,
                source_text=entity.source_text,
                canonical_name=entity.canonical_name,
                canonical_unit=entity.canonical_unit,
                normalized_value=entity.normalized_value,
                raw_value_text=entity.raw_value_text,
                mapping_method=entity.mapping_method,
                category=entity.category,
                needs_review=entity.needs_review,
            ))
            extraction_sources.append(ExtractionSourceCandidate(
                entity_type="lab_result",
                entity_table="lab_results",
                page_number=entity.page_number,
                raw_text=entity.source_text,
                confidence=entity.final_confidence,
            ))

        elif entity.entity_type == "medication":
            medications.append(MedicationCandidate(
                name=entity.canonical_name or entity.name,
                dosage_amount=entity.dosage_amount,
                dosage_unit=entity.dosage_unit,
                frequency=entity.frequency,
                medication_code=entity.canonical_code,
                source_text=entity.source_text,
                ai_suggested=True,
                user_confirmed=False,
            ))
            extraction_sources.append(ExtractionSourceCandidate(
                entity_type="medication",
                entity_table="medications",
                page_number=entity.page_number,
                raw_text=entity.source_text,
                confidence=entity.final_confidence,
            ))

        elif entity.entity_type == "vital_sign":
            vital_signs.append(VitalSignCandidate(
                vital_type=entity.vital_type or entity.name.lower().replace(" ", "_"),
                value_primary=entity.value or 0.0,
                value_secondary=entity.value_secondary,
                unit=entity.unit or "",
                measurement_date=entity.date,
                source_text=entity.source_text,
            ))
            extraction_sources.append(ExtractionSourceCandidate(
                entity_type="vital_sign",
                entity_table="vital_signs",
                page_number=entity.page_number,
                raw_text=entity.source_text,
                confidence=entity.final_confidence,
            ))

        elif entity.entity_type == "diagnosis":
            diagnoses.append(DiagnosisCandidate(
                name=entity.canonical_name or entity.name,
                diagnosis_code=entity.canonical_code,
                code_system=entity.code_system or "ICD-10",
                diagnosis_date=entity.date,
                extraction_confidence=entity.final_confidence,
                mapping_method=entity.mapping_method,
                needs_review=entity.needs_review,
                source_text=entity.source_text,
            ))
            extraction_sources.append(ExtractionSourceCandidate(
                entity_type="diagnosis",
                entity_table="diagnoses",
                page_number=entity.page_number,
                raw_text=entity.source_text,
                confidence=entity.final_confidence,
            ))

    # Build summary from extracted entities
    summary = _build_summary(
        lab_results, medications, vital_signs, diagnoses,
        preprocess.suggested_type, preprocess.suggested_notes,
    )

    return PipelineResult(
        lab_results=lab_results,
        medications=medications,
        vital_signs=vital_signs,
        diagnoses=diagnoses,
        extraction_sources=extraction_sources,
        extracted_text=text,
        summary=summary,
        document_type=preprocess.suggested_type or "Unknown",
        page_count=num_pages,
        input_method=input_method,
        ocr_provider=ocr_provider,
        ai_metadata={
            "extraction_methods": {
                "regex": sum(1 for e in entities if e.extraction_method == "regex"),
                "llm": sum(1 for e in entities if e.extraction_method == "llm"),
                "both": sum(1 for e in entities if e.extraction_method == "both"),
            },
            "mapping_methods": {
                "exact": sum(1 for e in entities if e.mapping_method == "exact"),
                "fuzzy": sum(1 for e in entities if e.mapping_method == "fuzzy"),
                "llm": sum(1 for e in entities if e.mapping_method == "llm"),
                "unmapped": sum(1 for e in entities if e.mapping_method == "unmapped"),
            },
            "ocr_provider": ocr_provider,
            "input_method": input_method,
        },
        total_entities=len(entities),
        high_confidence_count=validation.high_confidence_count,
        medium_confidence_count=validation.medium_confidence_count,
        low_confidence_count=validation.low_confidence_count,
        needs_review_count=validation.needs_review_count,
    )


async def _save_results(
    db: SupabaseClient,
    document_id: str,
    profile_id: str,
    result: PipelineResult,
) -> None:
    """Save extraction results to Supabase via REST API."""
    # Update document metadata (WITHOUT processing_status — set only after all inserts)
    await db.update_document(document_id, {
        "extracted_text": result.extracted_text[:50000],  # Truncate for storage
        "ai_summary": result.summary,
        "ai_metadata": result.ai_metadata,
    })

    # Insert lab results
    if result.lab_results:
        lab_rows = [
            {
                "document_id": document_id,
                "profile_id": profile_id,
                **lr.model_dump(exclude={"source_text"}),
            }
            for lr in result.lab_results
        ]
        await db.insert_lab_results(lab_rows)

    # Insert vital signs
    if result.vital_signs:
        vital_rows = [
            {
                "document_id": document_id,
                "profile_id": profile_id,
                **vs.model_dump(exclude={"source_text"}),
            }
            for vs in result.vital_signs
        ]
        await db.insert_vital_signs(vital_rows)

    # Insert medications (with ai_suggested + source_document_id)
    if result.medications:
        med_rows = [
            {
                "profile_id": profile_id,
                "source_document_id": document_id,
                **med.model_dump(exclude={"source_text"}),
            }
            for med in result.medications
        ]
        await db.insert_medications(med_rows)

    # Insert diagnoses
    if result.diagnoses:
        diag_rows = [
            {
                "document_id": document_id,
                "profile_id": profile_id,
                **diag.model_dump(exclude={"source_text"}),
            }
            for diag in result.diagnoses
        ]
        await db.insert_diagnoses(diag_rows)

    # Insert extraction sources (all rows must have same keys for PostgREST)
    if result.extraction_sources:
        source_rows = [
            {
                "document_id": document_id,
                "profile_id": profile_id,
                **src.model_dump(),
            }
            for src in result.extraction_sources
        ]
        await db.insert_extraction_sources(source_rows)

    # All inserts succeeded — NOW mark as completed
    await db.update_document(document_id, {"processing_status": "completed"})

    logger.info(
        "results_saved",
        document_id=document_id,
        lab_results=len(result.lab_results),
        medications=len(result.medications),
        vital_signs=len(result.vital_signs),
        diagnoses=len(result.diagnoses),
    )
