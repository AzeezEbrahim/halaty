"""Flow B: GLM-OCR → langextract (Gemini-powered entity extraction).

Uses langextract for structured entity extraction with character intervals,
then fuses with OCR bounding boxes via evidence map.
"""

import structlog

from app.config import settings
from app.models.common import CharInterval, SourceReference
from app.models.health_data import (
    ExtractedDiagnosis,
    ExtractedLabResult,
    ExtractedMedication,
    ExtractedVitalSign,
    HealthDataExtraction,
)
from app.services.extraction.base import ExtractionPipeline
from app.services.extraction.evidence_map import EvidenceMap
from app.services.ocr import OCRResult, run_glm_ocr

logger = structlog.get_logger()

# langextract few-shot examples for medical entities
LAB_RESULT_EXAMPLES = [
    {
        "text": "Hemoglobin 14.2 g/dL (12.0-17.5)",
        "entities": [
            {
                "class": "lab_result",
                "text": "Hemoglobin 14.2 g/dL (12.0-17.5)",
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
        "text": "WBC 12.5 x10^3/uL H (4.5-11.0)",
        "entities": [
            {
                "class": "lab_result",
                "text": "WBC 12.5 x10^3/uL H (4.5-11.0)",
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
]

MEDICATION_EXAMPLES = [
    {
        "text": "Metformin 500mg twice daily for diabetes",
        "entities": [
            {
                "class": "medication",
                "text": "Metformin 500mg twice daily for diabetes",
                "attributes": {
                    "name": "Metformin",
                    "dosage": "500mg",
                    "frequency": "twice daily",
                    "condition": "diabetes",
                },
            }
        ],
    },
]


class FlowB(ExtractionPipeline):
    """GLM-OCR → langextract extraction with evidence fusion."""

    async def extract(
        self,
        file_bytes: bytes,
        mime_type: str,
        ocr_result: OCRResult | None = None,
        llm_provider: str | None = None,
    ) -> HealthDataExtraction:
        import langextract as lx

        # Step 1: OCR
        if ocr_result is None:
            ocr_result = await run_glm_ocr(file_bytes, mime_type)

        text = ocr_result.md_results
        if not text or len(text.strip()) < 10:
            raise ValueError("OCR extracted insufficient text from document")

        # Step 2: Build evidence map
        evidence_map = EvidenceMap.from_ocr_result(ocr_result)

        # Step 3: Configure langextract
        lx.configure(provider="gemini", api_key=settings.gemini_api_key)

        # Step 4: Run extraction
        result = lx.extract(
            text=text,
            prompt=(
                "Extract all medical entities from this health document: "
                "lab results (test name, value, unit, reference range, status), "
                "vital signs (type, value, unit), "
                "medications (name, dosage, frequency, condition), "
                "and diagnoses (name, code, date)."
            ),
            examples=LAB_RESULT_EXAMPLES + MEDICATION_EXAMPLES,
            extraction_passes=2,
            workers=2,
        )

        # Step 5: Convert langextract entities to our models
        extraction = _convert_entities(result, evidence_map, text)
        extraction.extracted_text = text
        extraction.page_count = ocr_result.num_pages

        # Step 6: Store visualization HTML
        try:
            extraction.visualization_html = lx.visualize(result)
        except Exception:
            pass

        return extraction

    async def get_visualization(
        self,
        file_bytes: bytes,
        mime_type: str,
    ) -> str | None:
        """Run extraction and return the interactive HTML visualization."""
        import langextract as lx

        ocr_result = await run_glm_ocr(file_bytes, mime_type)
        lx.configure(provider="gemini", api_key=settings.gemini_api_key)

        result = lx.extract(
            text=ocr_result.md_results,
            prompt="Extract all medical entities from this health document.",
            examples=LAB_RESULT_EXAMPLES + MEDICATION_EXAMPLES,
            extraction_passes=2,
        )

        try:
            return lx.visualize(result)
        except Exception:
            return None


def _convert_entities(
    lx_result, evidence_map: EvidenceMap, ocr_text: str
) -> HealthDataExtraction:
    """Convert langextract AnnotatedDocument to HealthDataExtraction."""
    lab_results = []
    vital_signs = []
    medications = []
    diagnoses = []

    for entity in lx_result.entities:
        if isinstance(entity, dict):
            entity_class = entity.get("class", "")
            attrs = entity.get("attributes", {})
            entity_text = entity.get("text", "")
        else:
            entity_class = getattr(entity, "class_name", "")
            attrs = getattr(entity, "attributes", {})
            entity_text = getattr(entity, "text", "")

        # Build source reference from char_interval + evidence map fusion
        source = None
        char_interval = None
        if isinstance(entity, dict):
            start = entity.get("start")
            end = entity.get("end")
        else:
            start = getattr(entity, "start", None)
            end = getattr(entity, "end", None)

        if start is not None and end is not None:
            char_interval = CharInterval(start=start, end=end, text=entity_text)
            # Fuse with page bbox from evidence map
            bbox_source = evidence_map.lookup(start, end)
            if bbox_source:
                source = SourceReference(
                    source_type="bounding_box",
                    bounding_box=bbox_source.bounding_box,
                    char_interval=char_interval,
                )
            else:
                source = SourceReference(source_type="char_interval", char_interval=char_interval)

        if entity_class == "lab_result":
            try:
                raw_val = attrs.get("value", "0")
                value, is_numeric = _parse_numeric(raw_val)
                ref_min, ref_max = _parse_reference_range(attrs.get("reference_range", ""))
                # Lower confidence for non-numeric values (e.g. "positive", "negative")
                confidence = 0.80 if is_numeric else 0.50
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
                        extraction_confidence=confidence,
                        raw_value_text=raw_val,
                    )
                )
            except (ValueError, TypeError):
                pass

        elif entity_class == "vital_sign":
            try:
                vital_signs.append(
                    ExtractedVitalSign(
                        vital_type=_map_vital_type(attrs.get("type", "")),
                        value_primary=float(attrs.get("value", 0)),
                        unit=attrs.get("unit", ""),
                        source_text=entity_text,
                        source=source,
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
                    )
                )
            except (ValueError, TypeError):
                pass

    return HealthDataExtraction(
        lab_results=lab_results,
        vital_signs=vital_signs,
        medications=medications,
        diagnoses=diagnoses,
    )


def _parse_numeric(val: str) -> tuple[float, bool]:
    """Parse a numeric value, handling '>200', '<0.1', etc.

    Returns (numeric_value, is_truly_numeric). When is_truly_numeric is False,
    the value is qualitative (e.g. "positive") and confidence should be lowered.
    """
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
    import re

    pattern = (
        r"(\d+\.?\d*)\s*"
        r"(mg|g|mcg|ml|IU|tablet|capsule|drop|puff|patch|unit)"
    )
    match = re.match(pattern, raw, re.I)
    if match:
        return float(match.group(1)), match.group(2).lower()
    return None, None
