"""Stage A: LangExtract entity extraction + grounding.

Uses LLM to extract raw entities with char offsets, then maps offsets
to PaddleOCR bounding boxes for source grounding.
"""

import json

import structlog

from app.config import settings
from app.extraction_examples.few_shot_examples import FEW_SHOT_EXAMPLES
from app.models.extraction import (
    DiagnosisEntity,
    ExtractionSourceEntity,
    LabResultEntity,
    MedicationEntity,
    VitalSignEntity,
)
from app.models.ocr import MergedOCRResult
from app.prompts.extraction import build_langextract_messages
from app.services.llm_client import MultiLLMClient, _extract_json
from app.utils.grounding import build_char_offset_map, find_bboxes_for_text, get_row_text

logger = structlog.get_logger()


async def run_langextract(
    text: str,
    ocr_result: MergedOCRResult | None,
    llm: MultiLLMClient,
    document_date: str | None = None,
    user_id: str | None = None,
) -> tuple[
    list[LabResultEntity],
    list[MedicationEntity],
    list[VitalSignEntity],
    list[DiagnosisEntity],
    list[ExtractionSourceEntity],
]:
    """Stage A: Extract entities using LLM with few-shot examples.

    Returns (lab_results, medications, vital_signs, diagnoses, extraction_sources).
    """
    lab_results: list[LabResultEntity] = []
    medications: list[MedicationEntity] = []
    vital_signs: list[VitalSignEntity] = []
    diagnoses: list[DiagnosisEntity] = []
    sources: list[ExtractionSourceEntity] = []

    # Build offset map for grounding (if PaddleOCR boxes available)
    # paddle_text is PaddleOCR's own concatenated text — we must search against
    # it (not GLM text) for correct bbox lookups in dual mode.
    offset_map = None
    paddle_text = None
    if ocr_result and ocr_result.paddle_pages:
        offset_map, paddle_text = build_char_offset_map(ocr_result.paddle_pages)

    # Run LangExtract with few-shot examples
    messages = build_langextract_messages(text, FEW_SHOT_EXAMPLES)

    raw_content = await llm.chat_completion(
        messages=messages,
        provider="gemini",
        max_tokens=8000,
        temperature=0.1,
        user=user_id,
    )

    if not raw_content:
        logger.warning("langextract_empty_response")
        return lab_results, medications, vital_signs, diagnoses, sources

    # Parse response
    parsed = _extract_json(raw_content)
    if not parsed:
        logger.warning("langextract_json_parse_failed", content=raw_content[:200])
        return lab_results, medications, vital_signs, diagnoses, sources

    entities = parsed if isinstance(parsed, list) else parsed.get("entities", [])

    for entity in entities:
        if not isinstance(entity, dict):
            continue

        entity_type = entity.get("entity_type", "")
        source_text = entity.get("source_text", "")

        # Extract entity name for bbox grounding — names are more unique than full source_text
        entity_name = entity.get("name", entity.get("test_name", entity.get("vital_type", "")))
        # Extract entity value for bbox disambiguation (e.g., "14.8" helps pick the right "LYMPH" row)
        entity_value = entity.get("raw_value_text") or entity.get("value")
        entity_value_str = str(entity_value) if entity_value is not None else None

        # Build grounding source — use entity name for bbox lookup, source_text for raw_text
        source_entry = _build_source(entity, source_text, text, offset_map, paddle_text, entity_name, entity_value_str)

        try:
            if entity_type == "lab_result":
                lab = _parse_lab_result(entity, document_date)
                # Capture PaddleOCR row text for unit fallback in normalization
                if offset_map and source_entry and source_entry.bounding_box:
                    from app.models.common import BoundingBox as BB
                    ref_bbox = BB(**source_entry.bounding_box)
                    lab.paddle_row_text = get_row_text([ref_bbox], offset_map)
                lab_results.append(lab)
                if source_entry:
                    source_entry.entity_type = "lab_result"
                    source_entry.entity_table = "lab_results"
                    source_entry.entity_index = len(lab_results) - 1
                    sources.append(source_entry)

            elif entity_type == "medication":
                med = _parse_medication(entity)
                medications.append(med)
                if source_entry:
                    source_entry.entity_type = "medication"
                    source_entry.entity_table = "medications"
                    source_entry.entity_index = len(medications) - 1
                    sources.append(source_entry)

            elif entity_type == "vital_sign":
                parsed_vitals = _parse_vital_sign(entity, document_date)
                for v in parsed_vitals:
                    vital_signs.append(v)
                    if source_entry:
                        # Clone source for each split vital
                        src = source_entry.model_copy()
                        src.entity_type = "vital_sign"
                        src.entity_table = "vital_signs"
                        src.entity_index = len(vital_signs) - 1
                        sources.append(src)

            elif entity_type == "diagnosis":
                diag = _parse_diagnosis(entity)
                diagnoses.append(diag)
                if source_entry:
                    source_entry.entity_type = "diagnosis"
                    source_entry.entity_table = "diagnoses"
                    source_entry.entity_index = len(diagnoses) - 1
                    sources.append(source_entry)

        except Exception as e:
            logger.warning("langextract_entity_parse_error", entity_type=entity_type, error=str(e))

    logger.info(
        "langextract_complete",
        labs=len(lab_results),
        meds=len(medications),
        vitals=len(vital_signs),
        diagnoses=len(diagnoses),
    )

    return lab_results, medications, vital_signs, diagnoses, sources


def _parse_lab_result(entity: dict, document_date: str | None) -> LabResultEntity:
    value = entity.get("value")
    if isinstance(value, str):
        try:
            value = float(value)
        except (ValueError, TypeError):
            value = None

    ref_min = _safe_float(entity.get("reference_min"))
    ref_max = _safe_float(entity.get("reference_max"))
    ref_min, ref_max = _fix_ref_range(ref_min, ref_max)

    return LabResultEntity(
        test_name=entity.get("name", entity.get("test_name", "")),
        value=value,
        raw_value_text=entity.get("raw_value_text", str(value) if value is not None else None),
        unit=entity.get("unit"),
        reference_min=ref_min,
        reference_max=ref_max,
        is_abnormal=entity.get("is_abnormal", False),
        test_date=entity.get("test_date", document_date),
        extraction_confidence=entity.get("confidence", 0.5),
        source_text=entity.get("source_text", ""),
        notes=entity.get("notes"),
        ai_notes=entity.get("ai_notes"),
    )


def _parse_medication(entity: dict) -> MedicationEntity:
    return MedicationEntity(
        name=entity.get("name", ""),
        dosage_amount=_safe_float(entity.get("dosage_amount")),
        dosage_unit=entity.get("dosage_unit"),
        frequency_count=_safe_int(entity.get("frequency_count")),
        frequency_unit=entity.get("frequency_unit"),
        source_text=entity.get("source_text", ""),
        notes=entity.get("notes"),
        ai_notes=entity.get("ai_notes"),
    )


def _parse_vital_sign(entity: dict, document_date: str | None) -> list[VitalSignEntity]:
    """Parse a vital sign entity. Splits compound vitals (BP) into separate rows."""
    vital_type = entity.get("vital_type", "")
    value_primary = _safe_float(entity.get("value_primary", entity.get("value")))
    value_secondary = _safe_float(entity.get("value_secondary"))
    unit = entity.get("unit")
    date = entity.get("measurement_date", document_date)
    source = entity.get("source_text", "")

    ai_notes = entity.get("ai_notes")

    # If LLM still outputs "blood_pressure" with both values, split it
    if vital_type == "blood_pressure" and value_primary is not None and value_secondary is not None:
        return [
            VitalSignEntity(vital_type="systolic_blood_pressure", value_primary=value_primary, unit=unit, measurement_date=date, source_text=source, ai_notes=ai_notes),
            VitalSignEntity(vital_type="diastolic_blood_pressure", value_primary=value_secondary, unit=unit, measurement_date=date, source_text=source, ai_notes=ai_notes),
        ]

    return [VitalSignEntity(vital_type=vital_type, value_primary=value_primary, unit=unit, measurement_date=date, source_text=source, ai_notes=ai_notes)]


def _parse_diagnosis(entity: dict) -> DiagnosisEntity:
    return DiagnosisEntity(
        name=entity.get("name", ""),
        diagnosis_date=entity.get("diagnosis_date"),
        extraction_confidence=entity.get("confidence", 0.5),
        source_text=entity.get("source_text", ""),
        ai_notes=entity.get("ai_notes"),
    )


def _build_source(
    entity: dict,
    source_text: str,
    full_text: str,
    offset_map: list | None,
    paddle_text: str | None = None,
    entity_name: str | None = None,
    entity_value: str | None = None,
) -> ExtractionSourceEntity | None:
    """Build a source entry with grounding information.

    In dual mode, paddle_text is PaddleOCR's concatenated text (matches the offset_map).
    We search entity_name against paddle_text for bbox lookup (more accurate than
    full source_text since names are unique per row while values/numbers may repeat).
    entity_value disambiguates when the name appears multiple times (e.g., "LYMPH"
    as section header vs "LYMPH" as test name — the value picks the correct row).
    """
    if not source_text:
        return None

    source = ExtractionSourceEntity(
        raw_text=source_text,
        confidence=entity.get("confidence", 0.5),
    )

    # Try to find bounding box via PaddleOCR offset map
    # Prefer entity_name (more unique per row), fall back to source_text
    if offset_map:
        search_in = paddle_text if paddle_text else full_text
        bboxes = None
        # 1. Try entity name first (e.g., "Hemoglobin", "Metformin")
        if entity_name:
            bboxes = find_bboxes_for_text(entity_name, search_in, offset_map, entity_value)
        # 2. Fall back to source_text if name didn't match (e.g., vitals where
        #    name is "systolic_blood_pressure" but doc says "BP: 140/90")
        if not bboxes and source_text:
            bboxes = find_bboxes_for_text(source_text, search_in, offset_map, entity_value)
        if bboxes:
            bbox = bboxes[0]
            source.source_type = "bounding_box"
            source.bounding_box = bbox.model_dump()
            source.page_number = bbox.page
            return source

    # Fallback to char interval (in the actual displayed text)
    idx = full_text.find(source_text)
    if idx >= 0:
        source.source_type = "char_interval"
        source.char_interval = {"start": idx, "end": idx + len(source_text), "text": source_text}
    else:
        # Try case-insensitive
        idx = full_text.lower().find(source_text.lower())
        if idx >= 0:
            source.source_type = "char_interval"
            source.char_interval = {"start": idx, "end": idx + len(source_text), "text": source_text}

    return source


def _safe_float(v) -> float | None:
    if v is None:
        return None
    try:
        return float(v)
    except (ValueError, TypeError):
        return None


def _fix_ref_range(
    ref_min: float | None, ref_max: float | None
) -> tuple[float | None, float | None]:
    """Fix reference ranges where dashes were misread as negative signs.

    Lab reference ranges are almost never negative. When the LLM returns
    ref_min=-X with ref_max=None, it almost always means "< X" (the em-dash
    or en-dash before the number was interpreted as a minus sign).
    """
    if ref_min is not None and ref_min < 0 and ref_max is None:
        # "—0.03" misread as -0.03 → should be max=0.03
        return None, abs(ref_min)
    if ref_max is not None and ref_max < 0 and ref_min is None:
        # Unlikely but handle: negative max with no min
        return None, abs(ref_max)
    return ref_min, ref_max


def _safe_int(v) -> int | None:
    if v is None:
        return None
    try:
        return int(v)
    except (ValueError, TypeError):
        return None
