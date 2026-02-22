"""Validator — confidence scoring and review flagging.

Confidence formula:
  base = 0.50 (regex) or 0.35 (llm) or 0.65 (both)
  + 0.20 if mapping_method is "exact" or "synonym"
  + 0.10 if mapping_method is "fuzzy"
  + 0.05 if has reference range
  + 0.05 if has source reference (bbox/char)
  + 0.05 if value is numeric
  - 0.15 if no unit
  - 0.20 if value == 0 (placeholder)
  - 0.10 if unmapped

Tiers: ≥0.85 HIGH, 0.60-0.84 MEDIUM, <0.60 LOW
"""

import structlog

from app.models.entities import NormalizedEntity, ValidatedEntity
from app.models.pipeline import ValidationResult

logger = structlog.get_logger()


def validate_entities(entities: list[NormalizedEntity]) -> ValidationResult:
    """Score confidence and flag entities for review."""
    validated: list[ValidatedEntity] = []

    for entity in entities:
        v = ValidatedEntity(**entity.model_dump())
        score, reasons = _compute_confidence(entity)

        v.final_confidence = round(min(max(score, 0.0), 1.0), 2)

        if v.final_confidence >= 0.85:
            v.confidence_tier = "HIGH"
        elif v.final_confidence >= 0.60:
            v.confidence_tier = "MEDIUM"
        else:
            v.confidence_tier = "LOW"

        v.needs_review = v.confidence_tier == "LOW" or entity.mapping_method == "unmapped"
        v.review_reasons = reasons

        validated.append(v)

    result = ValidationResult(
        entities=validated,
        high_confidence_count=sum(1 for v in validated if v.confidence_tier == "HIGH"),
        medium_confidence_count=sum(1 for v in validated if v.confidence_tier == "MEDIUM"),
        low_confidence_count=sum(1 for v in validated if v.confidence_tier == "LOW"),
        needs_review_count=sum(1 for v in validated if v.needs_review),
    )

    logger.info(
        "validation_complete",
        total=len(validated),
        high=result.high_confidence_count,
        medium=result.medium_confidence_count,
        low=result.low_confidence_count,
        review=result.needs_review_count,
    )
    return result


def _compute_confidence(entity: NormalizedEntity) -> tuple[float, list[str]]:
    """Compute final confidence score and collect review reasons."""
    reasons: list[str] = []

    # Base score from extraction method
    base = {
        "regex": 0.50,
        "llm": 0.35,
        "both": 0.65,
    }.get(entity.extraction_method, 0.35)

    score = base

    # Mapping quality bonuses
    if entity.mapping_method in ("exact",):
        score += 0.20
    elif entity.mapping_method == "fuzzy":
        score += 0.10
    elif entity.mapping_method == "llm":
        score += 0.05
    elif entity.mapping_method == "unmapped":
        score -= 0.10
        reasons.append("unmapped_entity")
    elif entity.mapping_method == "passthrough":
        score += 0.10  # Vital signs pass through

    # Has reference range
    if entity.reference_min is not None and entity.reference_max is not None:
        score += 0.05

    # Has source text
    if entity.source_text:
        score += 0.05

    # Value is numeric (not a placeholder)
    if entity.value is not None and entity.value != 0.0:
        score += 0.05
    elif entity.value == 0.0 and entity.raw_value_text:
        score -= 0.20
        reasons.append("placeholder_value")

    # No unit penalty
    if entity.entity_type == "lab_result" and not entity.unit:
        score -= 0.15
        reasons.append("missing_unit")

    return score, reasons
