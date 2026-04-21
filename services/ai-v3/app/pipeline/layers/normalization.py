"""Layer 5: Unit conversion + abnormal detection.

Two-pass approach:
  Pass 1 (deterministic): DB metadata → static dict → equivalence groups
  Pass 2 (LLM fallback): batch unknown conversions → write results back to DB
  Pass 3: Abnormality detection

Runs AFTER canonical mapping so canonical_name + concept_metadata are available.
"""

import re

import structlog

from app.models.extraction import ExtractionResult
from app.prompts.conversion import build_conversion_messages
from app.services.llm_client import MultiLLMClient, _extract_json
from app.services.supabase_client import SupabaseClient
from app.utils.unit_converter import (
    check_abnormal,
    check_plausibility,
    convert_value,
    normalize_unit_str,
    units_equivalent,
)

logger = structlog.get_logger()

# Common lab unit patterns to find in raw PaddleOCR text
_UNIT_PATTERN = re.compile(
    r"""
    (?:x?\s*10\s*[\^]?\s*[0-9]+\s*/\s*[a-zA-Z]+)       # x10^9/L, 10^3/uL
    |(?:[a-zA-Z]+/[a-zA-Z0-9.^]+(?:/[a-zA-Z0-9.^]+)?)  # mg/dL, mL/min/1.73m2
    |(?:[a-zA-Z]{1,5}\s*/\s*[a-zA-Z]{1,5})              # g / dL with spaces
    |(?:%|percent)
    """,
    re.VERBOSE | re.IGNORECASE,
)


def _extract_unit_from_row(row_text: str, test_name: str) -> str | None:
    """Try to extract a unit string from PaddleOCR row text."""
    if not row_text:
        return None
    # Remove the test name to avoid matching it as a unit
    cleaned = row_text.replace(test_name, "", 1) if test_name else row_text
    # Remove numbers that look like values (standalone numbers with optional decimals)
    cleaned = re.sub(r"\b\d+\.?\d*\b", " ", cleaned)
    matches = _UNIT_PATTERN.findall(cleaned)
    if matches:
        # Return the longest match (most specific unit)
        return max(matches, key=len).strip()
    return None


async def run_normalization(
    result: ExtractionResult,
    db: SupabaseClient | None = None,
    llm: MultiLLMClient | None = None,
    user_id: str | None = None,
) -> ExtractionResult:
    """Normalize lab result units and detect abnormal/critical values.

    Two-pass: deterministic first, then LLM batch fallback for unknowns.
    """
    normalized_count = 0
    abnormal_count = 0

    # ── Pass 1: Deterministic conversion ─────────────────────────────────
    # Collect unknowns for Pass 2 LLM batch
    unknown_conversions: list[tuple[int, str, str, str, str | None]] = []
    # (lab_index, lookup_name, from_unit, canonical_unit, concept_id)

    for i, lab in enumerate(result.lab_results):
        if lab.value is None:
            continue

        # Use canonical_name (from canonical mapping) for reliable lookup, fallback to test_name
        lookup_name = lab.canonical_name or lab.test_name

        # Try unit conversion
        if lab.unit:
            db_conversions = (lab.concept_metadata or {}).get("unit_conversions")
            converted, canonical_unit = convert_value(
                lab.value, lab.unit, lookup_name, db_conversions,
                target_unit=lab.canonical_unit,
            )
            if converted is not None:
                _apply_conversion(lab, converted, canonical_unit)
                normalized_count += 1
            elif lab.paddle_row_text and lab.canonical_unit:
                # Fallback: try extracting unit from PaddleOCR row text
                paddle_unit = _extract_unit_from_row(lab.paddle_row_text, lab.test_name)
                if paddle_unit:
                    converted2, canonical_unit2 = convert_value(
                        lab.value, paddle_unit, lookup_name, db_conversions,
                        target_unit=lab.canonical_unit,
                    )
                    if converted2 is not None:
                        _apply_conversion(lab, converted2, canonical_unit2)
                        normalized_count += 1
                        note = f"Unit from PaddleOCR row: '{paddle_unit}' (GLM had '{lab.unit}')"
                        lab.ai_notes = f"{lab.ai_notes}; {note}" if lab.ai_notes else note
                    elif lab.unit and lab.canonical_unit:
                        # Still failed — collect for LLM batch
                        from_norm = normalize_unit_str(lab.unit)
                        to_norm = normalize_unit_str(lab.canonical_unit)
                        if from_norm and to_norm and from_norm != to_norm:
                            unknown_conversions.append(
                                (i, lookup_name, lab.unit, lab.canonical_unit, lab.concept_id)
                            )
            elif lab.unit and lab.canonical_unit:
                # Conversion failed, no paddle fallback — collect for LLM batch
                from_norm = normalize_unit_str(lab.unit)
                to_norm = normalize_unit_str(lab.canonical_unit)
                if from_norm and to_norm and from_norm != to_norm:
                    unknown_conversions.append(
                        (i, lookup_name, lab.unit, lab.canonical_unit, lab.concept_id)
                    )

    # ── Pass 1.1: Same-unit passthrough ──────────────────────────────────
    # Ensure normalized_value is set even when no conversion was needed,
    # so the UI can display ref ranges consistently.
    for lab in result.lab_results:
        if lab.normalized_value is not None or lab.value is None:
            continue
        if lab.unit and lab.canonical_unit:
            from_norm = normalize_unit_str(lab.unit)
            to_norm = normalize_unit_str(lab.canonical_unit)
            if from_norm == to_norm or units_equivalent(from_norm, to_norm):
                lab.normalized_value = lab.value
                normalized_count += 1

    # ── Pass 1.5: Unitless ratio→% heuristic ────────────────────────────
    # For percentage tests where value is clearly a ratio (0 < v < 1)
    for lab in result.lab_results:
        if lab.normalized_value is not None or lab.value is None:
            continue  # Already converted or no value
        if lab.canonical_unit == "%" and 0 < lab.value < 1:
            _apply_conversion(lab, lab.value * 100, "%")
            note = "Heuristic: value < 1 for % test, assumed ratio→%"
            lab.ai_notes = f"{lab.ai_notes}; {note}" if lab.ai_notes else note
            lab.needs_review = True
            normalized_count += 1

    # ── Pass 2: LLM batch fallback for unknowns ─────────────────────────
    resolved_indices: set[int] = set()
    if unknown_conversions and llm:
        resolved_indices = await _llm_batch_convert(
            result, unknown_conversions, db, llm, user_id=user_id
        )
        normalized_count += len(resolved_indices)

    # Flag labs that still have unconverted units after all passes
    for lab_idx, lookup_name, from_unit, canonical_unit, _cid in unknown_conversions:
        if lab_idx in resolved_indices:
            continue
        lab = result.lab_results[lab_idx]
        lab.needs_review = True
        note = f"Unit mismatch: extracted '{from_unit}', expected '{canonical_unit}' for {lookup_name}"
        lab.ai_notes = f"{lab.ai_notes}; {note}" if lab.ai_notes else note

    # ── Pass 3: Plausibility + abnormality detection ─────────────────────
    for lab in result.lab_results:
        if lab.value is None:
            continue

        lookup_name = lab.canonical_name or lab.test_name
        db_ranges = (lab.concept_metadata or {}).get("normal_ranges")

        # Check plausibility before abnormality
        check_value = lab.normalized_value if lab.normalized_value is not None else lab.value
        if check_value is not None:
            if not check_plausibility(check_value, lookup_name, lab.reference_min, lab.reference_max, db_ranges):
                lab.needs_review = True
                note = f"Implausible value: {check_value} {lab.canonical_unit or lab.unit} for {lookup_name}"
                lab.ai_notes = f"{lab.ai_notes}; {note}" if lab.ai_notes else note

            # Check abnormal/critical
            is_abnormal, is_critical = check_abnormal(
                value=check_value,
                test_name=lookup_name,
                ref_min=lab.reference_min,
                ref_max=lab.reference_max,
                db_ranges=db_ranges,
            )
            lab.is_abnormal = is_abnormal
            lab.is_critical = is_critical
            if is_abnormal:
                abnormal_count += 1

        # Populate db_reference_min/max if document has no reference range
        # but concept metadata has normal_ranges
        if lab.reference_min is None and lab.reference_max is None:
            if db_ranges and isinstance(db_ranges, dict):
                # Use default range (could be enhanced to use sex-specific later)
                default_range = db_ranges.get("default")
                if default_range and isinstance(default_range, list) and len(default_range) >= 2:
                    lab.db_reference_min = float(default_range[0])
                    lab.db_reference_max = float(default_range[1])

    logger.info(
        "normalization_complete",
        total_labs=len(result.lab_results),
        normalized=normalized_count,
        abnormal=abnormal_count,
    )

    return result


def _apply_conversion(lab, converted: float, canonical_unit: str) -> None:
    """Apply a unit conversion to a lab result, including reference ranges.

    Saves original reference range before converting so the raw values
    can be displayed alongside the normalized values in the UI.
    """
    lab.normalized_value = converted
    lab.canonical_unit = canonical_unit

    # Save original reference range before converting
    if lab.original_reference_min is None and lab.reference_min is not None:
        lab.original_reference_min = lab.reference_min
    if lab.original_reference_max is None and lab.reference_max is not None:
        lab.original_reference_max = lab.reference_max

    # Convert reference ranges using the same factor
    if lab.value != 0:
        factor = converted / lab.value
        if lab.reference_min is not None:
            lab.reference_min = round(lab.reference_min * factor, 6)
        if lab.reference_max is not None:
            lab.reference_max = round(lab.reference_max * factor, 6)


async def _llm_batch_convert(
    result: ExtractionResult,
    unknowns: list[tuple[int, str, str, str, str | None]],
    db: SupabaseClient | None,
    llm: MultiLLMClient,
    user_id: str | None = None,
) -> set[int]:
    """Batch unknown conversions via single LLM call, write results back to DB.

    Returns set of lab indices that were successfully converted.
    """
    # Deduplicate by (name, from_unit, to_unit)
    seen: dict[tuple[str, str, str], list[tuple[int, str | None]]] = {}
    for lab_idx, name, from_unit, to_unit, concept_id in unknowns:
        dedup_key = (name.lower(), normalize_unit_str(from_unit), normalize_unit_str(to_unit))
        if dedup_key not in seen:
            seen[dedup_key] = []
        seen[dedup_key].append((lab_idx, concept_id))

    # Build LLM request
    unique_unknowns = [(name, from_u, to_u) for name, from_u, to_u in seen.keys()]
    if not unique_unknowns:
        return set()

    logger.info("normalization_llm_batch", count=len(unique_unknowns))

    try:
        messages = build_conversion_messages(unique_unknowns)
        content = await llm.chat_completion(
            messages=messages,
            provider="gemini",
            max_tokens=1000,
            temperature=0.0,
            user=user_id,
        )

        parsed = _extract_json(content)
        if not parsed or not isinstance(parsed, list):
            logger.warning("normalization_llm_parse_failed", content=content[:200])
            return set()

    except Exception as e:
        logger.warning("normalization_llm_batch_failed", error=str(e))
        return set()

    # Apply results and write back to DB
    resolved: set[int] = set()
    for item in parsed:
        if not isinstance(item, dict):
            continue
        test_name = (item.get("test") or "").lower()
        from_u = normalize_unit_str(item.get("from") or "")
        to_u = normalize_unit_str(item.get("to") or "")
        factor = item.get("factor")

        dedup_key = (test_name, from_u, to_u)
        lab_indices = seen.get(dedup_key)
        if not lab_indices:
            continue

        # Write factor (or null) back to DB concept metadata
        for lab_idx, concept_id in lab_indices:
            if concept_id and db:
                # Cache both success and null (prevents re-asking)
                from_raw = result.lab_results[lab_idx].unit or ""
                from_norm = normalize_unit_str(from_raw)
                await db.update_concept_metadata(
                    concept_id,
                    {"unit_conversions": {from_norm: factor}},
                )

            if factor is not None:
                lab = result.lab_results[lab_idx]
                converted = lab.value * factor
                _apply_conversion(lab, converted, lab.canonical_unit or to_u)
                resolved.add(lab_idx)

    if resolved:
        logger.info("normalization_llm_converted", count=len(resolved))

    return resolved
