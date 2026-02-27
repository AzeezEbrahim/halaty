"""Layer 4: Deterministic unit conversion + abnormal detection.

No LLM involved — pure lookup tables for ~60 common lab tests.
"""

import structlog

from app.models.extraction import ExtractionResult
from app.utils.unit_converter import check_abnormal, convert_value

logger = structlog.get_logger()


def run_normalization(result: ExtractionResult) -> ExtractionResult:
    """Layer 4: Normalize lab result units and detect abnormal/critical values."""
    normalized_count = 0
    abnormal_count = 0

    for lab in result.lab_results:
        if lab.value is None:
            continue

        # Try unit conversion
        if lab.unit:
            converted, canonical_unit = convert_value(lab.value, lab.unit, lab.test_name)
            if converted is not None:
                lab.normalized_value = converted
                lab.canonical_unit = canonical_unit
                normalized_count += 1
            else:
                # No conversion needed/available — use original value
                lab.normalized_value = lab.value
                if canonical_unit:
                    lab.canonical_unit = canonical_unit

        # Check abnormal/critical
        check_value = lab.normalized_value if lab.normalized_value is not None else lab.value
        if check_value is not None:
            is_abnormal, is_critical = check_abnormal(
                value=check_value,
                test_name=lab.canonical_name or lab.test_name,
                ref_min=lab.reference_min,
                ref_max=lab.reference_max,
            )
            lab.is_abnormal = is_abnormal
            lab.is_critical = is_critical
            if is_abnormal:
                abnormal_count += 1

    logger.info(
        "normalization_complete",
        total_labs=len(result.lab_results),
        normalized=normalized_count,
        abnormal=abnormal_count,
    )

    return result
