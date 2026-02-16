"""Confidence scoring and review policy for extracted entities."""

import structlog

from app.models.health_data import ExtractedLabResult, HealthDataExtraction

logger = structlog.get_logger()

# Confidence tiers
HIGH_CONFIDENCE_THRESHOLD = 0.85
MEDIUM_CONFIDENCE_THRESHOLD = 0.60


def score_lab_result(result: ExtractedLabResult) -> float:
    """Calculate confidence score for a lab result based on heuristics."""
    score = result.extraction_confidence

    # Boost: has reference range
    if result.reference_min is not None or result.reference_max is not None:
        score = min(1.0, score + 0.05)

    # Boost: has source reference (we found it in the document)
    if result.source is not None:
        score = min(1.0, score + 0.05)

    # Penalty: no unit
    if not result.unit or result.unit.strip() == "":
        score = max(0.0, score - 0.15)

    # Penalty: value is 0 (likely a parse failure)
    if result.value == 0:
        score = max(0.0, score - 0.20)

    # Penalty: very short test name (likely garbage)
    if len(result.test_name) < 2:
        score = max(0.0, score - 0.30)

    return round(score, 2)


def apply_confidence_policy(extraction: HealthDataExtraction) -> dict[str, list[str]]:
    """Apply confidence policy to all extracted entities.

    Returns dict of entity IDs that need review, grouped by reason.
    Modifies extraction_confidence in-place.
    """
    needs_review: dict[str, list[str]] = {"low_confidence": [], "medium_confidence": []}

    for i, result in enumerate(extraction.lab_results):
        result.extraction_confidence = score_lab_result(result)

        if result.extraction_confidence < MEDIUM_CONFIDENCE_THRESHOLD:
            needs_review["low_confidence"].append(f"lab_result_{i}")
        elif result.extraction_confidence < HIGH_CONFIDENCE_THRESHOLD:
            needs_review["medium_confidence"].append(f"lab_result_{i}")

    return needs_review


def merge_extractions(
    flow_a: HealthDataExtraction | None,
    flow_b: HealthDataExtraction | None,
) -> tuple[HealthDataExtraction, list[str]]:
    """Merge results from two extraction flows, flagging conflicts.

    Returns (merged_extraction, conflict_descriptions).
    """
    if flow_a is None and flow_b is None:
        return HealthDataExtraction(), []
    if flow_a is None:
        return flow_b, []  # type: ignore
    if flow_b is None:
        return flow_a, []

    conflicts = []
    merged = HealthDataExtraction(
        summary=flow_a.summary or flow_b.summary,
        extracted_text=flow_a.extracted_text or flow_b.extracted_text,
        document_type=flow_a.document_type or flow_b.document_type,
        page_count=max(flow_a.page_count, flow_b.page_count),
    )

    # Merge lab results — use Flow A as primary, add unique from Flow B
    a_tests = {(r.test_name.lower(), r.value) for r in flow_a.lab_results}
    merged.lab_results = list(flow_a.lab_results)

    for b_result in flow_b.lab_results:
        key = (b_result.test_name.lower(), b_result.value)
        if key not in a_tests:
            # Check for same test, different value (conflict)
            matching_a = [
                r for r in flow_a.lab_results if r.test_name.lower() == b_result.test_name.lower()
            ]
            if matching_a and matching_a[0].value != b_result.value:
                conflicts.append(
                    f"Lab result conflict: {b_result.test_name} "
                    f"Flow A={matching_a[0].value}, Flow B={b_result.value}"
                )
                # Keep both, mark for review
                b_result.extraction_confidence = min(b_result.extraction_confidence, 0.50)
            merged.lab_results.append(b_result)

    # Merge vitals, medications, diagnoses (simpler — just deduplicate)
    merged.vital_signs = flow_a.vital_signs + [
        v
        for v in flow_b.vital_signs
        if not any(
            a.vital_type == v.vital_type and a.value_primary == v.value_primary
            for a in flow_a.vital_signs
        )
    ]

    merged.medications = flow_a.medications + [
        m
        for m in flow_b.medications
        if not any(a.name.lower() == m.name.lower() for a in flow_a.medications)
    ]

    merged.diagnoses = flow_a.diagnoses + [
        d
        for d in flow_b.diagnoses
        if not any(a.name.lower() == d.name.lower() for a in flow_a.diagnoses)
    ]

    return merged, conflicts
