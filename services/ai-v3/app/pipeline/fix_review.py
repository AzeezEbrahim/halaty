"""Fix Review — AI re-verification of flagged lab results.

Sends the full page image to Gemini Vision (via LiteLLM) and asks it to find
the specific test by name, then verify/correct the extracted values.
"""

import asyncio
import json

import structlog

from app.models.documents import LabResultSuggestion
from app.pipeline.layers.ingestion import is_image
from app.pipeline.layers.ocr import _pdf_page_to_png
from app.services.supabase_client import SupabaseClient

logger = structlog.get_logger()

_FORMAT_TO_MIME: dict[str, str] = {
    "pdf": "application/pdf",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
    "heic": "image/heic",
    "tiff": "image/tiff",
    "gif": "image/gif",
    "bmp": "image/bmp",
}


# -- Gemini Vision call via LiteLLM -------------------------------------------


async def _verify_with_gemini(
    page_png: bytes,
    test_name: str,
    current_value: float | None,
    current_unit: str | None,
    current_ref_min: float | None,
    current_ref_max: float | None,
    ai_notes: str | None,
    user_id: str | None = None,
    normalized_value: float | None = None,
    canonical_unit: str | None = None,
    normalized_ref_min: float | None = None,
    normalized_ref_max: float | None = None,
) -> dict:
    """Send full page image + test name to Gemini Vision for re-verification.

    Uses the full page so the AI can locate the correct test row by name,
    avoiding bbox mapping errors.
    """
    from app.services.llm_client import get_llm_client

    has_norm = normalized_value is not None and canonical_unit

    prompt = (
        "You are a lab result verifier. You have THREE data sources:\n\n"
        "═══ SOURCE 1: THE IMAGE (attached) ═══\n"
        f'Find the row for "{test_name}" in the attached page image.\n'
        "Read the EXACT value, unit, and reference range as printed.\n\n"
        "═══ SOURCE 2: RAW EXTRACTION (what OCR extracted) ═══\n"
        f"  Test name: {test_name}\n"
        f"  Value:     {current_value}\n"
        f"  Unit:      {current_unit or 'MISSING'}\n"
        f"  Ref range: {current_ref_min or '—'} – {current_ref_max or '—'}\n"
    )
    if ai_notes:
        prompt += f"  AI notes:  {ai_notes}\n"

    if has_norm:
        prompt += (
            "\n═══ SOURCE 3: NORMALIZED VALUES (auto-converted to standard unit) ═══\n"
            f"  Value:     {normalized_value} {canonical_unit}\n"
            f"  Ref range: {normalized_ref_min or '—'} – {normalized_ref_max or '—'} {canonical_unit}\n"
        )

    prompt += (
        "\n═══ YOUR TASK ═══\n"
        "Compare all three sources and fix any extraction errors.\n\n"
        "Step 1: Read the image — what value, unit, and ref range does it show?\n"
        "Step 2: Compare with RAW EXTRACTION — is value correct? unit correct? ref range correct?\n"
    )
    if has_norm:
        prompt += (
            "Step 3: Check NORMALIZATION — the system converted raw→normalized.\n"
            "  If raw extraction matches the image AND normalization math is correct,\n"
            "  then everything is fine. Only suggest changes to fix extraction errors.\n"
            '  Example: raw 0.502 (no unit) → image shows "0.502 L/L" → unit was MISSING,\n'
            "  suggest unit='L/L'. The normalization 0.502 L/L → 50.2 % is then correct.\n\n"
        )

    prompt += (
        "IMPORTANT:\n"
        "- Always return the values as they appear IN THE IMAGE (raw), not normalized\n"
        "- If unit is MISSING in extraction but visible in image, return the unit from image\n"
        "- If ref range is wrong, return the correct ref range from image\n\n"
        "Return ONLY valid JSON (no markdown fencing):\n"
        "If extraction has errors:\n"
        '{"value": <number>, "unit": "<from image>", '
        '"reference_min": <number or null>, "reference_max": <number or null>, '
        '"is_abnormal": <bool>, "confidence": <0.0-1.0>, '
        '"reasoning": "<what was wrong and what you fixed>"}\n\n'
        "If extraction is already correct:\n"
        '{"correct": true, "confidence": 1.0, "reasoning": "<brief confirmation>"}\n\n'
        "If test not found on page:\n"
        '{"correct": true, "confidence": 0.0, "reasoning": "Test not found on this page"}'
    )

    llm = get_llm_client()
    raw = await llm.chat_completion_vision(
        image_bytes=page_png,
        mime_type="image/png",
        prompt=prompt,
        max_tokens=1000,
        temperature=0.1,
        user=user_id,
    )

    # Strip markdown fencing if present
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[-1]
        if raw.endswith("```"):
            raw = raw[:-3].strip()

    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        logger.warning("gemini_fix_parse_failed", raw=raw[:300])
        return {"correct": True, "confidence": 0.0, "reasoning": "Could not parse AI response"}


# -- Main fix function ---------------------------------------------------------


async def fix_lab_result(
    lab_result_id: str,
    document_id: str,
    db: SupabaseClient,
    user_id: str | None = None,
) -> LabResultSuggestion:
    """Re-verify a single lab result against its source page image."""

    # 1. Fetch lab result (include normalized fields)
    rows = await db.query("lab_results", {
        "select": "id,test_name,value,unit,reference_min,reference_max,is_abnormal,ai_notes,normalized_value,canonical_unit,original_reference_min,original_reference_max",
        "id": f"eq.{lab_result_id}",
    })
    if not rows:
        raise ValueError(f"Lab result {lab_result_id} not found")
    lr = rows[0]

    # 2. Fetch extraction_source to find which page this test is on
    sources = await db.query("extraction_sources", {
        "select": "page_number",
        "entity_id": f"eq.{lab_result_id}",
        "entity_type": "eq.lab_result",
        "limit": "1",
    })

    # Default to page 0 if no extraction source
    page_number = sources[0]["page_number"] if sources else 0

    # 3. Fetch document to get file_path
    doc = await db.get_document(document_id)
    if not doc:
        raise ValueError(f"Document {document_id} not found")

    file_path = doc.get("file_path", "")
    file_format = doc.get("file_format", "pdf")
    mime_type = _FORMAT_TO_MIME.get(file_format, "application/pdf")

    # 4. Download file
    file_bytes = await db.download_file("documents", file_path)

    # 5. Get full page image (not cropped — let AI find the test by name)
    if mime_type == "application/pdf":
        page_png, _w, _h = _pdf_page_to_png(file_bytes, page_number, dpi=200)
    elif is_image(mime_type):
        page_png = file_bytes
    else:
        return LabResultSuggestion(
            lab_result_id=lab_result_id,
            current_value=lr.get("value"),
            current_unit=lr.get("unit"),
            current_ref_min=lr.get("reference_min"),
            current_ref_max=lr.get("reference_max"),
            confidence=0.0,
            reasoning="Unsupported file format for AI verification",
        )

    # 6. Call Gemini Vision via LiteLLM
    # If normalized, pass original (pre-normalization) ref range as raw,
    # and current ref range as normalized
    has_normalized = lr.get("normalized_value") is not None
    raw_ref_min = lr.get("original_reference_min") if has_normalized else lr.get("reference_min")
    raw_ref_max = lr.get("original_reference_max") if has_normalized else lr.get("reference_max")

    result = await _verify_with_gemini(
        page_png,
        test_name=lr.get("test_name", ""),
        current_value=lr.get("value"),
        current_unit=lr.get("unit"),
        current_ref_min=raw_ref_min,
        current_ref_max=raw_ref_max,
        ai_notes=lr.get("ai_notes"),
        user_id=user_id,
        normalized_value=lr.get("normalized_value"),
        canonical_unit=lr.get("canonical_unit"),
        normalized_ref_min=lr.get("reference_min") if has_normalized else None,
        normalized_ref_max=lr.get("reference_max") if has_normalized else None,
    )

    # 7. Build suggestion
    # Use raw (pre-normalization) values for comparison so the AI's raw output
    # doesn't produce false diffs against normalized DB values.
    # e.g. AI returns ref 0.35 (raw L/L), DB has 35 (normalized %) — same value.
    if result.get("correct"):
        return LabResultSuggestion(
            lab_result_id=lab_result_id,
            current_value=lr.get("value"),
            suggested_value=lr.get("value"),
            current_unit=lr.get("unit"),
            suggested_unit=lr.get("unit"),
            current_ref_min=raw_ref_min,
            suggested_ref_min=raw_ref_min,
            current_ref_max=raw_ref_max,
            suggested_ref_max=raw_ref_max,
            confidence=result.get("confidence", 1.0),
            reasoning=result.get("reasoning", "Values are correct"),
        )

    # AI returned corrections — compare against raw values
    sug_ref_min = result.get("reference_min")
    sug_ref_max = result.get("reference_max")

    # If AI's suggested ref matches the raw ref (just trailing zeros difference),
    # don't treat as a change — use the raw value as-is
    def _close(a: float | None, b: float | None) -> bool:
        if a is None and b is None:
            return True
        if a is None or b is None:
            return False
        return abs(a - b) < 1e-6

    if _close(sug_ref_min, raw_ref_min):
        sug_ref_min = raw_ref_min
    if _close(sug_ref_max, raw_ref_max):
        sug_ref_max = raw_ref_max

    return LabResultSuggestion(
        lab_result_id=lab_result_id,
        current_value=lr.get("value"),
        suggested_value=result.get("value"),
        current_unit=lr.get("unit"),
        suggested_unit=result.get("unit"),
        current_ref_min=raw_ref_min,
        suggested_ref_min=sug_ref_min,
        current_ref_max=raw_ref_max,
        suggested_ref_max=sug_ref_max,
        suggested_is_abnormal=result.get("is_abnormal"),
        confidence=result.get("confidence", 0.0),
        reasoning=result.get("reasoning", ""),
    )


async def fix_lab_results_batch(
    document_id: str,
    lab_result_ids: list[str],
    db: SupabaseClient,
    user_id: str | None = None,
) -> list[LabResultSuggestion]:
    """Re-verify multiple lab results in parallel."""
    tasks = [
        fix_lab_result(lr_id, document_id, db, user_id=user_id)
        for lr_id in lab_result_ids
    ]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    suggestions: list[LabResultSuggestion] = []
    for i, result in enumerate(results):
        if isinstance(result, Exception):
            logger.error("fix_lab_result_failed", lab_result_id=lab_result_ids[i], error=str(result))
            suggestions.append(LabResultSuggestion(
                lab_result_id=lab_result_ids[i],
                confidence=0.0,
                reasoning=f"Error: {result}",
            ))
        else:
            suggestions.append(result)

    return suggestions
