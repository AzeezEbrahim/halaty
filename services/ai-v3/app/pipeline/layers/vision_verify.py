"""Layer 3b: Vision verification — cross-reference OCR extraction with vision model.

Sends the original document image to a vision model (Gemini Flash) and:
1. Classifies the document (medical or not)
2. Assesses scan quality
3. Detects multiple test dates
4. Extracts structured lab/med/vital data from the image
5. Reconciles vision extraction with OCR extraction (fills gaps, flags conflicts)

Runs on EVERY document. Cost: ~$0.001-0.003/page (1 vision call).
"""

import structlog

from app.models.extraction import ExtractionResult, LabResultEntity
from app.models.vision import VisionLabResult, VisionVerification
from app.prompts.vision_verify import VISION_VERIFY_PROMPT
from app.services.llm_client import MultiLLMClient, _extract_json

logger = structlog.get_logger()


def _append_note(current: str | None, note: str) -> str:
    if current:
        return f"{current}; {note}"
    return note


def _normalize_name(name: str) -> str:
    """Normalize a test name for fuzzy comparison."""
    return name.lower().strip().replace(",", "").replace(".", "").replace("-", " ")


def _fuzzy_match(a: str, b: str) -> bool:
    """Check if two test names are likely the same test."""
    na = _normalize_name(a)
    nb = _normalize_name(b)

    # Exact match after normalization
    if na == nb:
        return True

    # One contains the other (handles "CHOLESTROL, TOTAL" vs "Total Cholesterol")
    if na in nb or nb in na:
        return True

    # Word overlap: if >60% of words match
    words_a = set(na.split())
    words_b = set(nb.split())
    if words_a and words_b:
        overlap = len(words_a & words_b)
        min_words = min(len(words_a), len(words_b))
        if min_words > 0 and overlap / min_words >= 0.6:
            return True

    return False


async def run_vision_verify(
    file_bytes: bytes,
    mime_type: str,
    extraction_result: ExtractionResult,
    llm: MultiLLMClient,
    user_id: str | None = None,
) -> tuple[ExtractionResult, VisionVerification | None]:
    """Layer 3b: Vision-based verification and reconciliation.

    Returns (updated_extraction_result, vision_metadata).
    If vision call fails, returns the original extraction_result unchanged.
    """
    try:
        raw_content = await llm.chat_completion_vision(
            image_bytes=file_bytes,
            mime_type=mime_type,
            prompt=VISION_VERIFY_PROMPT,
            max_tokens=8192,
            temperature=0.1,
            user=user_id,
        )

        if not raw_content:
            logger.warning("vision_verify_empty_response")
            return extraction_result, None

        parsed = _extract_json(raw_content)
        if not parsed or not isinstance(parsed, dict):
            logger.warning("vision_verify_parse_failed", content=raw_content[:200])
            return extraction_result, None

        # Build VisionVerification from parsed response
        vision = _parse_vision_result(parsed)

        logger.info(
            "vision_verify_parsed",
            is_medical=vision.is_medical,
            quality=vision.quality_score,
            vision_labs=len(vision.lab_results),
            ocr_labs=len(extraction_result.lab_results),
            multi_date=vision.multi_date_warning,
        )

        # Reconcile vision extraction with OCR extraction
        extraction_result = _reconcile_labs(extraction_result, vision)
        extraction_result = _reconcile_meds(extraction_result, vision)

        return extraction_result, vision

    except Exception as e:
        logger.warning("vision_verify_failed", error=str(e))
        return extraction_result, None


def _parse_vision_result(data: dict) -> VisionVerification:
    """Parse raw LLM JSON into VisionVerification model."""
    labs = []
    for lab_data in data.get("lab_results", []):
        if not isinstance(lab_data, dict):
            continue
        labs.append(VisionLabResult(
            test_name=lab_data.get("test_name", ""),
            value=_safe_float(lab_data.get("value")),
            unit=lab_data.get("unit"),
            ref_min=_safe_float(lab_data.get("ref_min")),
            ref_max=_safe_float(lab_data.get("ref_max")),
            is_abnormal=lab_data.get("is_abnormal", False),
        ))

    from app.models.vision import VisionMedication, VisionVital
    meds = []
    for med_data in data.get("medications", []):
        if not isinstance(med_data, dict):
            continue
        meds.append(VisionMedication(
            name=med_data.get("name", ""),
            dosage=med_data.get("dosage"),
            frequency=med_data.get("frequency"),
        ))

    vitals = []
    for vital_data in data.get("vital_signs", []):
        if not isinstance(vital_data, dict):
            continue
        vitals.append(VisionVital(
            type=vital_data.get("type", ""),
            value=_safe_float(vital_data.get("value")),
            unit=vital_data.get("unit"),
        ))

    dates = data.get("dates", [])
    if not isinstance(dates, list):
        dates = []

    return VisionVerification(
        is_medical=data.get("is_medical", True),
        document_type=data.get("document_type"),
        quality_score=data.get("quality_score", 5),
        quality_notes=data.get("quality_notes"),
        dates_found=[str(d) for d in dates if d],
        multi_date_warning=data.get("multi_date", False),
        lab_results=labs,
        medications=meds,
        vital_signs=vitals,
    )


def _reconcile_labs(
    result: ExtractionResult,
    vision: VisionVerification,
) -> ExtractionResult:
    """Cross-reference OCR-extracted labs with vision-extracted labs.

    - Fill missing ref ranges from vision
    - Flag value/unit disagreements
    - Add vision-only labs as new entities
    - Detect and merge duplicates
    """
    if not vision.lab_results:
        return result

    # Track which vision labs have been matched
    vision_matched: set[int] = set()

    for lab in result.lab_results:
        best_match_idx = _find_best_vision_match(lab.test_name, vision.lab_results, vision_matched)

        if best_match_idx is None:
            # OCR found something vision didn't — might be valid but unconfirmed
            lab.ai_notes = _append_note(lab.ai_notes, "Not confirmed by vision review")
            continue

        vision_matched.add(best_match_idx)
        v_lab = vision.lab_results[best_match_idx]

        # Cross-validate values
        if lab.value is not None and v_lab.value is not None:
            if abs(lab.value - v_lab.value) > 0.01 * max(abs(lab.value), abs(v_lab.value), 1):
                lab.ai_notes = _append_note(
                    lab.ai_notes,
                    f"Vision disagrees on value: OCR={lab.value}, vision={v_lab.value}"
                )
                lab.needs_review = True
            else:
                lab.ai_notes = _append_note(lab.ai_notes, "Confirmed by vision")

        # Fill missing ref ranges from vision (fix dash-as-minus first)
        v_ref_min, v_ref_max = _fix_ref_range(v_lab.ref_min, v_lab.ref_max)
        if lab.reference_min is None and v_ref_min is not None:
            lab.reference_min = v_ref_min
            lab.ai_notes = _append_note(lab.ai_notes, f"Ref min {v_ref_min} from vision")
        if lab.reference_max is None and v_ref_max is not None:
            lab.reference_max = v_ref_max
            lab.ai_notes = _append_note(lab.ai_notes, f"Ref max {v_ref_max} from vision")

        # Fill missing unit from vision
        if not lab.unit and v_lab.unit:
            lab.unit = v_lab.unit
            lab.ai_notes = _append_note(lab.ai_notes, f"Unit '{v_lab.unit}' from vision")

        # Catch abnormality flags the OCR missed
        if not lab.is_abnormal and v_lab.is_abnormal:
            lab.is_abnormal = True
            lab.ai_notes = _append_note(lab.ai_notes, "Abnormal flag detected by vision")

    # Add vision-only labs (not matched to any OCR entity)
    added = 0
    for i, v_lab in enumerate(vision.lab_results):
        if i in vision_matched:
            continue
        if not v_lab.test_name:
            continue

        v_ref_min2, v_ref_max2 = _fix_ref_range(v_lab.ref_min, v_lab.ref_max)
        new_lab = LabResultEntity(
            test_name=v_lab.test_name,
            value=v_lab.value,
            unit=v_lab.unit,
            reference_min=v_ref_min2,
            reference_max=v_ref_max2,
            is_abnormal=v_lab.is_abnormal,
            extraction_confidence=0.70,
            ai_notes="Added by vision verification (missed by OCR extraction)",
            needs_review=True,
        )
        result.lab_results.append(new_lab)
        added += 1

    if added:
        logger.info("vision_verify_added_labs", count=added)

    return result


def _reconcile_meds(
    result: ExtractionResult,
    vision: VisionVerification,
) -> ExtractionResult:
    """Simple medication cross-reference — just flag unconfirmed ones."""
    if not vision.medications:
        return result

    vision_med_names = {_normalize_name(m.name) for m in vision.medications}
    for med in result.medications:
        if _normalize_name(med.name) not in vision_med_names:
            med.ai_notes = _append_note(med.ai_notes, "Not confirmed by vision review")

    return result


def _find_best_vision_match(
    ocr_name: str,
    vision_labs: list[VisionLabResult],
    already_matched: set[int],
) -> int | None:
    """Find the best fuzzy match for an OCR test name in vision results."""
    for i, v_lab in enumerate(vision_labs):
        if i in already_matched:
            continue
        if _fuzzy_match(ocr_name, v_lab.test_name):
            return i
    return None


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
