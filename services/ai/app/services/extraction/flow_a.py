"""LLM direct extraction flow (Flow A) — GLM-4.7 structured output.

Uses build_extraction_prompt() → GLM chat_completion(response_format=json) → parse JSON.
No langextract, no char_intervals, no alignment_status.
"""

import json
import re

import structlog

from app.models.health_data import (
    ExtractedAllergy,
    ExtractedClinicalNote,
    ExtractedDiagnosis,
    ExtractedLabResult,
    ExtractedMedication,
    ExtractedPatientInfo,
    ExtractedProcedure,
    ExtractedVitalSign,
    HealthDataExtraction,
)
from app.prompts.extraction import build_extraction_prompt
from app.services.llm_client import get_llm_client

logger = structlog.get_logger()


async def run_llm_extraction(
    text: str,
    provider: str = "glm",
) -> HealthDataExtraction:
    """Direct LLM extraction using JSON mode.

    Args:
        text: The document text to extract from.
        provider: LLM provider to use (default: glm for GLM-4.7).

    Returns:
        HealthDataExtraction with extraction_flow="llm".
    """
    if not text or len(text.strip()) < 10:
        raise ValueError("Insufficient text for extraction")

    llm = get_llm_client()
    messages = build_extraction_prompt(text)

    response = await llm.chat_completion(
        messages=messages,
        provider=provider,
        max_tokens=8000,
        temperature=0.1,
        response_format={"type": "json_object"},
    )

    data = _parse_json_response(response)
    extraction = _build_extraction(data, text)
    extraction.extracted_text = text
    extraction.extraction_flow = "llm"
    extraction.document_type = data.get("document_type", "Unknown")
    extraction.summary = data.get("summary", "")

    logger.info(
        "llm_extraction_complete",
        lab_results=len(extraction.lab_results),
        vital_signs=len(extraction.vital_signs),
        medications=len(extraction.medications),
        diagnoses=len(extraction.diagnoses),
        allergies=len(extraction.allergies),
        procedures=len(extraction.procedures),
        clinical_notes=len(extraction.clinical_notes),
        has_patient_info=extraction.patient_info is not None,
    )

    return extraction


def _parse_json_response(response: str) -> dict:
    """Parse JSON from LLM response with regex fallback."""
    response = response.strip()
    try:
        return json.loads(response)
    except json.JSONDecodeError:
        pass

    # Regex fallback: extract first { ... last }
    match = re.search(r"\{.*\}", response, re.DOTALL)
    if match:
        try:
            return json.loads(match.group())
        except json.JSONDecodeError:
            pass

    raise ValueError(f"Failed to parse JSON from LLM response (length={len(response)})")


def _verify_source_text(source_text: str, document_text: str) -> float:
    """Check if source_text from LLM actually exists in the document."""
    if not source_text:
        return 0.50
    if source_text in document_text:
        return 0.80
    if source_text.lower() in document_text.lower():
        return 0.75
    return 0.50


def _build_extraction(data: dict, document_text: str) -> HealthDataExtraction:
    """Build HealthDataExtraction from parsed JSON."""
    lab_results = []
    for r in data.get("lab_results", []):
        try:
            value = float(r.get("value", 0))
            source_text = r.get("source_text", "")
            confidence = _verify_source_text(source_text, document_text)
            lab_results.append(
                ExtractedLabResult(
                    test_name=r.get("test_name", "Unknown"),
                    value=value,
                    unit=r.get("unit", ""),
                    reference_min=r.get("reference_min"),
                    reference_max=r.get("reference_max"),
                    is_abnormal=bool(r.get("is_abnormal", False)),
                    is_critical=bool(r.get("is_critical", False)),
                    extraction_confidence=confidence,
                    source_text=source_text,
                    raw_value_text=r.get("raw_value_text", str(value)),
                )
            )
        except (ValueError, TypeError) as e:
            logger.debug("llm_lab_result_skip", error=str(e), raw=r)

    vital_signs = []
    for v in data.get("vital_signs", []):
        try:
            vt = v.get("vital_type", "")
            vital_signs.append(
                ExtractedVitalSign(
                    vital_type=vt,
                    value_primary=float(v.get("value_primary", 0)),
                    value_secondary=float(v["value_secondary"]) if v.get("value_secondary") is not None else None,
                    unit=v.get("unit", ""),
                    source_text=v.get("source_text", ""),
                )
            )
        except (ValueError, TypeError) as e:
            logger.debug("llm_vital_skip", error=str(e), raw=v)

    medications = []
    for m in data.get("medications", []):
        try:
            medications.append(
                ExtractedMedication(
                    name=m.get("name", "Unknown"),
                    dosage_amount=float(m["dosage_amount"]) if m.get("dosage_amount") is not None else None,
                    dosage_unit=m.get("dosage_unit"),
                    frequency=m.get("frequency"),
                    source_text=m.get("source_text", ""),
                )
            )
        except (ValueError, TypeError) as e:
            logger.debug("llm_med_skip", error=str(e), raw=m)

    diagnoses = []
    for d in data.get("diagnoses", []):
        try:
            diagnoses.append(
                ExtractedDiagnosis(
                    name=d.get("name", "Unknown"),
                    date=d.get("date"),
                    source_text=d.get("source_text", ""),
                )
            )
        except (ValueError, TypeError) as e:
            logger.debug("llm_diag_skip", error=str(e), raw=d)

    # New entity types
    patient_info = None
    pi = data.get("patient_info")
    if pi and isinstance(pi, dict):
        has_data = any(pi.get(k) for k in ("name", "date_of_birth", "age", "gender", "mrn"))
        if has_data:
            try:
                patient_info = ExtractedPatientInfo(
                    name=pi.get("name"),
                    date_of_birth=pi.get("date_of_birth"),
                    age=int(pi["age"]) if pi.get("age") is not None else None,
                    gender=pi.get("gender"),
                    mrn=pi.get("mrn"),
                    source_text=pi.get("source_text", ""),
                )
            except (ValueError, TypeError) as e:
                logger.debug("llm_patient_info_skip", error=str(e))

    allergies = []
    for a in data.get("allergies", []):
        try:
            allergies.append(
                ExtractedAllergy(
                    substance=a.get("substance", "Unknown"),
                    reaction=a.get("reaction"),
                    severity=a.get("severity"),
                    source_text=a.get("source_text", ""),
                )
            )
        except (ValueError, TypeError) as e:
            logger.debug("llm_allergy_skip", error=str(e), raw=a)

    procedures = []
    for p in data.get("procedures", []):
        try:
            procedures.append(
                ExtractedProcedure(
                    name=p.get("name", "Unknown"),
                    date=p.get("date"),
                    provider=p.get("provider"),
                    source_text=p.get("source_text", ""),
                )
            )
        except (ValueError, TypeError) as e:
            logger.debug("llm_procedure_skip", error=str(e), raw=p)

    clinical_notes = []
    for n in data.get("clinical_notes", []):
        try:
            clinical_notes.append(
                ExtractedClinicalNote(
                    note_type=n.get("note_type", "progress_note"),
                    content=n.get("content", ""),
                    source_text=n.get("source_text", ""),
                )
            )
        except (ValueError, TypeError) as e:
            logger.debug("llm_note_skip", error=str(e), raw=n)

    return HealthDataExtraction(
        lab_results=lab_results,
        vital_signs=vital_signs,
        medications=medications,
        diagnoses=diagnoses,
        patient_info=patient_info,
        allergies=allergies,
        procedures=procedures,
        clinical_notes=clinical_notes,
    )
