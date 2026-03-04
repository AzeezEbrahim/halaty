"""Fix Review — AI re-verification of flagged lab results.

Sends the full page image to Gemini Vision and asks it to find the specific
test by name, then verify/correct the extracted values.
"""

import asyncio
import io
import json

import structlog
from PIL import Image

from app.config import settings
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


# ── Gemini Vision call ───────────────────────────────────────────────────


async def _verify_with_gemini(
    page_png: bytes,
    test_name: str,
    current_value: float | None,
    current_unit: str | None,
    current_ref_min: float | None,
    current_ref_max: float | None,
    ai_notes: str | None,
) -> dict:
    """Send full page image + test name to Gemini Vision for re-verification.

    Uses the full page so the AI can locate the correct test row by name,
    avoiding bbox mapping errors.
    """
    from google import genai

    if not settings.gemini_api_key:
        raise RuntimeError("Gemini API key not configured")

    prompt = (
        "You are verifying extracted lab results from a medical document.\n"
        f'Find the test named "{test_name}" in this page image.\n\n'
        "Current extracted values:\n"
        f"- Test: {test_name}\n"
        f"- Value: {current_value} {current_unit or ''}\n"
        f"- Reference range: {current_ref_min or '—'} – {current_ref_max or '—'}\n"
    )
    if ai_notes:
        prompt += f"- Known issue: {ai_notes}\n"

    prompt += (
        "\nInstructions:\n"
        f'1. Scan the page and find the row for "{test_name}" (or the closest matching test name)\n'
        "2. Read the actual value, unit, and reference range from the image\n"
        "3. Compare with the current extracted values above\n"
        "4. Return ONLY valid JSON (no markdown fencing):\n"
        '{"value": <number or null>, "unit": "<string or null>", '
        '"reference_min": <number or null>, "reference_max": <number or null>, '
        '"is_abnormal": <bool>, "confidence": <0.0-1.0>, "reasoning": "<string>"}\n'
        "If the current values are already correct, return: "
        '{"correct": true, "confidence": 1.0, "reasoning": "Values match image"}\n'
        "If you cannot find this test on the page, return: "
        '{"correct": true, "confidence": 0.0, "reasoning": "Test not found on this page"}'
    )

    client = genai.Client(api_key=settings.gemini_api_key)
    image_part = genai.types.Part.from_bytes(data=page_png, mime_type="image/png")
    text_part = genai.types.Part.from_text(text=prompt)

    response = await client.aio.models.generate_content(
        model=settings.gemini_model,
        contents=[genai.types.Content(parts=[image_part, text_part])],
    )

    raw = (response.text or "").strip()
    # Strip markdown fencing if present
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[-1]
        if raw.endswith("```"):
            raw = raw[:-3].strip()

    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        logger.warning("gemini_fix_parse_failed", raw=raw[:300])
        return {"correct": True, "confidence": 0.0, "reasoning": "Could not parse AI response"}


# ── Main fix function ────────────────────────────────────────────────────


async def fix_lab_result(
    lab_result_id: str,
    document_id: str,
    db: SupabaseClient,
) -> LabResultSuggestion:
    """Re-verify a single lab result against its source page image."""

    # 1. Fetch lab result
    rows = await db.query("lab_results", {
        "select": "id,test_name,value,unit,reference_min,reference_max,is_abnormal,ai_notes",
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

    # 6. Call Gemini Vision with full page
    result = await _verify_with_gemini(
        page_png,
        test_name=lr.get("test_name", ""),
        current_value=lr.get("value"),
        current_unit=lr.get("unit"),
        current_ref_min=lr.get("reference_min"),
        current_ref_max=lr.get("reference_max"),
        ai_notes=lr.get("ai_notes"),
    )

    # 7. Build suggestion
    if result.get("correct"):
        return LabResultSuggestion(
            lab_result_id=lab_result_id,
            current_value=lr.get("value"),
            suggested_value=lr.get("value"),
            current_unit=lr.get("unit"),
            suggested_unit=lr.get("unit"),
            current_ref_min=lr.get("reference_min"),
            suggested_ref_min=lr.get("reference_min"),
            current_ref_max=lr.get("reference_max"),
            suggested_ref_max=lr.get("reference_max"),
            confidence=result.get("confidence", 1.0),
            reasoning=result.get("reasoning", "Values are correct"),
        )

    return LabResultSuggestion(
        lab_result_id=lab_result_id,
        current_value=lr.get("value"),
        suggested_value=result.get("value"),
        current_unit=lr.get("unit"),
        suggested_unit=result.get("unit"),
        current_ref_min=lr.get("reference_min"),
        suggested_ref_min=result.get("reference_min"),
        current_ref_max=lr.get("reference_max"),
        suggested_ref_max=result.get("reference_max"),
        suggested_is_abnormal=result.get("is_abnormal"),
        confidence=result.get("confidence", 0.0),
        reasoning=result.get("reasoning", ""),
    )


async def fix_lab_results_batch(
    document_id: str,
    lab_result_ids: list[str],
    db: SupabaseClient,
) -> list[LabResultSuggestion]:
    """Re-verify multiple lab results in parallel."""
    tasks = [
        fix_lab_result(lr_id, document_id, db)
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
