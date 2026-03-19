"""Prefect orchestrator — wraps pipeline layers as Prefect tasks/flows.

Each pipeline layer is a @task with retries, timeout, and structured logging.
The full pipeline is a @flow that chains tasks sequentially.

The worker still uses PG NOTIFY to trigger jobs; this module adds Prefect
observability (dashboard at :4200), per-layer retries, and zombie detection.
"""

import time
from datetime import datetime, timezone

import structlog
from prefect import flow, task
from prefect.cache_policies import NONE as NO_CACHE
from prefect.logging import get_run_logger

from app.config import settings
from app.models.extraction import ExtractionResult
from app.models.pipeline import LayerStatus, PipelineResult
from app.pipeline.layers.canonical import run_canonical_mapping
from app.pipeline.layers.embedding import run_embedding
from app.pipeline.layers.extraction import run_extraction
from app.pipeline.layers.normalization import run_normalization
from app.pipeline.layers.validation import run_validation
from app.pipeline.layers.ocr import run_dual_ocr
from app.pipeline.layers.targeted_vision import run_targeted_vision
from app.pipeline.prefill import clean_text, preprocess_full
from app.pipeline.runner import (
    _FORMAT_TO_MIME,
    _build_extraction_data,
    _dedup_by_canonical,
    _reconstruct_extraction_from_db,
)
from app.services.llm_client import MultiLLMClient, get_llm_client
from app.services.supabase_client import SupabaseClient

slogger = structlog.get_logger()


# ── Prefect Tasks (one per pipeline layer) ──────────────────────────────


@task(
    name="layer-1-ingestion",
    retries=0,
    timeout_seconds=30,
    tags=["pipeline", "ingestion"],
    cache_policy=NO_CACHE,
)
async def task_ingestion(
    file_bytes: bytes,
    mime_type: str,
) -> dict:
    """Layer 1: Ingestion — file routing, text extraction check."""
    logger = get_run_logger()
    logger.info("Starting ingestion mime_type=%s size=%d", mime_type, len(file_bytes))

    ocr_result = None
    # Skip reader path — PaddleOCR handles all PDFs
    return {
        "needs_ocr": True,
        "ocr_result": None,
        "text_length": 0,
    }


@task(
    name="layer-2-ocr",
    retries=2,
    retry_delay_seconds=5,
    timeout_seconds=120,
    tags=["pipeline", "ocr", "gpu"],
    cache_policy=NO_CACHE,
)
async def task_ocr(
    file_bytes: bytes,
    mime_type: str,
    user_id: str | None = None,
) -> dict:
    """Layer 2: Dual OCR — PaddleOCR (bbox) + GLM-OCR (semantic)."""
    logger = get_run_logger()

    ocr_result = await run_dual_ocr(file_bytes, mime_type, user_id=user_id)
    if not ocr_result.text:
        raise RuntimeError("OCR produced no text")

    logger.info("OCR complete method=%s pages=%d text_len=%d", ocr_result.method, ocr_result.num_pages, len(ocr_result.text))

    return {
        "text": ocr_result.text,
        "method": ocr_result.method,
        "model": ocr_result.model or "paddleocr",
        "num_pages": ocr_result.num_pages,
        "ocr_result": ocr_result,
    }


@task(
    name="layer-3-extraction",
    retries=1,
    retry_delay_seconds=3,
    timeout_seconds=180,
    tags=["pipeline", "extraction", "llm"],
    cache_policy=NO_CACHE,
)
async def task_extraction(
    extracted_text: str,
    ocr_result,
    document_date: str | None,
    preprocess_result,
    llm: MultiLLMClient,
    user_id: str | None = None,
) -> ExtractionResult:
    """Layer 3: Two-stage extraction — LangExtract + Instructor."""
    logger = get_run_logger()

    extraction_result = await run_extraction(
        text=extracted_text,
        ocr_result=ocr_result,
        llm=llm,
        document_date=document_date,
        user_id=user_id,
    )

    # Fill metadata from regex if LLM didn't provide it
    if not extraction_result.metadata.document_date:
        extraction_result.metadata.document_date = preprocess_result.suggested_date
    if not extraction_result.metadata.document_type:
        extraction_result.metadata.document_type = preprocess_result.suggested_type
    if not extraction_result.metadata.hospital_name:
        extraction_result.metadata.hospital_name = preprocess_result.suggested_hospital
    if not extraction_result.metadata.doctor_name:
        extraction_result.metadata.doctor_name = preprocess_result.suggested_doctor

    total = (
        len(extraction_result.lab_results)
        + len(extraction_result.medications)
        + len(extraction_result.vital_signs)
        + len(extraction_result.diagnoses)
    )
    logger.info("Extraction complete total_entities=%d", total)

    return extraction_result


@task(
    name="layer-4-canonical",
    retries=1,
    retry_delay_seconds=3,
    timeout_seconds=120,
    tags=["pipeline", "canonical", "llm"],
    cache_policy=NO_CACHE,
)
async def task_canonical(
    extraction_result: ExtractionResult,
    db: SupabaseClient,
    llm: MultiLLMClient,
    user_id: str | None = None,
) -> tuple[ExtractionResult, list[dict]]:
    """Layer 4: Canonical mapping — alias -> embedding -> LLM arbitration."""
    logger = get_run_logger()

    extraction_result = await run_canonical_mapping(
        result=extraction_result, db=db, llm=llm, user_id=user_id,
    )

    # Collect mapping results
    mappings = []
    for lab in extraction_result.lab_results:
        if lab.canonical_name:
            mappings.append({"type": "lab", "original": lab.test_name, "canonical": lab.canonical_name, "method": lab.mapping_method})
    for med in extraction_result.medications:
        if med.canonical_name:
            mappings.append({"type": "med", "original": med.name, "canonical": med.canonical_name, "method": med.mapping_method})
    for diag in extraction_result.diagnoses:
        if diag.canonical_name:
            mappings.append({"type": "dx", "original": diag.name, "canonical": diag.canonical_name, "method": diag.mapping_method})

    # Post-canonical dedup
    pre_dedup = len(extraction_result.lab_results)
    extraction_result.lab_results = _dedup_by_canonical(extraction_result.lab_results)
    dedup_removed = pre_dedup - len(extraction_result.lab_results)
    if dedup_removed:
        logger.info("Post-canonical dedup removed=%d", dedup_removed)

    logger.info("Canonical mapping complete mapped=%d", len(mappings))
    return extraction_result, mappings


@task(
    name="layer-4b-targeted-vision",
    retries=1,
    retry_delay_seconds=5,
    timeout_seconds=120,
    tags=["pipeline", "vision", "llm"],
    cache_policy=NO_CACHE,
)
async def task_targeted_vision(
    extraction_result: ExtractionResult,
    file_bytes: bytes,
    mime_type: str,
    db: SupabaseClient,
    llm: MultiLLMClient,
    user_id: str | None = None,
) -> tuple[ExtractionResult, dict]:
    """Layer 4b: Targeted vision — per-page verification for Tier 3/unmapped labs."""
    logger = get_run_logger()

    tier3_or_unmapped = [lab for lab in extraction_result.lab_results
        if lab.mapping_method in ("llm", None) or (lab.needs_review and not lab.canonical_name)]

    if not tier3_or_unmapped:
        stats = {"skipped": True, "reason": "no_tier3_or_unmapped"}
        logger.info("Targeted vision skipped — all labs mapped via alias/embedding")
        return extraction_result, stats

    extraction_result, stats = await run_targeted_vision(
        extraction_result=extraction_result,
        file_bytes=file_bytes,
        mime_type=mime_type,
        llm=llm,
        user_id=user_id,
    )

    # Re-run canonical if vision corrected any test names
    if stats.get("names_changed", 0) > 0:
        logger.info("Re-running canonical after vision name corrections")
        extraction_result = await run_canonical_mapping(
            result=extraction_result, db=db, llm=llm, user_id=user_id,
        )

    logger.info("Targeted vision complete targets=%d corrected=%d", stats.get("targets", 0), stats.get("corrected", 0))
    return extraction_result, stats


@task(
    name="layer-5-normalization",
    retries=1,
    retry_delay_seconds=2,
    timeout_seconds=60,
    tags=["pipeline", "normalization"],
    cache_policy=NO_CACHE,
)
async def task_normalization(
    extraction_result: ExtractionResult,
    db: SupabaseClient,
    llm: MultiLLMClient,
    user_id: str | None = None,
) -> tuple[ExtractionResult, list[dict]]:
    """Layer 5: Normalization + validation — unit conversion, abnormality detection."""
    logger = get_run_logger()

    pre_norm = {l.test_name: {"value": l.value, "unit": l.unit} for l in extraction_result.lab_results}
    extraction_result = await run_normalization(extraction_result, db=db, llm=llm, user_id=user_id)
    extraction_result = run_validation(extraction_result)

    norm_changes = []
    for lab in extraction_result.lab_results:
        old = pre_norm.get(lab.test_name)
        if old and lab.normalized_value is not None:
            norm_changes.append({
                "test_name": lab.test_name,
                "original": f"{old['value']} {old['unit']}",
                "normalized": f"{lab.normalized_value} {lab.canonical_unit}",
            })

    logger.info("Normalization complete normalized_count=%d", len(norm_changes))
    return extraction_result, norm_changes


@task(
    name="layer-6-embedding",
    retries=2,
    retry_delay_seconds=5,
    timeout_seconds=120,
    tags=["pipeline", "embedding", "llm"],
    cache_policy=NO_CACHE,
)
async def task_embedding(
    document_id: str,
    profile_id: str,
    extracted_text: str,
    extraction_result: ExtractionResult,
    db: SupabaseClient,
    document_title: str | None = None,
    document_date: str | None = None,
    user_id: str | None = None,
) -> int:
    """Layer 6: Embedding — document + row level."""
    logger = get_run_logger()

    embed_count = await run_embedding(
        document_id=document_id,
        profile_id=profile_id,
        extracted_text=extracted_text,
        result=extraction_result,
        db=db,
        document_title=document_title,
        document_date=document_date,
        user_id=user_id,
    )

    logger.info("Embedding complete count=%d", embed_count)
    return embed_count


# ── Main Pipeline Flow ──────────────────────────────────────────────────


@flow(
    name="document-extraction-pipeline",
    retries=0,
    timeout_seconds=600,
    log_prints=True,
)
async def extraction_pipeline_flow(
    document_id: str,
    db: SupabaseClient,
    job_id: str | None = None,
) -> PipelineResult:
    """Full 7-layer extraction pipeline orchestrated by Prefect.

    Each layer is a Prefect task with its own retries, timeout, and logging.
    Progress tracking still uses the existing processing_jobs DB mechanism.
    """
    pipeline_result = PipelineResult()
    layer_outputs: dict = {}
    llm = get_llm_client()

    async def _update_progress(percent: int, status_text: str = "") -> None:
        if job_id:
            try:
                data: dict = {"progress_percent": percent}
                result_payload: dict = {}
                if status_text:
                    result_payload["current_layer"] = status_text
                if pipeline_result.layer_statuses:
                    result_payload["layer_statuses"] = [
                        ls.model_dump() for ls in pipeline_result.layer_statuses
                    ]
                if layer_outputs:
                    result_payload["layer_outputs"] = layer_outputs
                if result_payload:
                    data["result"] = result_payload
                await db.update_processing_job(job_id, data)
            except Exception as e:
                slogger.warning("progress_update_failed", error=str(e))

    try:
        # Mark document as processing
        try:
            await db.update_document(document_id, {"processing_status": "processing"})
        except Exception as e:
            slogger.warning("mark_processing_failed", document_id=document_id, error=str(e))

        # ── Download document ──────────────────────────────────
        await _update_progress(5, "Downloading document")

        doc = await db.get_document_with_owner(document_id)
        if not doc:
            raise RuntimeError(f"Document {document_id} not found")

        profile_id = doc["profile_id"]
        user_id = doc.get("user_id")
        storage_path = doc.get("file_path", "")
        file_format = storage_path.rsplit(".", 1)[-1].lower() if "." in storage_path else "pdf"
        mime_type = _FORMAT_TO_MIME.get(file_format, "application/pdf")

        file_bytes = await db.download_file("documents", storage_path)
        slogger.info("pipeline_downloaded", document_id=document_id, size=len(file_bytes))

        # Guard: reject oversized files
        max_bytes = settings.max_file_size_mb * 1024 * 1024
        if len(file_bytes) > max_bytes:
            raise RuntimeError(
                f"File size {len(file_bytes) / 1024 / 1024:.1f}MB exceeds limit of {settings.max_file_size_mb}MB"
            )

        # Guard: reject files that exceed page limit (before burning GPU on OCR)
        if mime_type == "application/pdf":
            import fitz
            with fitz.open(stream=file_bytes, filetype="pdf") as pdf_doc:
                page_count = len(pdf_doc)
            if page_count > settings.max_pages_per_document:
                raise RuntimeError(
                    f"Document has {page_count} pages, exceeds limit of {settings.max_pages_per_document}"
                )
            slogger.info("pipeline_page_count", document_id=document_id, pages=page_count)

        await _update_progress(10, "Text extraction")

        # ── Layer 1: Ingestion ─────────────────────────────────
        layer_start = time.monotonic()

        ingestion_out = await task_ingestion(file_bytes, mime_type)

        layer_time = int((time.monotonic() - layer_start) * 1000)
        pipeline_result.layer_statuses.append(LayerStatus(
            name="ingestion", status="needs_ocr", duration_ms=layer_time,
        ))
        layer_outputs["ingestion"] = {
            "needs_ocr": True, "text_length": 0, "text_preview": None,
        }
        await _update_progress(10, "Ingestion complete")

        # ── Layer 2: Dual OCR ──────────────────────────────────
        await _update_progress(15, "Running dual OCR")
        layer_start = time.monotonic()

        ocr_out = await task_ocr(file_bytes, mime_type, user_id=user_id)
        ocr_result = ocr_out["ocr_result"]

        pipeline_result.input_method = "ocr"
        pipeline_result.ocr_method = ocr_out["method"]

        layer_time = int((time.monotonic() - layer_start) * 1000)
        pipeline_result.layer_statuses.append(LayerStatus(
            name="ocr", status="completed", duration_ms=layer_time,
            details={"method": ocr_out["method"], "model": ocr_out["model"], "num_pages": ocr_out["num_pages"]},
        ))
        layer_outputs["ocr"] = {
            "method": ocr_out["method"], "model": ocr_out["model"],
            "num_pages": ocr_out["num_pages"], "text_length": len(ocr_out["text"]),
            "text_preview": ocr_out["text"][:1000],
        }
        await _update_progress(30, "OCR complete")

        extracted_text = clean_text(ocr_result.text) if ocr_result else ""
        pipeline_result.extracted_text = extracted_text
        pipeline_result.page_count = ocr_result.num_pages if ocr_result else 1

        await _update_progress(30, "Extracting entities")

        # ── Preprocess (regex metadata) ────────────────────────
        preprocess = preprocess_full(extracted_text)
        document_date = preprocess.suggested_date or doc.get("document_date")

        # ── Layer 3: Extraction ────────────────────────────────
        layer_start = time.monotonic()

        extraction_result = await task_extraction(
            extracted_text=extracted_text,
            ocr_result=ocr_result,
            document_date=document_date,
            preprocess_result=preprocess,
            llm=llm,
            user_id=user_id,
        )

        layer_time = int((time.monotonic() - layer_start) * 1000)
        total_entities = (
            len(extraction_result.lab_results) + len(extraction_result.medications)
            + len(extraction_result.vital_signs) + len(extraction_result.diagnoses)
        )
        pipeline_result.layer_statuses.append(LayerStatus(
            name="extraction", status="completed", duration_ms=layer_time,
            details={"total_entities": total_entities, "stage_a_model": settings.model_gemini_flash, "stage_b_model": settings.model_gemini_flash},
        ))
        layer_outputs["extraction"] = {
            "labs": [{"test_name": l.test_name, "value": l.value, "unit": l.unit, "ref_min": l.reference_min, "ref_max": l.reference_max, "is_abnormal": l.is_abnormal, "confidence": l.extraction_confidence} for l in extraction_result.lab_results],
            "medications": [{"name": m.name, "dosage": f"{m.dosage_amount} {m.dosage_unit}" if m.dosage_amount else None, "frequency": f"{m.frequency_count}x {m.frequency_unit}" if m.frequency_count else None} for m in extraction_result.medications],
            "vitals": [{"type": v.vital_type, "value": v.value_primary, "unit": v.unit} for v in extraction_result.vital_signs],
            "diagnoses": [{"name": d.name, "confidence": d.extraction_confidence} for d in extraction_result.diagnoses],
            "metadata": extraction_result.metadata.model_dump(exclude_none=True),
        }
        await _update_progress(55, "Extraction complete")

        # ── Layer 4: Canonical Mapping ─────────────────────────
        layer_start = time.monotonic()

        extraction_result, mappings = await task_canonical(
            extraction_result=extraction_result, db=db, llm=llm, user_id=user_id,
        )

        total_entities = (
            len(extraction_result.lab_results) + len(extraction_result.medications)
            + len(extraction_result.vital_signs) + len(extraction_result.diagnoses)
        )

        layer_time = int((time.monotonic() - layer_start) * 1000)
        pipeline_result.layer_statuses.append(LayerStatus(
            name="canonical", status="completed", duration_ms=layer_time,
            details={"mapped": len(mappings), "unmapped": total_entities - len(mappings)},
        ))
        layer_outputs["canonical"] = {"mappings": mappings}
        await _update_progress(70, "Canonical mapping complete")

        # ── Layer 4b: Targeted Vision ──────────────────────────
        layer_start = time.monotonic()

        extraction_result, targeted_stats = await task_targeted_vision(
            extraction_result=extraction_result,
            file_bytes=file_bytes,
            mime_type=mime_type,
            db=db,
            llm=llm,
            user_id=user_id,
        )

        layer_time = int((time.monotonic() - layer_start) * 1000)
        pipeline_result.layer_statuses.append(LayerStatus(
            name="targeted_vision",
            status="completed" if not targeted_stats.get("skipped") else "skipped",
            duration_ms=layer_time,
            details=targeted_stats,
        ))
        layer_outputs["targeted_vision"] = targeted_stats
        await _update_progress(78, "Targeted vision complete")

        # ── Layer 5: Normalization ─────────────────────────────
        layer_start = time.monotonic()

        extraction_result, norm_changes = await task_normalization(
            extraction_result=extraction_result, db=db, llm=llm, user_id=user_id,
        )

        layer_time = int((time.monotonic() - layer_start) * 1000)
        pipeline_result.layer_statuses.append(LayerStatus(
            name="normalization", status="completed", duration_ms=layer_time,
            details={"normalized_count": len(norm_changes)},
        ))
        layer_outputs["normalization"] = {"changes": norm_changes}
        await _update_progress(85, "Normalization complete")

        # ── Save to DB ─────────────────────────────────────────
        pipeline_result.extraction = extraction_result
        pipeline_result.total_entities = total_entities
        pipeline_result.lab_count = len(extraction_result.lab_results)
        pipeline_result.medication_count = len(extraction_result.medications)
        pipeline_result.vital_count = len(extraction_result.vital_signs)
        pipeline_result.diagnosis_count = len(extraction_result.diagnoses)
        pipeline_result.needs_review_count = sum(
            1 for lab in extraction_result.lab_results if lab.needs_review
        ) + sum(
            1 for med in extraction_result.medications if med.needs_review
        ) + sum(
            1 for diag in extraction_result.diagnoses if diag.needs_review
        )
        pipeline_result.document_type = extraction_result.metadata.document_type or "Unknown"

        # Date fallback
        doc_date = extraction_result.metadata.document_date or document_date
        date_found = doc_date is not None
        if not doc_date:
            doc_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        for lab in extraction_result.lab_results:
            if not lab.test_date:
                lab.test_date = doc_date
        for v in extraction_result.vital_signs:
            if not v.measurement_date:
                v.measurement_date = doc_date
        for d in extraction_result.diagnoses:
            if not d.diagnosis_date:
                d.diagnosis_date = doc_date
        for m in extraction_result.medications:
            if not m.start_date:
                m.start_date = doc_date
            if not m.frequency_unit and m.notes:
                notes_lower = m.notes.lower().strip()
                if notes_lower in (
                    "as needed", "as-needed", "prn", "when needed",
                    "use as needed", "take as needed",
                    "عند الحاجة", "عند اللزوم",
                ):
                    m.frequency_unit = "as_needed"
                    m.frequency_count = None
                    m.notes = None

        extraction_data = _build_extraction_data(extraction_result, extracted_text, preprocess, date_found)

        save_result = await db.save_extraction_results(
            document_id=document_id,
            profile_id=profile_id,
            extraction_data=extraction_data,
            llm_provider="gemini",
        )

        if not save_result:
            slogger.error("pipeline_save_failed", document_id=document_id)

        duplicates: dict = {}
        if isinstance(save_result, dict):
            duplicates = save_result.get("duplicates", {})
            pipeline_result.lab_count = len(save_result.get("lab_result_ids", []))
            pipeline_result.medication_count = len(save_result.get("medication_ids", []))
            pipeline_result.vital_count = len(save_result.get("vital_sign_ids", []))
            pipeline_result.diagnosis_count = len(save_result.get("diagnosis_ids", []))
            pipeline_result.total_entities = (
                pipeline_result.lab_count + pipeline_result.medication_count
                + pipeline_result.vital_count + pipeline_result.diagnosis_count
            )
            if duplicates.get("total", 0) > 0:
                slogger.info("pipeline_duplicates_skipped", document_id=document_id, duplicates=duplicates)

        # Deduct credits — blocking: fail the pipeline if credits can't be deducted
        try:
            success = await db.deduct_credits(
                user_id=user_id,
                credits=settings.ai_credits_per_extraction,
                operation="extraction",
                reference_type="document",
                reference_id=document_id,
            )
            if not success:
                raise ValueError("Insufficient AI credits")
        except Exception as e:
            slogger.error("pipeline_credit_deduction_failed", error=str(e))
            raise

        await _update_progress(90, "Generating embeddings")

        # ── Layer 6: Embeddings ────────────────────────────────
        layer_start = time.monotonic()

        try:
            embed_count = await task_embedding(
                document_id=document_id,
                profile_id=profile_id,
                extracted_text=extracted_text,
                extraction_result=extraction_result,
                db=db,
                document_title=extraction_result.metadata.title or doc.get("title"),
                document_date=document_date,
                user_id=user_id,
            )
        except Exception as e:
            slogger.warning("pipeline_embedding_failed", error=str(e))
            embed_count = 0

        layer_time = int((time.monotonic() - layer_start) * 1000)
        pipeline_result.layer_statuses.append(LayerStatus(
            name="embedding", status="completed", duration_ms=layer_time,
            details={"count": embed_count},
        ))
        layer_outputs["embedding"] = {"count": embed_count}

        # ── Complete ───────────────────────────────────────────
        await _update_progress(100, "Complete")

        if job_id:
            await db.update_processing_job(job_id, {
                "status": "completed",
                "progress_percent": 100,
                "completed_at": datetime.now(timezone.utc).isoformat(),
                "result": {
                    "lab_results": pipeline_result.lab_count,
                    "medications": pipeline_result.medication_count,
                    "vital_signs": pipeline_result.vital_count,
                    "diagnoses": pipeline_result.diagnosis_count,
                    "total_entities": pipeline_result.total_entities,
                    "needs_review": pipeline_result.needs_review_count,
                    "embeddings": embed_count,
                    "input_method": pipeline_result.input_method,
                    "ocr_method": pipeline_result.ocr_method,
                    "duplicates": duplicates if duplicates.get("total", 0) > 0 else None,
                    "layer_statuses": [ls.model_dump() for ls in pipeline_result.layer_statuses],
                    "layer_outputs": layer_outputs,
                },
            })

        # Mark document as completed
        try:
            await db.update_document(document_id, {"processing_status": "completed"})
        except Exception as e:
            slogger.warning("mark_completed_failed", document_id=document_id, error=str(e))

        # Notify user
        try:
            if user_id:
                doc_title = extraction_result.metadata.title or doc.get("title") or "Document"
                parts: list[str] = []
                if pipeline_result.lab_count:
                    parts.append(f"{pipeline_result.lab_count} lab results")
                if pipeline_result.medication_count:
                    parts.append(f"{pipeline_result.medication_count} medications")
                if pipeline_result.vital_count:
                    parts.append(f"{pipeline_result.vital_count} vital signs")
                if pipeline_result.diagnosis_count:
                    parts.append(f"{pipeline_result.diagnosis_count} diagnoses")

                review_suffix = ""
                if pipeline_result.needs_review_count > 0:
                    review_suffix = f" {pipeline_result.needs_review_count} results need review."

                dup_total = duplicates.get("total", 0)
                if parts:
                    dup_suffix = f" ({dup_total} duplicates skipped)" if dup_total > 0 else ""
                    message = f'"{doc_title}" — {", ".join(parts)}.{review_suffix}{dup_suffix}'
                elif dup_total > 0:
                    message = f'"{doc_title}" — all {dup_total} entities were duplicates of existing records.'
                else:
                    message = f'"{doc_title}" has been processed.'

                priority = "high" if pipeline_result.needs_review_count > 0 else "normal"
                await db.create_notification(
                    user_id=user_id,
                    notification_type="ai",
                    title="Document processed",
                    message=message,
                    reference_type="document",
                    reference_id=document_id,
                    priority=priority,
                )
        except Exception as e:
            slogger.warning("pipeline_notification_failed", error=str(e))

        slogger.info(
            "pipeline_complete",
            document_id=document_id,
            total_entities=pipeline_result.total_entities,
            input_method=pipeline_result.input_method,
        )

        return pipeline_result

    except Exception as e:
        slogger.error("pipeline_failed", document_id=document_id, error=str(e))

        try:
            await db.update_document(document_id, {"processing_status": "failed"})
        except Exception as e2:
            slogger.warning("mark_failed_failed", document_id=document_id, error=str(e2))

        if job_id:
            try:
                pipeline_result.layer_statuses.append(LayerStatus(
                    name="failed", status="failed", duration_ms=0, error=str(e)[:500],
                ))
                await db.update_processing_job(job_id, {
                    "status": "failed",
                    "completed_at": datetime.now(timezone.utc).isoformat(),
                    "error": str(e)[:500],
                    "result": {
                        "layer_statuses": [ls.model_dump() for ls in pipeline_result.layer_statuses],
                        "layer_outputs": layer_outputs,
                    },
                })
            except Exception as e2:
                slogger.warning("job_status_update_failed", job_id=job_id, error=str(e2))

        # Notify user of failure
        try:
            if user_id:
                doc_title = doc.get("title") if doc else None
                fail_msg = f'Failed to process "{doc_title}".' if doc_title else "Failed to process your document."
                await db.create_notification(
                    user_id=user_id,
                    notification_type="ai",
                    title="Processing failed",
                    message=fail_msg,
                    reference_type="document",
                    reference_id=document_id,
                    priority="high",
                )
        except Exception as e2:
            slogger.warning("failure_notification_failed", document_id=document_id, error=str(e2))

        raise
