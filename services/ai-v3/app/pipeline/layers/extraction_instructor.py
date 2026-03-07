"""Stage B: Instructor Pydantic structuring.

Takes raw LLM output and validates/structures it into typed Pydantic models.
Also serves as fallback when LangExtract fails (runs directly on raw text).
"""

import structlog

from app.models.extraction import (
    DiagnosisEntity,
    ExtractionResult,
    LabResultEntity,
    MedicationEntity,
    MetadataEntity,
    VitalSignEntity,
)
from app.prompts.extraction import build_extraction_messages
from app.services.llm_client import MultiLLMClient, _extract_json

logger = structlog.get_logger()


async def run_instructor(
    text: str,
    llm: MultiLLMClient,
    document_date: str | None = None,
    user_id: str | None = None,
) -> ExtractionResult:
    """Stage B: Run structured extraction with Pydantic validation.

    This is also the fallback when LangExtract fails.
    """
    messages = build_extraction_messages(text)

    raw_content = await llm.chat_completion(
        messages=messages,
        provider="gemini",
        max_tokens=8000,
        temperature=0.1,
        user=user_id,
    )

    if not raw_content:
        logger.warning("instructor_empty_response")
        return ExtractionResult()

    parsed = _extract_json(raw_content)
    if not parsed or not isinstance(parsed, dict):
        logger.warning("instructor_json_parse_failed", content=raw_content[:200])
        return ExtractionResult()

    result = ExtractionResult()

    # Parse lab results
    for item in parsed.get("lab_results", []):
        try:
            result.lab_results.append(_parse_lab(item, document_date))
        except Exception as e:
            logger.warning("instructor_lab_parse_error", error=str(e))

    # Parse medications
    for item in parsed.get("medications", []):
        try:
            result.medications.append(_parse_medication(item))
        except Exception as e:
            logger.warning("instructor_med_parse_error", error=str(e))

    # Parse vital signs (splits compound vitals like BP into separate rows)
    for item in parsed.get("vital_signs", []):
        try:
            result.vital_signs.extend(_parse_vital(item, document_date))
        except Exception as e:
            logger.warning("instructor_vital_parse_error", error=str(e))

    # Parse diagnoses
    for item in parsed.get("diagnoses", []):
        try:
            result.diagnoses.append(_parse_diagnosis(item))
        except Exception as e:
            logger.warning("instructor_diag_parse_error", error=str(e))

    # Parse metadata
    meta = parsed.get("metadata", {})
    if isinstance(meta, dict):
        result.metadata = MetadataEntity(
            title=meta.get("title"),
            document_date=meta.get("document_date"),
            hospital_name=meta.get("hospital_name"),
            doctor_name=meta.get("doctor_name"),
            document_type=meta.get("document_type"),
            ai_notes=meta.get("ai_notes"),
        )

    logger.info(
        "instructor_complete",
        labs=len(result.lab_results),
        meds=len(result.medications),
        vitals=len(result.vital_signs),
        diagnoses=len(result.diagnoses),
    )

    return result


def _parse_lab(item: dict, document_date: str | None) -> LabResultEntity:
    value = item.get("value")
    if isinstance(value, str):
        try:
            value = float(value)
        except (ValueError, TypeError):
            value = None

    ref_min = _safe_float(item.get("reference_min"))
    ref_max = _safe_float(item.get("reference_max"))
    ref_min, ref_max = _fix_ref_range(ref_min, ref_max)

    return LabResultEntity(
        test_name=item.get("test_name", item.get("name", "")),
        value=value,
        raw_value_text=item.get("raw_value_text", str(value) if value is not None else None),
        unit=item.get("unit"),
        reference_min=ref_min,
        reference_max=ref_max,
        is_abnormal=item.get("is_abnormal", False),
        test_date=item.get("test_date", document_date),
        extraction_confidence=item.get("confidence", item.get("extraction_confidence", 0.5)),
        source_text=item.get("source_text", ""),
        notes=item.get("notes"),
        ai_notes=item.get("ai_notes"),
    )


def _parse_medication(item: dict) -> MedicationEntity:
    return MedicationEntity(
        name=item.get("name", ""),
        dosage_amount=_safe_float(item.get("dosage_amount")),
        dosage_unit=item.get("dosage_unit"),
        frequency_count=_safe_int(item.get("frequency_count")),
        frequency_unit=item.get("frequency_unit"),
        source_text=item.get("source_text", ""),
        notes=item.get("notes"),
        ai_notes=item.get("ai_notes"),
    )


def _parse_vital(item: dict, document_date: str | None) -> list[VitalSignEntity]:
    """Parse a vital sign. Splits compound vitals (BP) into separate rows."""
    vital_type = item.get("vital_type", "")
    value_primary = _safe_float(item.get("value_primary"))
    value_secondary = _safe_float(item.get("value_secondary"))
    unit = item.get("unit")
    date = item.get("measurement_date", document_date)
    source = item.get("source_text", "")

    ai_notes = item.get("ai_notes")

    if vital_type == "blood_pressure" and value_primary is not None and value_secondary is not None:
        return [
            VitalSignEntity(vital_type="systolic_blood_pressure", value_primary=value_primary, unit=unit, measurement_date=date, source_text=source, ai_notes=ai_notes),
            VitalSignEntity(vital_type="diastolic_blood_pressure", value_primary=value_secondary, unit=unit, measurement_date=date, source_text=source, ai_notes=ai_notes),
        ]

    return [VitalSignEntity(vital_type=vital_type, value_primary=value_primary, unit=unit, measurement_date=date, source_text=source, ai_notes=ai_notes)]


def _parse_diagnosis(item: dict) -> DiagnosisEntity:
    return DiagnosisEntity(
        name=item.get("name", ""),
        diagnosis_code=item.get("diagnosis_code"),
        code_system=item.get("code_system", "ICD-10"),
        diagnosis_date=item.get("diagnosis_date"),
        extraction_confidence=item.get("confidence", item.get("extraction_confidence", 0.5)),
        source_text=item.get("source_text", ""),
        ai_notes=item.get("ai_notes"),
    )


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
    """Fix reference ranges where dashes were misread as negative signs."""
    if ref_min is not None and ref_min < 0 and ref_max is None:
        return None, abs(ref_min)
    if ref_max is not None and ref_max < 0 and ref_min is None:
        return None, abs(ref_max)
    return ref_min, ref_max


def _safe_int(v) -> int | None:
    if v is None:
        return None
    try:
        return int(v)
    except (ValueError, TypeError):
        return None
