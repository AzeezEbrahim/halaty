"""Flow A: GLM-OCR → LLM structured analysis.

The primary extraction pipeline. Uses OCR to extract text, then an LLM to
parse structured health data from the text.
"""

import json

import structlog

from app.models.health_data import (
    ExtractedDiagnosis,
    ExtractedLabResult,
    ExtractedMedication,
    ExtractedVitalSign,
    HealthDataExtraction,
)
from app.prompts.extraction import build_extraction_prompt
from app.services.extraction.base import ExtractionPipeline
from app.services.extraction.evidence_map import EvidenceMap
from app.services.llm_client import get_llm_client
from app.services.ocr import OCRResult, run_glm_ocr

logger = structlog.get_logger()


class FlowA(ExtractionPipeline):
    """GLM-OCR → LLM structured extraction."""

    async def extract(
        self,
        file_bytes: bytes,
        mime_type: str,
        ocr_result: OCRResult | None = None,
        llm_provider: str | None = None,
    ) -> HealthDataExtraction:
        # Step 1: OCR
        if ocr_result is None:
            ocr_result = await run_glm_ocr(file_bytes, mime_type)

        text = ocr_result.md_results
        if not text or len(text.strip()) < 10:
            raise ValueError("OCR extracted insufficient text from document")

        # Step 2: Build evidence map
        evidence_map = EvidenceMap.from_ocr_result(ocr_result)

        # Step 3: LLM extraction
        llm = get_llm_client()
        messages = build_extraction_prompt(text)
        raw_response = await llm.chat_completion(
            messages=messages,
            provider=llm_provider,
            max_tokens=4000,
            temperature=0.1,
            response_format={"type": "json_object"},
        )

        # Step 4: Parse LLM response
        parsed = _parse_llm_response(raw_response)

        # Step 5: Attach source references
        _attach_sources(parsed, evidence_map, text)

        parsed.extracted_text = text
        parsed.page_count = ocr_result.num_pages
        return parsed


def _parse_llm_response(response: str) -> HealthDataExtraction:
    """Parse LLM JSON response into HealthDataExtraction."""
    # Try direct JSON parse
    try:
        data = json.loads(response.strip())
    except json.JSONDecodeError:
        # Try extracting JSON from markdown code blocks
        import re

        patterns = [
            r"```json\s*([\s\S]*?)\s*```",
            r"```\s*([\s\S]*?)\s*```",
            r"(\{[\s\S]*\})",
        ]
        data = None
        for pattern in patterns:
            match = re.search(pattern, response)
            if match:
                try:
                    data = json.loads(match.group(1).strip())
                    break
                except json.JSONDecodeError:
                    continue

        if data is None:
            logger.warning("llm_response_parse_failed", response_length=len(response))
            return HealthDataExtraction(summary=response[:500])

    # Parse into typed models with validation
    lab_results = []
    for r in data.get("lab_results", []):
        try:
            raw_val = r.get("value", 0)
            raw_val_text = str(r.get("raw_value_text", "")) or str(raw_val)
            try:
                numeric_val = float(raw_val)
                confidence = 0.85
            except (ValueError, TypeError):
                numeric_val = 0.0
                confidence = 0.50
            lab_results.append(
                ExtractedLabResult(
                    test_name=str(r.get("test_name", "")),
                    value=numeric_val,
                    unit=str(r.get("unit", "")),
                    reference_min=_safe_float(r.get("reference_min")),
                    reference_max=_safe_float(r.get("reference_max")),
                    is_abnormal=bool(r.get("is_abnormal", False)),
                    is_critical=bool(r.get("is_critical", False)),
                    source_text=str(r.get("source_text", "")),
                    extraction_confidence=confidence,
                    raw_value_text=raw_val_text,
                )
            )
        except (ValueError, TypeError) as e:
            logger.warning("lab_result_parse_skip", error=str(e))

    vital_signs = []
    for v in data.get("vital_signs", []):
        try:
            vital_signs.append(
                ExtractedVitalSign(
                    vital_type=v.get("vital_type", ""),
                    value_primary=float(v.get("value_primary", 0)),
                    value_secondary=_safe_float(v.get("value_secondary")),
                    unit=str(v.get("unit", "")),
                    source_text=str(v.get("source_text", "")),
                )
            )
        except (ValueError, TypeError) as e:
            logger.warning("vital_sign_parse_skip", error=str(e))

    medications = []
    for m in data.get("medications", []):
        try:
            medications.append(
                ExtractedMedication(
                    name=str(m.get("name", "")),
                    dosage_amount=_safe_float(m.get("dosage_amount")),
                    dosage_unit=m.get("dosage_unit"),
                    frequency=m.get("frequency"),
                    source_text=str(m.get("source_text", "")),
                )
            )
        except (ValueError, TypeError) as e:
            logger.warning("medication_parse_skip", error=str(e))

    diagnoses = []
    for d in data.get("diagnoses", []):
        try:
            diagnoses.append(
                ExtractedDiagnosis(
                    name=str(d.get("name", "")),
                    date=d.get("date"),
                    source_text=str(d.get("source_text", "")),
                )
            )
        except (ValueError, TypeError) as e:
            logger.warning("diagnosis_parse_skip", error=str(e))

    return HealthDataExtraction(
        lab_results=lab_results,
        vital_signs=vital_signs,
        medications=medications,
        diagnoses=diagnoses,
        summary=str(data.get("summary", "")),
        document_type=str(data.get("document_type", "Unknown")),
    )


def _safe_float(val) -> float | None:
    if val is None:
        return None
    try:
        return float(val)
    except (ValueError, TypeError):
        return None


def _attach_sources(
    extraction: HealthDataExtraction, evidence_map: EvidenceMap, ocr_text: str
) -> None:
    """Attach source references to all extracted entities using evidence map."""
    for result in extraction.lab_results:
        if result.source_text:
            result.source = evidence_map.find_text(result.source_text, ocr_text)

    for vital in extraction.vital_signs:
        if vital.source_text:
            vital.source = evidence_map.find_text(vital.source_text, ocr_text)

    for med in extraction.medications:
        if med.source_text:
            med.source = evidence_map.find_text(med.source_text, ocr_text)

    for diag in extraction.diagnoses:
        if diag.source_text:
            diag.source = evidence_map.find_text(diag.source_text, ocr_text)
