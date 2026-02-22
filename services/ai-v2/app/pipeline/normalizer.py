"""Normalizer — unit conversion, abnormal detection, critical flagging.

Input: list[MappedEntity]
Output: list[NormalizedEntity]
"""

import json
from pathlib import Path

import structlog

from app.models.entities import MappedEntity, NormalizedEntity

logger = structlog.get_logger()

_DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# Lazy-loaded unit conversion map: canonical_name -> {unit: factor}
_unit_conversions: dict[str, dict[str, float]] | None = None


def _get_unit_conversions() -> dict[str, dict[str, float]]:
    global _unit_conversions
    if _unit_conversions is None:
        path = _DATA_DIR / "canonical_catalog.json"
        with open(path) as f:
            catalog = json.load(f)
        _unit_conversions = {}
        for entry in catalog:
            _unit_conversions[entry["canonical_name"].lower()] = entry.get("unit_conversions", {})
    return _unit_conversions


def normalize_entities(entities: list[MappedEntity]) -> list[NormalizedEntity]:
    """Normalize all mapped entities: convert units, detect abnormal, flag critical."""
    results: list[NormalizedEntity] = []

    for entity in entities:
        normalized = NormalizedEntity(**entity.model_dump())

        if entity.entity_type == "lab_result" and entity.value is not None:
            # Unit conversion
            normalized.normalized_value = _convert_unit(entity)

            # Abnormal detection
            _detect_abnormal(normalized)

            # Critical flagging
            _detect_critical(normalized)

        # Handle non-numeric values
        if entity.raw_value_text and entity.value == 0.0:
            raw_lower = (entity.raw_value_text or "").lower().strip()
            if raw_lower in ("positive", "negative", "reactive", "non-reactive",
                             "detected", "not detected", "present", "absent"):
                normalized.confidence = max(normalized.confidence - 0.10, 0.0)

        results.append(normalized)

    logger.info(
        "normalization_complete",
        total=len(results),
        abnormal=sum(1 for r in results if r.is_abnormal),
        critical=sum(1 for r in results if r.is_critical),
    )
    return results


def _convert_unit(entity: MappedEntity) -> float | None:
    """Convert value to canonical unit if a conversion factor exists."""
    if entity.value is None or entity.canonical_name is None:
        return entity.value

    conversions = _get_unit_conversions()
    unit_map = conversions.get(entity.canonical_name.lower(), {})

    if not unit_map or not entity.unit:
        return entity.value

    # If already in canonical unit, no conversion needed
    if entity.unit == entity.canonical_unit:
        return entity.value

    # Find conversion factor
    factor = unit_map.get(entity.unit)
    if factor is not None and factor != 0:
        return round(entity.value / factor, 6)

    return entity.value


def _detect_abnormal(entity: NormalizedEntity) -> None:
    """Detect if value is abnormal based on reference range or catalog defaults."""
    if entity.value is None:
        return

    value = entity.normalized_value if entity.normalized_value is not None else entity.value

    # Priority 1: Use document-provided reference range
    if entity.reference_min is not None and entity.reference_max is not None:
        if value < entity.reference_min:
            entity.is_abnormal = True
            entity.abnormal_direction = "low"
        elif value > entity.reference_max:
            entity.is_abnormal = True
            entity.abnormal_direction = "high"
        return

    # Priority 2: Use catalog normal_ranges
    if entity.normal_ranges and entity.unit_type == "numeric":
        default_range = entity.normal_ranges.get("default")
        if isinstance(default_range, list) and len(default_range) == 2:
            range_min, range_max = default_range
            if value < range_min:
                entity.is_abnormal = True
                entity.abnormal_direction = "low"
            elif value > range_max:
                entity.is_abnormal = True
                entity.abnormal_direction = "high"


def _detect_critical(entity: NormalizedEntity) -> None:
    """Flag critical values: value > 2x range width outside bounds."""
    if not entity.is_abnormal or entity.value is None:
        return

    value = entity.normalized_value if entity.normalized_value is not None else entity.value

    ref_min = entity.reference_min
    ref_max = entity.reference_max

    # Try catalog ranges if document ranges not available
    if ref_min is None or ref_max is None:
        if entity.normal_ranges and entity.unit_type == "numeric":
            default_range = entity.normal_ranges.get("default")
            if isinstance(default_range, list) and len(default_range) == 2:
                ref_min, ref_max = default_range

    if ref_min is None or ref_max is None:
        return

    range_width = ref_max - ref_min
    if range_width <= 0:
        return

    if entity.abnormal_direction == "high" and value > ref_max + (2 * range_width):
        entity.is_critical = True
    elif entity.abnormal_direction == "low" and value < ref_min - (2 * range_width):
        entity.is_critical = True
