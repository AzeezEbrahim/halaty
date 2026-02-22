"""langextract entity extraction — Flow B (Pipeline v2.1).

Uses langextract with Gemini 2.5 Flash for structured entity extraction.
Gemini native provider gives: schema constraints (valid JSON always),
char_intervals, and alignment_status for confidence.

Fuses char_intervals with OCR bounding boxes via evidence map.
"""

import asyncio
import re

import structlog

from app.config import settings
from app.models.common import CharInterval, SourceReference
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
from app.services.extraction.evidence_map import EvidenceMap
from app.services.ocr import OCRResult

logger = structlog.get_logger()

# ---------------------------------------------------------------------------
# Few-shot examples (SOTA langextract practices for medical documents)
# ---------------------------------------------------------------------------

_RAW_EXAMPLES = [
    {
        "text": "WBC 12.5 x10^3/uL H (4.5-11.0)",
        "extractions": [
            {
                "extraction_class": "lab_result",
                "extraction_text": "WBC 12.5 x10^3/uL H (4.5-11.0)",
                "attributes": {
                    "test_name": "WBC",
                    "value": "12.5",
                    "unit": "x10^3/uL",
                    "reference_range": "4.5-11.0",
                    "status": "high",
                },
            }
        ],
    },
    {
        "text": "Hemoglobin 14.2 g/dL (12.0-17.5)",
        "extractions": [
            {
                "extraction_class": "lab_result",
                "extraction_text": "Hemoglobin 14.2 g/dL (12.0-17.5)",
                "attributes": {
                    "test_name": "Hemoglobin",
                    "value": "14.2",
                    "unit": "g/dL",
                    "reference_range": "12.0-17.5",
                    "status": "normal",
                },
            }
        ],
    },
    {
        "text": "Metformin 500mg twice daily with meals for diabetes",
        "extractions": [
            {
                "extraction_class": "medication",
                "extraction_text": "Metformin 500mg twice daily with meals for diabetes",
                "attributes": {
                    "name": "Metformin",
                    "dosage": "500mg",
                    "frequency": "twice daily",
                    "route": "oral",
                    "instruction": "with meals",
                    "indication": "diabetes",
                },
            }
        ],
    },
    {
        "text": "BP 140/90 mmHg",
        "extractions": [
            {
                "extraction_class": "vital_sign",
                "extraction_text": "BP 140/90 mmHg",
                "attributes": {
                    "type": "blood_pressure",
                    "systolic": "140",
                    "diastolic": "90",
                    "unit": "mmHg",
                },
            }
        ],
    },
    {
        "text": "Diagnosed with Type 2 Diabetes Mellitus (E11.9)",
        "extractions": [
            {
                "extraction_class": "diagnosis",
                "extraction_text": "Type 2 Diabetes Mellitus (E11.9)",
                "attributes": {
                    "name": "Type 2 Diabetes Mellitus",
                    "code": "E11.9",
                    "code_system": "ICD-10",
                },
            }
        ],
    },
    # New entity type examples (Pipeline v2.1)
    {
        "text": "Patient: John Smith, DOB: 1980-03-15, Age: 45, Gender: Male, MRN: 123456",
        "extractions": [
            {
                "extraction_class": "patient_info",
                "extraction_text": "Patient: John Smith, DOB: 1980-03-15, Age: 45, Gender: Male, MRN: 123456",
                "attributes": {
                    "name": "John Smith",
                    "date_of_birth": "1980-03-15",
                    "age": "45",
                    "gender": "Male",
                    "mrn": "123456",
                },
            }
        ],
    },
    {
        "text": "Allergies: Penicillin - rash, severe",
        "extractions": [
            {
                "extraction_class": "allergy",
                "extraction_text": "Penicillin - rash, severe",
                "attributes": {
                    "substance": "Penicillin",
                    "reaction": "rash",
                    "severity": "severe",
                },
            }
        ],
    },
    {
        "text": "Appendectomy performed on 2023-06-15 by Dr. Ahmed",
        "extractions": [
            {
                "extraction_class": "procedure",
                "extraction_text": "Appendectomy performed on 2023-06-15 by Dr. Ahmed",
                "attributes": {
                    "name": "Appendectomy",
                    "date": "2023-06-15",
                    "provider": "Dr. Ahmed",
                },
            }
        ],
    },
    {
        "text": "Assessment: Patient presents with well-controlled diabetes. Continue current medication regimen.",
        "extractions": [
            {
                "extraction_class": "clinical_note",
                "extraction_text": "Assessment: Patient presents with well-controlled diabetes. Continue current medication regimen.",
                "attributes": {
                    "note_type": "assessment",
                    "content": "Patient presents with well-controlled diabetes. Continue current medication regimen.",
                },
            }
        ],
    },
]

EXTRACTION_PROMPT = (
    "Extract ALL medical entities from this health document.\n"
    "Categories: lab_result, vital_sign, medication, diagnosis, "
    "patient_info, allergy, procedure, clinical_note.\n"
    "For lab results: include test_name, value, unit, reference_range, status (normal/high/low).\n"
    "For medications: include name, dosage, frequency, route, indication.\n"
    "For vital signs: include type, value(s), unit.\n"
    "For diagnoses: include name, code if present.\n"
    "For patient_info: include name, date_of_birth, age, gender, mrn.\n"
    "For allergies: include substance, reaction, severity.\n"
    "For procedures: include name, date, provider.\n"
    "For clinical_notes: include note_type (assessment/plan/history/progress_note), content.\n"
    "Extract EXACT text as it appears. Do NOT infer missing values."
)


def _build_examples():
    """Convert raw dicts to langextract ExampleData/Extraction objects."""
    from langextract.data import ExampleData, Extraction

    examples = []
    for raw in _RAW_EXAMPLES:
        extractions = [
            Extraction(
                extraction_class=e["extraction_class"],
                extraction_text=e["extraction_text"],
                attributes=e.get("attributes"),
            )
            for e in raw["extractions"]
        ]
        examples.append(ExampleData(text=raw["text"], extractions=extractions))
    return examples


async def _extract_with_retry(lx, kwargs: dict, max_retries: int = 3):
    """Run lx.extract with retry + exponential backoff for 429 rate limits."""
    last_err = None
    for attempt in range(max_retries + 1):
        try:
            return lx.extract(**kwargs)
        except Exception as e:
            last_err = e
            err_str = str(e)
            # Retry on rate limit (429) or RESOURCE_EXHAUSTED
            if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
                wait = 20 * (2 ** attempt)  # 20s, 40s, 80s
                logger.warning(
                    "langextract_rate_limited",
                    attempt=attempt + 1,
                    wait_seconds=wait,
                    error=err_str[:200],
                )
                await asyncio.sleep(wait)
            else:
                raise
    raise last_err  # type: ignore[misc]


async def run_langextract(
    text: str,
    ocr_result: OCRResult | None = None,
) -> HealthDataExtraction:
    """Run langextract entity extraction with Gemini backend.

    Args:
        text: The document text to extract from.
        ocr_result: Optional OCR result for evidence map (bbox fusion).

    Returns:
        HealthDataExtraction with all extracted entities.
    """
    import langextract as lx

    if not text or len(text.strip()) < 10:
        raise ValueError("Insufficient text for extraction")

    # Build evidence map from OCR bounding boxes (if available)
    evidence_map = EvidenceMap.from_ocr_result(ocr_result) if ocr_result else EvidenceMap()

    # Run extraction with Gemini native provider
    examples = _build_examples()
    extract_kwargs = dict(
        text_or_documents=text,
        prompt_description=EXTRACTION_PROMPT,
        examples=examples,
        model_id=settings.langextract_model,
        api_key=settings.gemini_api_key,
        extraction_passes=2,
        max_workers=1,
        temperature=0.0,
        use_schema_constraints=True,
    )
    annotated_docs = await _extract_with_retry(lx, extract_kwargs)

    # lx.extract returns a list of AnnotatedDocument; get the first
    result = annotated_docs[0] if isinstance(annotated_docs, list) else annotated_docs

    # Convert langextract extractions to our models
    extraction = _convert_entities(result, evidence_map, text)
    extraction.extracted_text = text
    extraction.extraction_flow = "langextract"

    return extraction


# ---------------------------------------------------------------------------
# Entity conversion
# ---------------------------------------------------------------------------


def _get_alignment_status(entity) -> str | None:
    """Extract alignment_status from a langextract entity."""
    if isinstance(entity, dict):
        return entity.get("alignment_status")
    return getattr(entity, "alignment_status", None)


def _build_source(entity, evidence_map: EvidenceMap, entity_text: str) -> SourceReference | None:
    """Build source reference from char_interval + evidence map fusion."""
    ci = entity.get("char_interval") if isinstance(entity, dict) else getattr(entity, "char_interval", None)
    start = None
    end = None
    if ci is not None:
        if isinstance(ci, dict):
            start = ci.get("start_pos")
            end = ci.get("end_pos")
        else:
            start = getattr(ci, "start_pos", None)
            end = getattr(ci, "end_pos", None)

    if start is not None and end is not None:
        char_interval = CharInterval(start=start, end=end, text=entity_text)
        bbox_source = evidence_map.lookup(start, end)
        if bbox_source:
            return SourceReference(
                source_type="bounding_box",
                bounding_box=bbox_source.bounding_box,
                char_interval=char_interval,
            )
        return SourceReference(source_type="char_interval", char_interval=char_interval)

    return None


def _convert_entities(
    lx_result, evidence_map: EvidenceMap, source_text: str
) -> HealthDataExtraction:
    """Convert langextract AnnotatedDocument to HealthDataExtraction."""
    lab_results = []
    vital_signs = []
    medications = []
    diagnoses = []
    patient_info = None
    allergies = []
    procedures = []
    clinical_notes = []

    extractions = getattr(lx_result, "extractions", []) or []

    for entity in extractions:
        if isinstance(entity, dict):
            entity_class = entity.get("extraction_class", "")
            attrs = entity.get("attributes", {}) or {}
            entity_text = entity.get("extraction_text", "")
        else:
            entity_class = getattr(entity, "extraction_class", "")
            attrs = getattr(entity, "attributes", {}) or {}
            entity_text = getattr(entity, "extraction_text", "")

        alignment_status = _get_alignment_status(entity)
        source = _build_source(entity, evidence_map, entity_text)

        if entity_class == "lab_result":
            try:
                raw_val = attrs.get("value", "0")
                value, is_numeric = _parse_numeric(raw_val)
                ref_min, ref_max = _parse_reference_range(attrs.get("reference_range", ""))
                confidence = _compute_confidence(alignment_status, is_numeric)
                lab_results.append(
                    ExtractedLabResult(
                        test_name=attrs.get("test_name", entity_text),
                        value=value,
                        unit=attrs.get("unit", ""),
                        reference_min=ref_min,
                        reference_max=ref_max,
                        is_abnormal=attrs.get("status", "").lower() in ("high", "low", "abnormal"),
                        source_text=entity_text,
                        source=source,
                        alignment_status=alignment_status,
                        extraction_confidence=confidence,
                        raw_value_text=raw_val,
                    )
                )
            except (ValueError, TypeError):
                pass

        elif entity_class == "vital_sign":
            try:
                systolic = attrs.get("systolic")
                diastolic = attrs.get("diastolic")
                if systolic is not None:
                    value_primary = float(systolic)
                    value_secondary = float(diastolic) if diastolic else None
                else:
                    value_primary = float(attrs.get("value", 0))
                    value_secondary = None

                vital_signs.append(
                    ExtractedVitalSign(
                        vital_type=_map_vital_type(attrs.get("type", "")),
                        value_primary=value_primary,
                        value_secondary=value_secondary,
                        unit=attrs.get("unit", ""),
                        source_text=entity_text,
                        source=source,
                        alignment_status=alignment_status,
                    )
                )
            except (ValueError, TypeError):
                pass

        elif entity_class == "medication":
            try:
                amount, unit = _parse_dosage(attrs.get("dosage", ""))
                medications.append(
                    ExtractedMedication(
                        name=attrs.get("name", entity_text),
                        dosage_amount=amount,
                        dosage_unit=unit,
                        frequency=_map_frequency(attrs.get("frequency", "")),
                        source_text=entity_text,
                        source=source,
                        alignment_status=alignment_status,
                    )
                )
            except (ValueError, TypeError):
                pass

        elif entity_class == "diagnosis":
            try:
                diagnoses.append(
                    ExtractedDiagnosis(
                        name=attrs.get("name", entity_text),
                        date=attrs.get("date"),
                        source_text=entity_text,
                        source=source,
                        alignment_status=alignment_status,
                    )
                )
            except (ValueError, TypeError):
                pass

        elif entity_class == "patient_info":
            try:
                age_val = attrs.get("age")
                patient_info = ExtractedPatientInfo(
                    name=attrs.get("name"),
                    date_of_birth=attrs.get("date_of_birth"),
                    age=int(age_val) if age_val is not None else None,
                    gender=attrs.get("gender"),
                    mrn=attrs.get("mrn"),
                    source_text=entity_text,
                    source=source,
                    alignment_status=alignment_status,
                )
            except (ValueError, TypeError):
                pass

        elif entity_class == "allergy":
            try:
                allergies.append(
                    ExtractedAllergy(
                        substance=attrs.get("substance", entity_text),
                        reaction=attrs.get("reaction"),
                        severity=attrs.get("severity"),
                        source_text=entity_text,
                        source=source,
                        alignment_status=alignment_status,
                    )
                )
            except (ValueError, TypeError):
                pass

        elif entity_class == "procedure":
            try:
                procedures.append(
                    ExtractedProcedure(
                        name=attrs.get("name", entity_text),
                        date=attrs.get("date"),
                        provider=attrs.get("provider"),
                        source_text=entity_text,
                        source=source,
                        alignment_status=alignment_status,
                    )
                )
            except (ValueError, TypeError):
                pass

        elif entity_class == "clinical_note":
            try:
                clinical_notes.append(
                    ExtractedClinicalNote(
                        note_type=attrs.get("note_type", "progress_note"),
                        content=attrs.get("content", entity_text),
                        source_text=entity_text,
                        source=source,
                        alignment_status=alignment_status,
                    )
                )
            except (ValueError, TypeError):
                pass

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


# ---------------------------------------------------------------------------
# Confidence from alignment_status
# ---------------------------------------------------------------------------


def _compute_confidence(alignment_status: str | None, is_numeric: bool) -> float:
    """Compute confidence from langextract alignment_status.

    MATCH_EXACT + numeric → 0.90 (high)
    MATCH_EXACT + non-numeric → 0.70
    MATCH_FUZZY + numeric → 0.70
    MATCH_FUZZY + non-numeric → 0.50
    None (no alignment) → 0.40 (possible hallucination)
    """
    if alignment_status == "MATCH_EXACT":
        return 0.90 if is_numeric else 0.70
    elif alignment_status == "MATCH_FUZZY":
        return 0.70 if is_numeric else 0.50
    else:
        return 0.40 if is_numeric else 0.30


# ---------------------------------------------------------------------------
# Parsing helpers
# ---------------------------------------------------------------------------


def _parse_numeric(val: str) -> tuple[float, bool]:
    """Parse a numeric value, handling '>200', '<0.1', etc."""
    cleaned = val.strip().lstrip("<>≥≤")
    try:
        return float(cleaned), True
    except ValueError:
        return 0.0, False


def _parse_reference_range(ref: str) -> tuple[float | None, float | None]:
    """Parse reference range like '12.0-17.5' or '< 200'."""
    if not ref:
        return None, None
    ref = ref.strip()
    if "-" in ref:
        parts = ref.split("-")
        try:
            return float(parts[0].strip()), float(parts[1].strip())
        except (ValueError, IndexError):
            return None, None
    return None, None


def _map_vital_type(raw: str) -> str:
    """Map raw vital type string to enum value."""
    mapping = {
        "blood pressure": "blood_pressure",
        "bp": "blood_pressure",
        "heart rate": "heart_rate",
        "pulse": "heart_rate",
        "hr": "heart_rate",
        "temperature": "temperature",
        "temp": "temperature",
        "respiratory rate": "respiratory_rate",
        "rr": "respiratory_rate",
        "oxygen saturation": "oxygen_saturation",
        "spo2": "oxygen_saturation",
        "o2 sat": "oxygen_saturation",
        "weight": "weight",
        "height": "height",
        "bmi": "bmi",
    }
    return mapping.get(raw.lower().strip(), raw.lower().replace(" ", "_"))


def _map_frequency(raw: str) -> str | None:
    """Map raw frequency to enum value."""
    if not raw:
        return None
    mapping = {
        "once daily": "once_daily",
        "once a day": "once_daily",
        "qd": "once_daily",
        "od": "once_daily",
        "twice daily": "twice_daily",
        "twice a day": "twice_daily",
        "bid": "twice_daily",
        "three times daily": "three_times_daily",
        "three times a day": "three_times_daily",
        "tid": "three_times_daily",
        "four times daily": "four_times_daily",
        "qid": "four_times_daily",
        "every 4 hours": "every_4_hours",
        "q4h": "every_4_hours",
        "every 6 hours": "every_6_hours",
        "q6h": "every_6_hours",
        "every 8 hours": "every_8_hours",
        "q8h": "every_8_hours",
        "every 12 hours": "every_12_hours",
        "q12h": "every_12_hours",
        "once weekly": "once_weekly",
        "weekly": "once_weekly",
        "as needed": "as_needed",
        "prn": "as_needed",
    }
    return mapping.get(raw.lower().strip())


def _parse_dosage(raw: str) -> tuple[float | None, str | None]:
    """Parse dosage like '500mg' into (500.0, 'mg')."""
    if not raw:
        return None, None

    pattern = (
        r"(\d+\.?\d*)\s*"
        r"(mg|g|mcg|ml|IU|tablet|capsule|drop|puff|patch|unit)"
    )
    match = re.match(pattern, raw, re.I)
    if match:
        return float(match.group(1)), match.group(2).lower()
    return None, None
