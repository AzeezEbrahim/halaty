"""Pipeline runner — orchestrates layers 1->6 with progress tracking.

Layer 1: Ingestion      (5-10%)   — file routing, text extraction, OCR flagging
Layer 2: Dual OCR       (10-30%)  — PaddleOCR (bbox) + GLM-OCR (semantic), merge
Layer 3: Extraction     (30-55%)  — LangExtract -> grounding -> Instructor
Layer 4: Canonical Map  (55-70%)  — alias -> embedding similarity -> LLM arbitration
Layer 4b: Targeted Vision (70-78%) — per-page vision for Tier 3/unmapped labs only
Layer 5: Normalization  (78-85%)  — deterministic unit conversion (uses canonical_name)
Layer 6: Embedding      (85-95%)  — document + row + transcript level
Save + Complete         (95-100%) — save_extraction_results() + notify user
"""

import asyncio
import time
from datetime import datetime, timezone

import structlog

from app.config import settings
from app.models.pipeline import LayerStatus, PipelineResult
from app.pipeline.layers.canonical import run_canonical_mapping
from app.pipeline.layers.embedding import run_embedding
from app.pipeline.layers.extraction import run_extraction
from app.pipeline.layers.ingestion import is_image, needs_ocr, read_file
from app.pipeline.layers.normalization import run_normalization
from app.pipeline.layers.validation import run_validation
from app.pipeline.layers.ocr import run_dual_ocr
from app.pipeline.layers.targeted_vision import run_targeted_vision
from app.pipeline.prefill import clean_text, preprocess_full
from app.services.llm_client import get_llm_client
from app.services.supabase_client import SupabaseClient
from app.utils.mime import FORMAT_TO_MIME as _FORMAT_TO_MIME

logger = structlog.get_logger()


_LAYER_ORDER = ["ingestion", "ocr", "extraction", "canonical", "targeted_vision", "normalization", "embedding"]


async def run_single_layer(
    document_id: str,
    layer_name: str,
    db: SupabaseClient,
    job_id: str | None = None,
) -> PipelineResult:
    """Rerun a single pipeline layer for debugging. Does NOT chain to later layers."""
    pipeline_result = PipelineResult()
    layer_outputs: dict = {}
    llm = get_llm_client()

    # Load previous job's layer data so we only replace the rerun layer
    prev_statuses: list[dict] = []
    prev_outputs: dict = {}
    prev_job = await db.get_latest_completed_job(document_id)
    if prev_job and isinstance(prev_job.get("result"), dict):
        prev_result = prev_job["result"]
        prev_statuses = prev_result.get("layer_statuses", [])
        prev_outputs = prev_result.get("layer_outputs", {})
        # Copy non-rerun layers from previous job
        for ls in prev_statuses:
            if ls.get("name") != layer_name:
                pipeline_result.layer_statuses.append(LayerStatus(**ls))
        for key, val in prev_outputs.items():
            if key != layer_name:
                layer_outputs[key] = val

    logger.info("single_layer_start", document_id=document_id, layer=layer_name)

    try:
        doc = await db.get_document_with_owner(document_id)
        if not doc:
            raise RuntimeError(f"Document {document_id} not found")

        profile_id = doc["profile_id"]
        user_id = doc.get("user_id")
        storage_path = doc.get("file_path", "")
        file_format = storage_path.rsplit(".", 1)[-1].lower() if "." in storage_path else "pdf"
        mime_type = _FORMAT_TO_MIME.get(file_format, "application/pdf")

        if layer_name in ("ingestion", "ocr"):
            # Needs file bytes
            file_bytes = await db.download_file("documents", storage_path)

            if layer_name == "ingestion":
                layer_start = time.monotonic()
                ocr_result = None
                if not is_image(mime_type):
                    reader_result = await asyncio.to_thread(read_file, file_bytes, mime_type)
                    if reader_result and not needs_ocr(reader_result.text):
                        ocr_result = reader_result
                layer_time = int((time.monotonic() - layer_start) * 1000)
                pipeline_result.layer_statuses.append(LayerStatus(
                    name="ingestion", status="completed" if ocr_result else "needs_ocr", duration_ms=layer_time,
                ))
                layer_outputs["ingestion"] = {
                    "needs_ocr": not ocr_result,
                    "text_length": len(ocr_result.text) if ocr_result else 0,
                    "text_preview": ocr_result.text[:500] if ocr_result else None,
                }

            elif layer_name == "ocr":
                layer_start = time.monotonic()
                ocr_result = await run_dual_ocr(file_bytes, mime_type, user_id=user_id)
                layer_time = int((time.monotonic() - layer_start) * 1000)
                pipeline_result.layer_statuses.append(LayerStatus(
                    name="ocr", status="completed", duration_ms=layer_time,
                    details={"method": ocr_result.method, "model": ocr_result.model or "paddleocr", "num_pages": ocr_result.num_pages},
                ))
                layer_outputs["ocr"] = {
                    "method": ocr_result.method, "model": ocr_result.model or "paddleocr",
                    "num_pages": ocr_result.num_pages, "text_length": len(ocr_result.text),
                    "text_preview": ocr_result.text[:1000],
                }

        elif layer_name == "extraction":
            extracted_text = doc.get("extracted_text") or ""
            if not extracted_text:
                raise RuntimeError("No extracted_text in DB — run OCR first")
            preprocess = preprocess_full(extracted_text)
            document_date = preprocess.suggested_date or doc.get("document_date")

            layer_start = time.monotonic()
            extraction_result = await run_extraction(text=extracted_text, ocr_result=None, llm=llm, document_date=document_date, user_id=user_id)
            layer_time = int((time.monotonic() - layer_start) * 1000)

            total_entities = len(extraction_result.lab_results) + len(extraction_result.medications) + len(extraction_result.vital_signs) + len(extraction_result.diagnoses)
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

        elif layer_name == "normalization":
            # Reconstruct ExtractionResult from DB, run normalization
            extraction_result = await _reconstruct_extraction_from_db(db, document_id)
            pre_norm = {l.test_name: {"value": l.value, "unit": l.unit} for l in extraction_result.lab_results}

            layer_start = time.monotonic()
            extraction_result = await run_normalization(extraction_result, db=db, llm=llm, user_id=user_id)
            extraction_result = run_validation(extraction_result)
            layer_time = int((time.monotonic() - layer_start) * 1000)

            norm_changes = []
            for lab in extraction_result.lab_results:
                old = pre_norm.get(lab.test_name)
                if old and lab.normalized_value is not None:
                    norm_changes.append({"test_name": lab.test_name, "original": f"{old['value']} {old['unit']}", "normalized": f"{lab.normalized_value} {lab.canonical_unit}"})

            pipeline_result.layer_statuses.append(LayerStatus(name="normalization", status="completed", duration_ms=layer_time, details={"normalized_count": len(norm_changes)}))
            layer_outputs["normalization"] = {"changes": norm_changes}

        elif layer_name == "canonical":
            extraction_result = await _reconstruct_extraction_from_db(db, document_id)

            layer_start = time.monotonic()
            extraction_result = await run_canonical_mapping(result=extraction_result, db=db, llm=llm, user_id=user_id)
            layer_time = int((time.monotonic() - layer_start) * 1000)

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

            pipeline_result.layer_statuses.append(LayerStatus(name="canonical", status="completed", duration_ms=layer_time, details={"mapped": len(mappings)}))
            layer_outputs["canonical"] = {"mappings": mappings}

        elif layer_name == "targeted_vision":
            extraction_result = await _reconstruct_extraction_from_db(db, document_id)

            # Need file bytes for page rendering
            file_bytes = await db.download_file("documents", storage_path)

            # Also load extraction_sources for page mapping
            sources_raw = await db.query("extraction_sources", {"document_id": f"eq.{document_id}"})
            from app.models.extraction import ExtractionSourceEntity
            for src in sources_raw:
                extraction_result.extraction_sources.append(ExtractionSourceEntity(
                    entity_type=src.get("entity_type", ""),
                    entity_index=src.get("entity_index"),
                    page_number=src.get("page_number"),
                ))

            layer_start = time.monotonic()
            extraction_result, targeted_stats = await run_targeted_vision(
                extraction_result=extraction_result,
                file_bytes=file_bytes,
                mime_type=mime_type,
                llm=llm,
                user_id=user_id,
            )
            layer_time = int((time.monotonic() - layer_start) * 1000)

            pipeline_result.layer_statuses.append(LayerStatus(
                name="targeted_vision",
                status="completed" if not targeted_stats.get("skipped") else "skipped",
                duration_ms=layer_time, details=targeted_stats,
            ))
            layer_outputs["targeted_vision"] = targeted_stats

        elif layer_name == "vision_verify":
            # Legacy — replaced by targeted_vision
            pipeline_result.layer_statuses.append(LayerStatus(
                name="vision_verify", status="skipped", duration_ms=0,
                details={"reason": "Replaced by post-canonical targeted_vision"},
            ))
            layer_outputs["vision_verify"] = {}

        elif layer_name == "embedding":
            extracted_text = doc.get("extracted_text") or ""
            extraction_result = await _reconstruct_extraction_from_db(db, document_id)

            layer_start = time.monotonic()
            embed_count = await run_embedding(
                document_id=document_id, profile_id=profile_id, extracted_text=extracted_text,
                result=extraction_result, db=db, document_title=doc.get("title"), document_date=doc.get("document_date"),
                user_id=user_id,
            )
            layer_time = int((time.monotonic() - layer_start) * 1000)

            pipeline_result.layer_statuses.append(LayerStatus(name="embedding", status="completed", duration_ms=layer_time, details={"count": embed_count}))
            layer_outputs["embedding"] = {"count": embed_count}

        else:
            raise RuntimeError(f"Unknown layer: {layer_name}")

        # Save result to job — sort layer_statuses in pipeline order
        if job_id:
            ordered_statuses = sorted(
                pipeline_result.layer_statuses,
                key=lambda ls: _LAYER_ORDER.index(ls.name) if ls.name in _LAYER_ORDER else 99,
            )
            await db.update_processing_job(job_id, {
                "status": "completed",
                "progress_percent": 100,
                "completed_at": datetime.now(timezone.utc).isoformat(),
                "result": {
                    "rerun_layer": layer_name,
                    "layer_statuses": [ls.model_dump() for ls in ordered_statuses],
                    "layer_outputs": layer_outputs,
                },
            })

        logger.info("single_layer_complete", document_id=document_id, layer=layer_name)
        return pipeline_result

    except Exception as e:
        logger.error("single_layer_failed", document_id=document_id, layer=layer_name, error=str(e))
        if job_id:
            try:
                pipeline_result.layer_statuses.append(LayerStatus(name=layer_name, status="failed", duration_ms=0, error=str(e)[:500]))
                ordered_statuses = sorted(
                    pipeline_result.layer_statuses,
                    key=lambda ls: _LAYER_ORDER.index(ls.name) if ls.name in _LAYER_ORDER else 99,
                )
                await db.update_processing_job(job_id, {
                    "status": "failed",
                    "completed_at": datetime.now(timezone.utc).isoformat(),
                    "error": str(e)[:500],
                    "result": {"rerun_layer": layer_name, "layer_statuses": [ls.model_dump() for ls in ordered_statuses], "layer_outputs": layer_outputs},
                })
            except Exception as e2:
                logger.warning("rerun_job_status_update_failed", job_id=job_id, error=str(e2))
        raise


async def _reconstruct_extraction_from_db(db: SupabaseClient, document_id: str):
    """Reconstruct an ExtractionResult from saved DB entities."""
    from app.models.extraction import (
        DiagnosisEntity,
        ExtractionResult,
        LabResultEntity,
        MedicationEntity,
        VitalSignEntity,
    )

    labs_raw = await db.query("lab_results", {"document_id": f"eq.{document_id}"})
    meds_raw = await db.query("medications", {"source_document_id": f"eq.{document_id}"})
    vitals_raw = await db.query("vital_signs", {"document_id": f"eq.{document_id}"})
    diags_raw = await db.query("diagnoses", {"document_id": f"eq.{document_id}"})

    result = ExtractionResult()
    for r in labs_raw:
        result.lab_results.append(LabResultEntity(
            test_name=r["test_name"], value=r.get("value"), unit=r.get("unit"),
            reference_min=r.get("reference_min"), reference_max=r.get("reference_max"),
            original_reference_min=r.get("original_reference_min"), original_reference_max=r.get("original_reference_max"),
            is_abnormal=r.get("is_abnormal", False), is_critical=r.get("is_critical", False),
            extraction_confidence=r.get("extraction_confidence", 0.5),
            canonical_name=r.get("canonical_name"), canonical_unit=r.get("canonical_unit"),
            normalized_value=r.get("normalized_value"), mapping_method=r.get("mapping_method"),
            category=r.get("category"), needs_review=r.get("needs_review", False),
        ))
    for r in meds_raw:
        result.medications.append(MedicationEntity(
            name=r["name"], dosage_amount=r.get("dosage_amount"), dosage_unit=r.get("dosage_unit"),
            frequency_count=r.get("frequency_count"), frequency_unit=r.get("frequency_unit"),
            medication_code=r.get("medication_code"),
        ))
    for r in vitals_raw:
        result.vital_signs.append(VitalSignEntity(
            vital_type=r["vital_type"], value_primary=r.get("value_primary"),
            unit=r.get("unit"),
        ))
    for r in diags_raw:
        result.diagnoses.append(DiagnosisEntity(
            name=r["name"], diagnosis_code=r.get("diagnosis_code"), code_system=r.get("code_system"),
            extraction_confidence=r.get("extraction_confidence", 0.5),
            mapping_method=r.get("mapping_method"), needs_review=r.get("needs_review", False),
        ))
    return result


async def run_extraction_pipeline(
    document_id: str,
    db: SupabaseClient,
    job_id: str | None = None,
) -> PipelineResult:
    """Run the full 6-layer extraction pipeline."""
    pipeline_result = PipelineResult()
    layer_outputs: dict = {}  # Per-layer output snapshots for sandbox/debug
    llm = get_llm_client()

    async def _update_progress(percent: int, status_text: str = "") -> None:
        """Persist progress + all layer data collected so far."""
        if job_id:
            try:
                data: dict = {"progress_percent": percent}
                result_payload: dict = {}
                if status_text:
                    result_payload["current_layer"] = status_text
                # Always persist layer data collected so far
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
                logger.warning("progress_update_failed", error=str(e))

    try:
        # Mark document as processing
        try:
            await db.update_document(document_id, {"processing_status": "processing"})
        except Exception as e:
            logger.warning("mark_processing_failed", document_id=document_id, error=str(e))

        # ============================================================
        # Download document
        # ============================================================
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
        logger.info("pipeline_downloaded", document_id=document_id, size=len(file_bytes))

        await _update_progress(10, "Text extraction")

        # ============================================================
        # Layer 1: Ingestion
        # ============================================================
        layer_start = time.monotonic()
        ocr_result = None

        # Skip reader path — PaddleOCR on GPU is <1s/page and gives
        # accurate bboxes for all PDFs (text, scanned, or mixed).

        layer_time = int((time.monotonic() - layer_start) * 1000)
        pipeline_result.layer_statuses.append(LayerStatus(
            name="ingestion",
            status="completed" if ocr_result else "needs_ocr",
            duration_ms=layer_time,
        ))
        layer_outputs["ingestion"] = {
            "needs_ocr": not ocr_result,
            "text_length": len(ocr_result.text) if ocr_result else 0,
            "text_preview": ocr_result.text[:500] if ocr_result else None,
        }
        await _update_progress(10, "Ingestion complete")

        # ============================================================
        # Layer 2: Dual OCR (if needed)
        # ============================================================
        if not ocr_result or needs_ocr(ocr_result.text):
            await _update_progress(15, "Running dual OCR")
            layer_start = time.monotonic()

            try:
                ocr_result = await run_dual_ocr(file_bytes, mime_type, user_id=user_id)
                pipeline_result.input_method = "ocr"
                pipeline_result.ocr_method = ocr_result.method

                if not ocr_result.text:
                    raise RuntimeError("OCR produced no text")
            except Exception as e:
                logger.error("pipeline_ocr_failed", document_id=document_id, error=str(e))
                raise

            layer_time = int((time.monotonic() - layer_start) * 1000)
            pipeline_result.layer_statuses.append(LayerStatus(
                name="ocr",
                status="completed",
                duration_ms=layer_time,
                details={"method": ocr_result.method, "model": ocr_result.model or "paddleocr", "num_pages": ocr_result.num_pages},
            ))
            layer_outputs["ocr"] = {
                "method": ocr_result.method,
                "model": ocr_result.model or "paddleocr",
                "num_pages": ocr_result.num_pages,
                "text_length": len(ocr_result.text),
                "text_preview": ocr_result.text[:1000],
            }
            await _update_progress(30, "OCR complete")

        extracted_text = clean_text(ocr_result.text) if ocr_result else ""
        pipeline_result.extracted_text = extracted_text
        pipeline_result.page_count = ocr_result.num_pages if ocr_result else 1

        await _update_progress(30, "Extracting entities")

        # ============================================================
        # Preprocess (regex metadata)
        # ============================================================
        preprocess = preprocess_full(extracted_text)
        document_date = preprocess.suggested_date or doc.get("document_date")

        # ============================================================
        # Layer 3: Extraction
        # ============================================================
        layer_start = time.monotonic()

        extraction_result = await run_extraction(
            text=extracted_text,
            ocr_result=ocr_result,
            llm=llm,
            document_date=document_date,
            user_id=user_id,
        )

        # Fill metadata from regex if LLM didn't provide it
        if not extraction_result.metadata.document_date:
            extraction_result.metadata.document_date = preprocess.suggested_date
        if not extraction_result.metadata.document_type:
            extraction_result.metadata.document_type = preprocess.suggested_type
        if not extraction_result.metadata.hospital_name:
            extraction_result.metadata.hospital_name = preprocess.suggested_hospital
        if not extraction_result.metadata.doctor_name:
            extraction_result.metadata.doctor_name = preprocess.suggested_doctor

        layer_time = int((time.monotonic() - layer_start) * 1000)
        total_entities = (
            len(extraction_result.lab_results)
            + len(extraction_result.medications)
            + len(extraction_result.vital_signs)
            + len(extraction_result.diagnoses)
        )
        pipeline_result.layer_statuses.append(LayerStatus(
            name="extraction",
            status="completed",
            duration_ms=layer_time,
            details={
                "total_entities": total_entities,
                "stage_a_model": settings.model_gemini_flash,
                "stage_b_model": settings.model_gemini_flash,
            },
        ))
        # Snapshot raw extraction output (before normalization/mapping)
        layer_outputs["extraction"] = {
            "labs": [
                {"test_name": l.test_name, "value": l.value, "unit": l.unit,
                 "ref_min": l.reference_min, "ref_max": l.reference_max,
                 "is_abnormal": l.is_abnormal, "confidence": l.extraction_confidence}
                for l in extraction_result.lab_results
            ],
            "medications": [
                {"name": m.name, "dosage": f"{m.dosage_amount} {m.dosage_unit}" if m.dosage_amount else None,
                 "frequency": f"{m.frequency_count}x {m.frequency_unit}" if m.frequency_count else None}
                for m in extraction_result.medications
            ],
            "vitals": [
                {"type": v.vital_type, "value": v.value_primary, "unit": v.unit}
                for v in extraction_result.vital_signs
            ],
            "diagnoses": [
                {"name": d.name, "confidence": d.extraction_confidence}
                for d in extraction_result.diagnoses
            ],
            "metadata": extraction_result.metadata.model_dump(exclude_none=True),
        }
        await _update_progress(55, "Extraction complete")

        # ============================================================
        # Layer 4: Canonical Mapping (sets canonical_name for normalization)
        # ============================================================
        layer_start = time.monotonic()

        try:
            extraction_result = await run_canonical_mapping(
                result=extraction_result,
                db=db,
                llm=llm,
                user_id=user_id,
            )
        except Exception as e:
            logger.warning("pipeline_canonical_failed", error=str(e))

        layer_time = int((time.monotonic() - layer_start) * 1000)

        # Collect canonical mapping results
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

        pipeline_result.layer_statuses.append(LayerStatus(
            name="canonical",
            status="completed",
            duration_ms=layer_time,
            details={"mapped": len(mappings), "unmapped": total_entities - len(mappings)},
        ))
        layer_outputs["canonical"] = {"mappings": mappings}

        # Post-canonical dedup: merge entities with same canonical_name
        pre_dedup = len(extraction_result.lab_results)
        extraction_result.lab_results = _dedup_by_canonical(extraction_result.lab_results)
        canonical_dedup_removed = pre_dedup - len(extraction_result.lab_results)
        if canonical_dedup_removed:
            logger.info("post_canonical_dedup", removed=canonical_dedup_removed)
            total_entities -= canonical_dedup_removed

        await _update_progress(70, "Canonical mapping complete")

        # ============================================================
        # Layer 4b: Targeted Vision (only for Tier 3/unmapped labs)
        # ============================================================
        layer_start = time.monotonic()
        targeted_stats: dict = {"skipped": True, "reason": "no_tier3_or_unmapped"}

        tier3_or_unmapped = [lab for lab in extraction_result.lab_results
            if lab.mapping_method in ("llm", None) or (lab.needs_review and not lab.canonical_name)]

        if tier3_or_unmapped:
            try:
                extraction_result, targeted_stats = await run_targeted_vision(
                    extraction_result=extraction_result,
                    file_bytes=file_bytes,
                    mime_type=mime_type,
                    llm=llm,
                    user_id=user_id,
                )
                # Re-run canonical if vision corrected any test names
                if targeted_stats.get("names_changed", 0) > 0:
                    extraction_result = await run_canonical_mapping(
                        result=extraction_result, db=db, llm=llm, user_id=user_id,
                    )
            except Exception as e:
                logger.warning("targeted_vision_failed", error=str(e))

        layer_time = int((time.monotonic() - layer_start) * 1000)
        pipeline_result.layer_statuses.append(LayerStatus(
            name="targeted_vision",
            status="completed" if not targeted_stats.get("skipped") else "skipped",
            duration_ms=layer_time,
            details=targeted_stats,
        ))
        layer_outputs["targeted_vision"] = targeted_stats

        await _update_progress(78, "Targeted vision complete")

        # ============================================================
        # Layer 5: Normalization (uses canonical_name for reliable lookup)
        # ============================================================
        layer_start = time.monotonic()
        # Snapshot pre-normalization values for diff
        pre_norm = {l.test_name: {"value": l.value, "unit": l.unit} for l in extraction_result.lab_results}
        extraction_result = await run_normalization(extraction_result, db=db, llm=llm, user_id=user_id)

        norm_changes = []
        for lab in extraction_result.lab_results:
            old = pre_norm.get(lab.test_name)
            if old and lab.normalized_value is not None:
                norm_changes.append({
                    "test_name": lab.test_name,
                    "original": f"{old['value']} {old['unit']}",
                    "normalized": f"{lab.normalized_value} {lab.canonical_unit}",
                })

        layer_time = int((time.monotonic() - layer_start) * 1000)
        pipeline_result.layer_statuses.append(LayerStatus(
            name="normalization",
            status="completed",
            duration_ms=layer_time,
            details={"normalized_count": len(norm_changes)},
        ))
        layer_outputs["normalization"] = {
            "changes": norm_changes,
        }
        await _update_progress(82, "Normalization complete")

        # ============================================================
        # Layer 5b: Validation (flag issues in ai_notes)
        # ============================================================
        extraction_result = run_validation(extraction_result)
        await _update_progress(85, "Validation complete")

        # ============================================================
        # Save to DB
        # ============================================================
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

        # Date fallback: fill missing entity dates from document date or today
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
            # Fix "as needed" in notes → move to frequency_unit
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

        # Build extraction data for save_extraction_results RPC
        extraction_data = _build_extraction_data(extraction_result, extracted_text, preprocess, date_found)

        save_result = await db.save_extraction_results(
            document_id=document_id,
            profile_id=profile_id,
            extraction_data=extraction_data,
            llm_provider="gemini",
        )

        if not save_result:
            logger.error("pipeline_save_failed", document_id=document_id)

        # Extract duplicate info and update counts to reflect actual saved entities
        duplicates: dict = {}
        if isinstance(save_result, dict):
            duplicates = save_result.get("duplicates", {})
            pipeline_result.lab_count = len(save_result.get("lab_result_ids", []))
            pipeline_result.medication_count = len(save_result.get("medication_ids", []))
            pipeline_result.vital_count = len(save_result.get("vital_sign_ids", []))
            pipeline_result.diagnosis_count = len(save_result.get("diagnosis_ids", []))
            pipeline_result.total_entities = (
                pipeline_result.lab_count + pipeline_result.medication_count +
                pipeline_result.vital_count + pipeline_result.diagnosis_count
            )
            if duplicates.get("total", 0) > 0:
                logger.info(
                    "pipeline_duplicates_skipped",
                    document_id=document_id,
                    duplicates=duplicates,
                )

        # Deduct credits
        try:
            await db.deduct_credits(
                user_id=user_id,
                credits=settings.ai_credits_per_extraction,
                operation="extraction",
                reference_type="document",
                reference_id=document_id,
            )
        except Exception as e:
            logger.warning("pipeline_credit_deduction_failed", error=str(e))

        await _update_progress(90, "Generating embeddings")

        # ============================================================
        # Layer 6: Embeddings
        # ============================================================
        layer_start = time.monotonic()

        try:
            embed_count = await run_embedding(
                document_id=document_id,
                profile_id=profile_id,
                extracted_text=extracted_text,
                result=extraction_result,
                db=db,
                document_title=extraction_result.metadata.title or doc.get("title"),
                document_date=document_date,
                user_id=user_id,
            )
        except Exception as e:
            logger.warning("pipeline_embedding_failed", error=str(e))
            embed_count = 0

        layer_time = int((time.monotonic() - layer_start) * 1000)
        pipeline_result.layer_statuses.append(LayerStatus(
            name="embedding",
            status="completed",
            duration_ms=layer_time,
            details={"count": embed_count},
        ))
        layer_outputs["embedding"] = {"count": embed_count}

        # ============================================================
        # Complete
        # ============================================================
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
            logger.warning("mark_completed_failed", document_id=document_id, error=str(e))

        # Notify user
        try:
            if user_id:
                doc_title = extraction_result.metadata.title or doc.get("title") or "Document"

                # Build entity breakdown parts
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
            logger.warning("pipeline_notification_failed", error=str(e))

        logger.info(
            "pipeline_complete",
            document_id=document_id,
            total_entities=pipeline_result.total_entities,
            input_method=pipeline_result.input_method,
        )

        return pipeline_result

    except Exception as e:
        logger.error("pipeline_failed", document_id=document_id, error=str(e))

        # Update document status
        try:
            await db.update_document(document_id, {"processing_status": "failed"})
        except Exception as e2:
            logger.warning("mark_failed_failed", document_id=document_id, error=str(e2))

        # Update job status
        if job_id:
            try:
                # Append a failed layer status for the layer that was running
                pipeline_result.layer_statuses.append(LayerStatus(
                    name="failed",
                    status="failed",
                    duration_ms=0,
                    error=str(e)[:500],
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
                logger.warning("job_status_update_failed", job_id=job_id, error=str(e2))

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
            logger.warning("failure_notification_failed", document_id=document_id, error=str(e2))

        raise


def _dedup_by_canonical(labs: list) -> list:
    """Deduplicate lab results by canonical_name after canonical mapping.

    When Stage A and Stage B extract the same test with different raw names
    (e.g., "CHOLESTROL, TOTAL" vs "Total Cholesterol"), both map to the same
    canonical_name. This function merges them, keeping the higher-confidence one.
    """
    from app.utils.unit_converter import normalize_unit_str

    seen: dict[tuple, list] = {}  # dedup_key -> list of (index, lab)
    for i, lab in enumerate(labs):
        name = (lab.canonical_name or lab.test_name or "").lower().strip()
        unit = normalize_unit_str(lab.unit or "")
        key = (name, lab.value, unit)
        if key not in seen:
            seen[key] = []
        seen[key].append((i, lab))

    result = []
    for key, group in seen.items():
        if len(group) == 1:
            result.append(group[0][1])
        else:
            # Keep highest confidence; tie-break by grounding (has bounding_box)
            group.sort(key=lambda x: (
                x[1].extraction_confidence or 0,
                1 if x[1].source_text else 0,
            ), reverse=True)
            best = group[0][1]
            # Merge any ref ranges from other duplicates if best is missing them
            for _, other in group[1:]:
                if best.reference_min is None and other.reference_min is not None:
                    best.reference_min = other.reference_min
                if best.reference_max is None and other.reference_max is not None:
                    best.reference_max = other.reference_max
            result.append(best)

    return result


def _build_extraction_data(extraction_result, extracted_text: str, preprocess, date_found: bool = True) -> dict:
    """Build the extraction_data dict for save_extraction_results RPC."""
    # Build summary
    parts = []
    if extraction_result.lab_results:
        parts.append(f"{len(extraction_result.lab_results)} lab results")
    if extraction_result.medications:
        parts.append(f"{len(extraction_result.medications)} medications")
    if extraction_result.vital_signs:
        parts.append(f"{len(extraction_result.vital_signs)} vital signs")
    if extraction_result.diagnoses:
        parts.append(f"{len(extraction_result.diagnoses)} diagnoses")
    summary = f"Extracted {', '.join(parts)}." if parts else "No entities extracted."

    return {
        "extracted_text": extracted_text[:10000],
        "summary": summary,
        "ai_metadata": {
            "pipeline_version": "v3",
            "document_type": extraction_result.metadata.document_type,
            "language": preprocess.language,
            "date_found": date_found,
            "ai_notes": extraction_result.metadata.ai_notes,
        },
        "lab_results": [
            {
                "test_name": lab.test_name,
                "test_code": lab.test_code,
                "value": lab.value,
                "unit": lab.unit,
                "reference_min": lab.reference_min,
                "reference_max": lab.reference_max,
                "original_reference_min": lab.original_reference_min,
                "original_reference_max": lab.original_reference_max,
                "is_abnormal": lab.is_abnormal,
                "is_critical": lab.is_critical,
                "test_date": lab.test_date,
                "extraction_confidence": lab.extraction_confidence,
                "canonical_name": lab.canonical_name,
                "canonical_unit": lab.canonical_unit,
                "normalized_value": lab.normalized_value,
                "raw_value_text": lab.raw_value_text,
                "mapping_method": lab.mapping_method,
                "category": lab.category,
                "needs_review": lab.needs_review,
                "notes": lab.notes,
                "ai_notes": lab.ai_notes,
            }
            for lab in extraction_result.lab_results
        ],
        "vital_signs": [
            {
                "vital_type": v.vital_type,
                "value_primary": v.value_primary,
                "unit": v.unit,
                "measurement_date": v.measurement_date,
                "ai_notes": v.ai_notes,
            }
            for v in extraction_result.vital_signs
        ],
        "medications": [
            {
                "name": m.name,
                "dosage_amount": m.dosage_amount,
                "dosage_unit": m.dosage_unit,
                "frequency_count": m.frequency_count,
                "frequency_unit": m.frequency_unit,
                "medication_code": m.medication_code,
                "ai_suggested": m.ai_suggested,
                "user_confirmed": m.user_confirmed,
                "instructions": m.notes or "",
                "ai_notes": m.ai_notes,
                "start_date": m.start_date,
                "end_date": m.end_date,
            }
            for m in extraction_result.medications
        ],
        "diagnoses": [
            {
                "name": d.name,
                "diagnosis_code": d.diagnosis_code,
                "code_system": d.code_system,
                "diagnosis_date": d.diagnosis_date,
                "extraction_confidence": d.extraction_confidence,
                "mapping_method": d.mapping_method,
                "needs_review": d.needs_review,
                "ai_notes": d.ai_notes,
            }
            for d in extraction_result.diagnoses
        ],
        "extraction_sources": [
            {
                "entity_type": s.entity_type,
                "entity_table": s.entity_table,
                "entity_id": s.entity_id,
                "entity_index": s.entity_index,
                "source_type": s.source_type,
                "page_number": s.page_number,
                "raw_text": s.raw_text,
                "confidence": s.confidence,
                "bounding_box": s.bounding_box,
                "char_interval": s.char_interval,
            }
            for s in extraction_result.extraction_sources
        ],
    }
