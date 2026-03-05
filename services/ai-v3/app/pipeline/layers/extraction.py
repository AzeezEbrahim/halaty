"""Layer 3: Extraction orchestrator — LangExtract (A) -> grounding -> Instructor (B).

Runs Stage A first. If it fails or returns 0 entities, falls back to Stage B directly.
"""

from collections.abc import Callable
from typing import TypeVar

import structlog

from app.models.extraction import ExtractionResult
from app.models.ocr import MergedOCRResult
from app.pipeline.layers.extraction_instructor import run_instructor
from app.pipeline.layers.extraction_langextract import run_langextract
from app.services.llm_client import MultiLLMClient

T = TypeVar("T")

logger = structlog.get_logger()

MAX_RETRIES = 2


async def run_extraction(
    text: str,
    ocr_result: MergedOCRResult | None,
    llm: MultiLLMClient,
    document_date: str | None = None,
    user_id: str | None = None,
) -> ExtractionResult:
    """Layer 3: Two-stage extraction with fallback.

    1. Try LangExtract (Stage A) — extracts entities with grounding
    2. If Stage A succeeds, use Instructor (Stage B) to structure the full document
    3. Merge: prefer Stage A entities (have grounding), fill gaps from Stage B
    4. If Stage A fails, fall back to Stage B directly on raw text
    """
    result = ExtractionResult()

    # Stage A: LangExtract
    stage_a_success = False
    for attempt in range(MAX_RETRIES):
        try:
            labs, meds, vitals, diags, sources = await run_langextract(
                text=text,
                ocr_result=ocr_result,
                llm=llm,
                document_date=document_date,
                user_id=user_id,
            )

            total_a = len(labs) + len(meds) + len(vitals) + len(diags)
            if total_a > 0:
                result.lab_results = labs
                result.medications = meds
                result.vital_signs = vitals
                result.diagnoses = diags
                result.extraction_sources = sources
                stage_a_success = True
                logger.info("extraction_stage_a_success", total_entities=total_a, attempt=attempt + 1)
                break
            else:
                logger.warning("extraction_stage_a_empty", attempt=attempt + 1)

        except Exception as e:
            logger.warning("extraction_stage_a_failed", attempt=attempt + 1, error=str(e))

    # Stage B: Instructor (structured extraction)
    # Always run to get metadata; merge entities if Stage A failed
    stage_b_result = None
    for attempt in range(MAX_RETRIES):
        try:
            stage_b_result = await run_instructor(
                text=text,
                llm=llm,
                document_date=document_date,
                user_id=user_id,
            )
            total_b = (
                len(stage_b_result.lab_results)
                + len(stage_b_result.medications)
                + len(stage_b_result.vital_signs)
                + len(stage_b_result.diagnoses)
            )
            logger.info("extraction_stage_b_success", total_entities=total_b, attempt=attempt + 1)
            break
        except Exception as e:
            logger.warning("extraction_stage_b_failed", attempt=attempt + 1, error=str(e))

    # Merge strategy
    if stage_a_success and stage_b_result:
        # Use Stage A entities (have grounding), take metadata from Stage B
        result.metadata = stage_b_result.metadata

        # Fill gaps: add Stage B entities not found in Stage A
        _merge_missing_labs(result, stage_b_result)
        _merge_missing_medications(result, stage_b_result)
        _merge_missing_vitals(result, stage_b_result)
        _merge_missing_diagnoses(result, stage_b_result)

    elif not stage_a_success and stage_b_result:
        # Stage A failed — use Stage B entirely (lose grounding)
        result = stage_b_result
        logger.info("extraction_using_stage_b_only")

    elif not stage_a_success and not stage_b_result:
        logger.error("extraction_both_stages_failed")

    # Deduplicate within each entity list (LLM often extracts the same
    # finding multiple times when it appears in different sections of the
    # report, e.g. "flow-limiting stenosis" once per vessel).
    before = (
        len(result.lab_results)
        + len(result.medications)
        + len(result.vital_signs)
        + len(result.diagnoses)
    )
    result.lab_results = _dedup_by(result.lab_results, lambda r: r.test_name.lower())
    result.medications = _dedup_by(result.medications, lambda m: m.name.lower())
    result.vital_signs = _dedup_by(result.vital_signs, lambda v: v.vital_type.lower())
    result.diagnoses = _dedup_by(result.diagnoses, lambda d: d.name.lower())

    total = (
        len(result.lab_results)
        + len(result.medications)
        + len(result.vital_signs)
        + len(result.diagnoses)
    )
    removed = before - total
    if removed:
        logger.info("extraction_dedup", removed=removed, remaining=total)
    logger.info("extraction_complete", total_entities=total)

    return result


def _merge_missing_labs(result: ExtractionResult, stage_b: ExtractionResult) -> None:
    """Add lab results from Stage B that aren't in Stage A (by test_name)."""
    existing = {r.test_name.lower() for r in result.lab_results}
    for lab in stage_b.lab_results:
        if lab.test_name.lower() not in existing:
            result.lab_results.append(lab)


def _merge_missing_medications(result: ExtractionResult, stage_b: ExtractionResult) -> None:
    existing = {m.name.lower() for m in result.medications}
    for med in stage_b.medications:
        if med.name.lower() not in existing:
            result.medications.append(med)


def _merge_missing_vitals(result: ExtractionResult, stage_b: ExtractionResult) -> None:
    existing = {v.vital_type.lower() for v in result.vital_signs}
    for vital in stage_b.vital_signs:
        if vital.vital_type.lower() not in existing:
            result.vital_signs.append(vital)


def _merge_missing_diagnoses(result: ExtractionResult, stage_b: ExtractionResult) -> None:
    existing = {d.name.lower() for d in result.diagnoses}
    for diag in stage_b.diagnoses:
        if diag.name.lower() not in existing:
            result.diagnoses.append(diag)


def _dedup_by(items: list[T], key_fn: Callable[[T], str]) -> list[T]:
    """Remove duplicates from a list, keeping the first occurrence."""
    seen: set[str] = set()
    result: list[T] = []
    for item in items:
        k = key_fn(item)
        if k not in seen:
            seen.add(k)
            result.append(item)
    return result
