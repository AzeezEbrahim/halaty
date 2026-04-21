"""Layer 4b: Targeted vision — post-canonical per-page verification.

Only runs for Tier 3 (LLM-mapped) or unmapped labs after canonical mapping.
Renders individual pages, asks Gemini to verify specific tests on that page.
Skips entirely when all labs are Tier 1 (alias-mapped) — zero cost.
"""

import asyncio
import json

import structlog

from app.models.extraction import ExtractionResult, ExtractionSourceEntity
from app.pipeline.layers.ingestion import is_image
from app.pipeline.layers.ocr import _pdf_page_to_png
from app.services.llm_client import MultiLLMClient

logger = structlog.get_logger()


def _build_verify_prompt(test_name: str, value: float | None, unit: str | None) -> str:
    """Build a targeted verification prompt for a single test."""
    return (
        "You are verifying extracted lab results from a medical document.\n"
        f'Find the test named "{test_name}" in this page image.\n\n'
        "Current extracted values:\n"
        f"- Test: {test_name}\n"
        f"- Value: {value} {unit or ''}\n\n"
        "Instructions:\n"
        f'1. Scan the page and find the row for "{test_name}" (or the closest matching test name)\n'
        "2. Read the actual value, unit, and reference range from the image\n"
        "3. Compare with the current extracted values above\n"
        "4. Return ONLY valid JSON (no markdown fencing):\n"
        '{"test_name": "<exact name from document>", "value": <number or null>, '
        '"unit": "<string or null>", '
        '"reference_min": <number or null>, "reference_max": <number or null>, '
        '"is_abnormal": <bool>, "confidence": <0.0-1.0>, "reasoning": "<string>"}\n'
        "If the current values are already correct, return: "
        '{"correct": true, "confidence": 1.0, "reasoning": "Values match image"}\n'
        "If you cannot find this test on the page, return: "
        '{"correct": true, "confidence": 0.0, "reasoning": "Test not found on this page"}'
    )


async def _verify_single_lab(
    page_png: bytes,
    lab_index: int,
    test_name: str,
    value: float | None,
    unit: str | None,
    llm: MultiLLMClient,
    user_id: str | None = None,
) -> tuple[int, dict]:
    """Verify a single lab against a page image. Returns (lab_index, result_dict)."""
    prompt = _build_verify_prompt(test_name, value, unit)

    try:
        raw = await llm.chat_completion_vision(
            image_bytes=page_png,
            mime_type="image/png",
            prompt=prompt,
            max_tokens=1000,
            temperature=0.1,
            user=user_id,
        )

        raw = raw.strip()
        if raw.startswith("```"):
            raw = raw.split("\n", 1)[-1]
            if raw.endswith("```"):
                raw = raw[:-3].strip()

        result = json.loads(raw)
        return lab_index, result

    except json.JSONDecodeError:
        logger.warning("targeted_vision_parse_failed", test=test_name, raw=raw[:300] if raw else "")
        return lab_index, {"correct": True, "confidence": 0.0, "reasoning": "Parse failed"}
    except Exception as e:
        logger.warning("targeted_vision_call_failed", test=test_name, error=str(e))
        return lab_index, {"correct": True, "confidence": 0.0, "reasoning": f"Vision call failed: {e}"}


def _get_page_for_lab(
    lab_index: int,
    extraction_sources: list[ExtractionSourceEntity],
) -> int:
    """Find the page number for a lab result by its index in the extraction sources."""
    for src in extraction_sources:
        if src.entity_type == "lab_result" and src.entity_index == lab_index:
            return src.page_number if src.page_number is not None else 0
    return 0


async def run_targeted_vision(
    extraction_result: ExtractionResult,
    file_bytes: bytes,
    mime_type: str,
    llm: MultiLLMClient,
    user_id: str | None = None,
) -> tuple[ExtractionResult, dict]:
    """Layer 4b: Targeted vision verification for Tier 3/unmapped labs only.

    Returns (updated_result, stats_dict).
    """
    # 1. Find labs that need vision verification
    target_indices: list[int] = []
    for i, lab in enumerate(extraction_result.lab_results):
        if lab.mapping_method in ("llm", None) or (lab.needs_review and not lab.canonical_name):
            target_indices.append(i)

    if not target_indices:
        return extraction_result, {"skipped": True, "reason": "no_tier3_or_unmapped"}

    # 2. Group by page number
    page_labs: dict[int, list[int]] = {}  # page_number -> [lab_indices]
    for idx in target_indices:
        page = _get_page_for_lab(idx, extraction_result.extraction_sources)
        page_labs.setdefault(page, []).append(idx)

    # 3. Render pages and verify
    is_pdf = mime_type == "application/pdf"
    page_cache: dict[int, bytes] = {}
    verified = 0
    corrected = 0
    names_changed = 0

    # Render all needed pages
    for page_num in page_labs:
        if is_pdf:
            try:
                png_bytes, _w, _h = await asyncio.to_thread(
                    _pdf_page_to_png, file_bytes, page_num, dpi=200
                )
                page_cache[page_num] = png_bytes
            except Exception as e:
                logger.warning("targeted_vision_render_failed", page=page_num, error=str(e))
        elif is_image(mime_type):
            page_cache[page_num] = file_bytes

    # 4. Run verifications in parallel (all labs across all pages)
    tasks = []
    for page_num, lab_indices in page_labs.items():
        page_png = page_cache.get(page_num)
        if not page_png:
            continue
        for idx in lab_indices:
            lab = extraction_result.lab_results[idx]
            tasks.append(_verify_single_lab(
                page_png=page_png,
                lab_index=idx,
                test_name=lab.test_name,
                value=lab.value,
                unit=lab.unit,
                llm=llm,
                user_id=user_id,
            ))

    if not tasks:
        return extraction_result, {"skipped": True, "reason": "no_renderable_pages"}

    results = await asyncio.gather(*tasks, return_exceptions=True)

    # 5. Apply corrections
    for result in results:
        if isinstance(result, Exception):
            logger.warning("targeted_vision_task_failed", error=str(result))
            continue

        idx, data = result
        verified += 1

        if data.get("correct"):
            continue

        confidence = data.get("confidence", 0.0)
        if confidence < 0.7:
            continue

        lab = extraction_result.lab_results[idx]
        changed = False

        # Correct value
        if data.get("value") is not None and data["value"] != lab.value:
            lab.value = data["value"]
            changed = True

        # Correct unit
        if data.get("unit") and data["unit"] != lab.unit:
            lab.unit = data["unit"]
            changed = True

        # Correct reference range
        if data.get("reference_min") is not None and data["reference_min"] != lab.reference_min:
            lab.reference_min = data["reference_min"]
            changed = True
        if data.get("reference_max") is not None and data["reference_max"] != lab.reference_max:
            lab.reference_max = data["reference_max"]
            changed = True

        # Correct test name
        vision_name = data.get("test_name")
        if vision_name and vision_name != lab.test_name and confidence >= 0.8:
            lab.test_name = vision_name
            names_changed += 1
            changed = True

        # Update abnormal flag
        if data.get("is_abnormal") is not None:
            lab.is_abnormal = data["is_abnormal"]

        if changed:
            corrected += 1
            lab.ai_notes = (
                f"{lab.ai_notes}; Vision corrected (conf={confidence:.1f})"
                if lab.ai_notes
                else f"Vision corrected (conf={confidence:.1f})"
            )

    logger.info(
        "targeted_vision_complete",
        targets=len(target_indices),
        verified=verified,
        corrected=corrected,
        names_changed=names_changed,
    )

    return extraction_result, {
        "skipped": False,
        "targets": len(target_indices),
        "verified": verified,
        "corrected": corrected,
        "names_changed": names_changed,
    }
