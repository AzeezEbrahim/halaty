"""Layer 5b: Deterministic validation — flag extraction issues in ai_notes.

Runs AFTER normalization. Pure deterministic checks, no LLM.
Catches problems the LLM missed: wrong units, inverted ranges, implausible vitals,
missed abnormality flags (H/L/High/Low).
"""

import re

import structlog

from app.models.extraction import ExtractionResult
from app.utils.unit_converter import CANONICAL_UNITS

logger = structlog.get_logger()

# Regex to detect abnormality flag indicators in source_text.
# Only matches UNAMBIGUOUS flags — single-letter "H" and "L" are excluded because
# they cause false positives with OCR-fragmented units (e.g. "MMOL/ L", "MMOU L").
# Single-letter H/L are handled by the secondary value-vs-range check below.
_ABNORMAL_FLAG_RE = re.compile(
    r"""
    (?:^|[\s,;|(])            # preceded by start/whitespace/separator
    (?:
        HH | LL              # double letters only (unambiguous)
        | High | Low
        | Abnormal | Critical
        | مرتفع | منخفض
        | [↑↓▲▼]
        | \*{1,2}            # * or **
    )
    (?:$|[\s,;|)])            # followed by end/whitespace/separator
    """,
    re.VERBOSE | re.IGNORECASE,
)

# Valid DB constraint values
_VALID_DOSAGE_UNITS = frozenset({
    "mg", "g", "mcg", "ml", "IU", "tablet", "capsule", "drop", "puff", "patch", "unit",
})
_VALID_FREQUENCY_UNITS = frozenset({
    "hour", "day", "week", "month", "year", "as_needed",
})

# Physiological survival limits — absolute human bounds, not clinical ranges.
# Values outside these are OCR/extraction errors, not real measurements.
_VITAL_BOUNDS: dict[str, tuple[float, float, str]] = {
    # vital_type -> (min, max, display_unit)
    "systolic_blood_pressure": (40, 300, "mmHg"),
    "diastolic_blood_pressure": (20, 200, "mmHg"),
    "heart_rate": (20, 300, "bpm"),
    "respiratory_rate": (4, 60, "breaths/min"),
    "oxygen_saturation": (40, 100, "%"),
    "weight": (0.5, 500, "kg"),
    "height": (20, 280, "cm"),
    "bmi": (5, 100, "kg/m²"),
}
# Temperature handled separately (unit-dependent)
_TEMP_BOUNDS_C = (25.0, 45.0)
_TEMP_BOUNDS_F = (77.0, 113.0)


def _append_note(current: str | None, note: str) -> str:
    """Append a note to ai_notes, semicolon-separated."""
    if current:
        return f"{current}; {note}"
    return note


def run_validation(result: ExtractionResult) -> ExtractionResult:
    """Validate all extracted entities and flag issues in ai_notes + needs_review."""
    lab_flags = 0
    vital_flags = 0
    med_flags = 0
    abnormal_fixes = 0

    # ── Lab results ──
    for lab in result.lab_results:
        # 0. Catch missed abnormality flags — LLM may not recognize H/L/High/Low markers
        if not lab.is_abnormal:
            flag_text = f"{lab.source_text} {lab.raw_value_text or ''}"
            if _ABNORMAL_FLAG_RE.search(flag_text):
                lab.is_abnormal = True
                abnormal_fixes += 1
            else:
                # Use normalized_value when available (ref range is already converted)
                check_val = lab.normalized_value if lab.normalized_value is not None else lab.value
                if check_val is not None:
                    is_out = False
                    if lab.reference_min is not None and lab.reference_max is not None:
                        # Both bounds: standard range check
                        if lab.reference_max >= lab.reference_min:
                            is_out = not (lab.reference_min <= check_val <= lab.reference_max)
                    elif lab.reference_max is not None:
                        # Only upper bound (e.g. "<3.4")
                        is_out = check_val > lab.reference_max
                    elif lab.reference_min is not None:
                        # Only lower bound (e.g. ">60")
                        is_out = check_val < lab.reference_min
                    if is_out:
                        lab.is_abnormal = True
                        abnormal_fixes += 1

        # 1. Inverted reference range → swap and flag
        if (
            lab.reference_min is not None
            and lab.reference_max is not None
            and lab.reference_min > lab.reference_max
        ):
            lab.reference_min, lab.reference_max = lab.reference_max, lab.reference_min
            lab.ai_notes = _append_note(lab.ai_notes, "Reference range was inverted (min > max), swapped")
            lab.needs_review = True
            lab_flags += 1

        # 2. Unit present but normalization failed → suspicious unit
        if lab.unit and lab.normalized_value is None:
            lookup = (lab.canonical_name or lab.test_name).lower().strip()
            info = CANONICAL_UNITS.get(lookup)
            if info:
                canonical = info["canonical_unit"]
                # Unit didn't match canonical and no conversion exists
                if lab.unit.lower().strip() != canonical.lower():
                    lab.ai_notes = _append_note(
                        lab.ai_notes,
                        f"Unit '{lab.unit}' could not be converted to '{canonical}' — verify unit is correct",
                    )
                    lab.needs_review = True
                    lab_flags += 1

        # 3. Value present but no unit
        if lab.value is not None and not lab.unit:
            lab.ai_notes = _append_note(lab.ai_notes, "Value extracted without unit")
            lab.needs_review = True
            lab_flags += 1

    # ── Vital signs ──
    for vital in result.vital_signs:
        if vital.value_primary is None:
            continue

        val = vital.value_primary
        vtype = vital.vital_type.lower().strip()

        # Temperature — unit-dependent bounds
        if vtype == "temperature":
            unit = (vital.unit or "").upper().strip()
            if unit in ("F", "°F") and not (_TEMP_BOUNDS_F[0] <= val <= _TEMP_BOUNDS_F[1]):
                vital.ai_notes = _append_note(
                    vital.ai_notes,
                    f"Temperature {val}°F outside survivable range {_TEMP_BOUNDS_F[0]}-{_TEMP_BOUNDS_F[1]}",
                )
                vital_flags += 1
            elif unit in ("C", "°C", "") and not (_TEMP_BOUNDS_C[0] <= val <= _TEMP_BOUNDS_C[1]):
                vital.ai_notes = _append_note(
                    vital.ai_notes,
                    f"Temperature {val}°C outside survivable range {_TEMP_BOUNDS_C[0]}-{_TEMP_BOUNDS_C[1]}",
                )
                vital_flags += 1
            continue

        # Other vitals — lookup bounds
        bounds = _VITAL_BOUNDS.get(vtype)
        if bounds:
            lo, hi, display_unit = bounds
            if not (lo <= val <= hi):
                vital.ai_notes = _append_note(
                    vital.ai_notes,
                    f"{vital.vital_type} value {val} outside physiological range {lo}-{hi} {display_unit}",
                )
                vital_flags += 1

    # ── Medications ──
    for med in result.medications:
        # Invalid dosage unit
        if med.dosage_unit and med.dosage_unit not in _VALID_DOSAGE_UNITS:
            med.ai_notes = _append_note(
                med.ai_notes,
                f"Dosage unit '{med.dosage_unit}' not recognized — expected one of: {', '.join(sorted(_VALID_DOSAGE_UNITS))}",
            )
            med_flags += 1

        # Invalid frequency unit
        if med.frequency_unit and med.frequency_unit not in _VALID_FREQUENCY_UNITS:
            med.ai_notes = _append_note(
                med.ai_notes,
                f"Frequency unit '{med.frequency_unit}' not recognized — expected one of: {', '.join(sorted(_VALID_FREQUENCY_UNITS))}",
            )
            med_flags += 1

        # Dosage amount but no unit (or vice versa) — DB constraint will reject anyway
        if med.dosage_amount is not None and not med.dosage_unit:
            med.ai_notes = _append_note(med.ai_notes, "Dosage amount without unit")
            med_flags += 1
        elif med.dosage_unit and med.dosage_amount is None:
            med.ai_notes = _append_note(med.ai_notes, "Dosage unit without amount")
            med_flags += 1

    total_flags = lab_flags + vital_flags + med_flags
    logger.info(
        "validation_complete",
        lab_flags=lab_flags,
        vital_flags=vital_flags,
        med_flags=med_flags,
        abnormal_fixes=abnormal_fixes,
        total_flags=total_flags,
    )

    return result
