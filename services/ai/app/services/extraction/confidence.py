"""Confidence policy for pipeline v2.1.

Uses alignment_status from langextract + normalization mapping_method
instead of the complex scoring formula from v1.

For LLM flow (no alignment_status), bases confidence on source_text verification.

Confidence tiers:
  - HIGH (>=0.85): MATCH_EXACT + static_map -> auto-accept
  - MEDIUM (0.60-0.85): MATCH_FUZZY or llm_verified -> show with warning
  - LOW (<0.60): No alignment or needs_review -> flag for review
"""

import structlog

from app.models.health_data import ExtractedLabResult, HealthDataExtraction

logger = structlog.get_logger()

HIGH_CONFIDENCE_THRESHOLD = 0.85
MEDIUM_CONFIDENCE_THRESHOLD = 0.60


def score_lab_result(result: ExtractedLabResult) -> float:
    """Calculate confidence score using alignment_status + normalization quality."""
    score = result.extraction_confidence

    # Boost: successfully normalized via static map (highest trust)
    if result.mapping_method == "static_map":
        score = min(1.0, score + 0.05)

    # Boost: has reference range (more context = more trustworthy)
    if result.reference_min is not None or result.reference_max is not None:
        score = min(1.0, score + 0.03)

    # Boost: has source reference with char_interval
    if result.source is not None:
        score = min(1.0, score + 0.02)

    # Penalty: no unit
    if not result.unit or result.unit.strip() == "":
        score = max(0.0, score - 0.15)

    # Penalty: value is 0 (likely a parse failure)
    if result.value == 0:
        score = max(0.0, score - 0.20)

    # Penalty: very short test name
    if len(result.test_name) < 2:
        score = max(0.0, score - 0.30)

    # Penalty: needs_review from normalizer
    if result.mapping_method == "needs_review":
        score = max(0.0, score - 0.10)

    return round(score, 2)


def apply_confidence_policy(extraction: HealthDataExtraction) -> dict[str, list[str]]:
    """Apply confidence policy to all extracted entities.

    Modifies extraction_confidence in-place.
    Returns dict of entity indices that need review, grouped by reason.
    """
    needs_review: dict[str, list[str]] = {"low_confidence": [], "medium_confidence": []}

    for i, result in enumerate(extraction.lab_results):
        result.extraction_confidence = score_lab_result(result)

        if result.extraction_confidence < MEDIUM_CONFIDENCE_THRESHOLD:
            needs_review["low_confidence"].append(f"lab_result_{i}")
        elif result.extraction_confidence < HIGH_CONFIDENCE_THRESHOLD:
            needs_review["medium_confidence"].append(f"lab_result_{i}")

    return needs_review
