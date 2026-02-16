"""Unit conversion using catalog conversion factors."""

import structlog

logger = structlog.get_logger()


def convert_value(
    value: float,
    from_unit: str,
    canonical_unit: str,
    unit_conversions: dict[str, float],
) -> tuple[float | None, str | None]:
    """Convert a value from document unit to canonical unit.

    Args:
        value: The numeric value.
        from_unit: The unit as extracted from the document.
        canonical_unit: The target canonical unit.
        unit_conversions: Map of {alt_unit: conversion_factor} from catalog.

    Returns:
        (converted_value, canonical_unit) or (None, None) if no conversion needed/possible.
    """
    # Already in canonical unit
    from_clean = from_unit.strip().lower()
    canonical_clean = canonical_unit.strip().lower()

    if from_clean == canonical_clean:
        return None, None  # No conversion needed

    # Look for conversion factor
    for alt_unit, factor in unit_conversions.items():
        if alt_unit.lower() == from_clean:
            converted = round(value * factor, 6)
            logger.debug(
                "unit_converted",
                value=value,
                from_unit=from_unit,
                to_unit=canonical_unit,
                factor=factor,
                result=converted,
            )
            return converted, canonical_unit

    # No known conversion
    return None, None
