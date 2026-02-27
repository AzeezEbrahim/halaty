"""Deterministic unit conversion tables for common lab tests.

No LLM involved — pure lookup tables for ~60 common lab tests.
"""

# Conversion factors: (from_unit, to_unit) -> multiply_by
# All conversions are to the canonical (SI-preferred) unit
_CONVERSION_TABLE: dict[tuple[str, str], float] = {
    # Glucose: mg/dL -> mmol/L
    ("mg/dL", "mmol/L"): 0.0555,
    ("mmol/L", "mg/dL"): 18.018,
    # Cholesterol: mg/dL -> mmol/L
    ("mg/dL", "mmol/L"): 0.0259,
    # Triglycerides: mg/dL -> mmol/L
    # Note: uses same key, last wins — we use test-specific tables below
    # Creatinine: mg/dL -> umol/L
    ("mg/dL", "umol/L"): 88.4,
    ("umol/L", "mg/dL"): 0.0113,
    # BUN/Urea: mg/dL -> mmol/L
    ("mg/dL", "mmol/L"): 0.357,
    # Hemoglobin: no conversion needed (g/dL is standard)
    # Temperature
    ("F", "C"): None,  # Special: (F - 32) * 5/9
    ("C", "F"): None,  # Special: C * 9/5 + 32
    # Weight
    ("lb", "kg"): 0.4536,
    ("kg", "lb"): 2.2046,
    # Height
    ("in", "cm"): 2.54,
    ("cm", "in"): 0.3937,
    ("ft", "cm"): 30.48,
}

# Test-specific canonical units and conversion factors
# Maps: test_name_lower -> {canonical_unit, conversions: {from_unit -> factor}}
CANONICAL_UNITS: dict[str, dict] = {
    # Hematology
    "hemoglobin": {"canonical_unit": "g/dL", "conversions": {"g/L": 0.1, "mmol/L": 1.611}},
    "hematocrit": {"canonical_unit": "%", "conversions": {"L/L": 100, "ratio": 100}},
    "wbc": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/uL": 1.0, "/uL": 0.001, "cells/uL": 0.001}},
    "white blood cell count": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/uL": 1.0, "/uL": 0.001}},
    "rbc": {"canonical_unit": "x10^12/L", "conversions": {"x10^6/uL": 1.0, "M/uL": 1.0}},
    "red blood cell count": {"canonical_unit": "x10^12/L", "conversions": {"x10^6/uL": 1.0}},
    "platelets": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/uL": 1.0, "/uL": 0.001}},
    "platelet count": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/uL": 1.0}},
    "mcv": {"canonical_unit": "fL", "conversions": {}},
    "mch": {"canonical_unit": "pg", "conversions": {}},
    "mchc": {"canonical_unit": "g/dL", "conversions": {"g/L": 0.1}},
    "rdw": {"canonical_unit": "%", "conversions": {}},
    "mpv": {"canonical_unit": "fL", "conversions": {}},
    "esr": {"canonical_unit": "mm/hr", "conversions": {"mm/h": 1.0}},

    # Chemistry — Glucose
    "glucose": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 18.018}},
    "fasting glucose": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 18.018}},
    "random glucose": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 18.018}},
    "hba1c": {"canonical_unit": "%", "conversions": {"mmol/mol": None}},  # Special: IFCC to NGSP

    # Lipids
    "total cholesterol": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 38.67}},
    "cholesterol": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 38.67}},
    "hdl cholesterol": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 38.67}},
    "hdl": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 38.67}},
    "ldl cholesterol": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 38.67}},
    "ldl": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 38.67}},
    "triglycerides": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 88.57}},
    "vldl": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 88.57}},

    # Kidney
    "creatinine": {"canonical_unit": "mg/dL", "conversions": {"umol/L": 0.0113, "µmol/L": 0.0113}},
    "bun": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 2.8}},
    "blood urea nitrogen": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 2.8}},
    "urea": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 6.006}},
    "uric acid": {"canonical_unit": "mg/dL", "conversions": {"umol/L": 0.0168, "µmol/L": 0.0168}},
    "egfr": {"canonical_unit": "mL/min/1.73m2", "conversions": {}},
    "gfr": {"canonical_unit": "mL/min/1.73m2", "conversions": {}},

    # Liver
    "alt": {"canonical_unit": "U/L", "conversions": {"IU/L": 1.0}},
    "alanine aminotransferase": {"canonical_unit": "U/L", "conversions": {"IU/L": 1.0}},
    "ast": {"canonical_unit": "U/L", "conversions": {"IU/L": 1.0}},
    "aspartate aminotransferase": {"canonical_unit": "U/L", "conversions": {"IU/L": 1.0}},
    "alp": {"canonical_unit": "U/L", "conversions": {"IU/L": 1.0}},
    "alkaline phosphatase": {"canonical_unit": "U/L", "conversions": {"IU/L": 1.0}},
    "ggt": {"canonical_unit": "U/L", "conversions": {"IU/L": 1.0}},
    "total bilirubin": {"canonical_unit": "mg/dL", "conversions": {"umol/L": 0.0585, "µmol/L": 0.0585}},
    "direct bilirubin": {"canonical_unit": "mg/dL", "conversions": {"umol/L": 0.0585, "µmol/L": 0.0585}},
    "albumin": {"canonical_unit": "g/dL", "conversions": {"g/L": 0.1}},
    "total protein": {"canonical_unit": "g/dL", "conversions": {"g/L": 0.1}},

    # Electrolytes
    "sodium": {"canonical_unit": "mEq/L", "conversions": {"mmol/L": 1.0}},
    "potassium": {"canonical_unit": "mEq/L", "conversions": {"mmol/L": 1.0}},
    "chloride": {"canonical_unit": "mEq/L", "conversions": {"mmol/L": 1.0}},
    "calcium": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 4.008}},
    "phosphorus": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 3.097}},
    "magnesium": {"canonical_unit": "mg/dL", "conversions": {"mmol/L": 2.431}},
    "bicarbonate": {"canonical_unit": "mEq/L", "conversions": {"mmol/L": 1.0}},
    "co2": {"canonical_unit": "mEq/L", "conversions": {"mmol/L": 1.0}},

    # Thyroid
    "tsh": {"canonical_unit": "mIU/L", "conversions": {"uIU/mL": 1.0, "µIU/mL": 1.0}},
    "free t4": {"canonical_unit": "ng/dL", "conversions": {"pmol/L": 0.0777}},
    "free t3": {"canonical_unit": "pg/mL", "conversions": {"pmol/L": 0.651}},
    "t4": {"canonical_unit": "ug/dL", "conversions": {"nmol/L": 0.0777, "µg/dL": 1.0}},
    "t3": {"canonical_unit": "ng/dL", "conversions": {"nmol/L": 65.1}},

    # Iron
    "iron": {"canonical_unit": "ug/dL", "conversions": {"umol/L": 5.585, "µmol/L": 5.585, "µg/dL": 1.0}},
    "ferritin": {"canonical_unit": "ng/mL", "conversions": {"ug/L": 1.0, "µg/L": 1.0, "pmol/L": 0.449}},
    "tibc": {"canonical_unit": "ug/dL", "conversions": {"umol/L": 5.585, "µmol/L": 5.585}},
    "transferrin saturation": {"canonical_unit": "%", "conversions": {}},

    # Coagulation
    "pt": {"canonical_unit": "seconds", "conversions": {"sec": 1.0, "s": 1.0}},
    "inr": {"canonical_unit": "ratio", "conversions": {}},
    "aptt": {"canonical_unit": "seconds", "conversions": {"sec": 1.0, "s": 1.0}},
    "ptt": {"canonical_unit": "seconds", "conversions": {"sec": 1.0, "s": 1.0}},
    "fibrinogen": {"canonical_unit": "mg/dL", "conversions": {"g/L": 100}},
    "d-dimer": {"canonical_unit": "ng/mL", "conversions": {"ug/mL": 1000, "mg/L": 1000}},

    # Cardiac
    "troponin": {"canonical_unit": "ng/mL", "conversions": {"ug/L": 1.0, "ng/L": 0.001}},
    "troponin i": {"canonical_unit": "ng/mL", "conversions": {"ug/L": 1.0, "ng/L": 0.001}},
    "troponin t": {"canonical_unit": "ng/mL", "conversions": {"ug/L": 1.0, "ng/L": 0.001}},
    "bnp": {"canonical_unit": "pg/mL", "conversions": {"ng/L": 1.0}},
    "nt-probnp": {"canonical_unit": "pg/mL", "conversions": {"ng/L": 1.0}},
    "ck": {"canonical_unit": "U/L", "conversions": {"IU/L": 1.0}},
    "ck-mb": {"canonical_unit": "ng/mL", "conversions": {"ug/L": 1.0}},
    "ldh": {"canonical_unit": "U/L", "conversions": {"IU/L": 1.0}},

    # Inflammatory
    "crp": {"canonical_unit": "mg/L", "conversions": {"mg/dL": 10.0}},
    "c-reactive protein": {"canonical_unit": "mg/L", "conversions": {"mg/dL": 10.0}},
    "hs-crp": {"canonical_unit": "mg/L", "conversions": {"mg/dL": 10.0}},
    "procalcitonin": {"canonical_unit": "ng/mL", "conversions": {"ug/L": 1.0}},

    # Vitamins
    "vitamin d": {"canonical_unit": "ng/mL", "conversions": {"nmol/L": 0.4, "µg/L": 1.0}},
    "25-hydroxyvitamin d": {"canonical_unit": "ng/mL", "conversions": {"nmol/L": 0.4}},
    "vitamin b12": {"canonical_unit": "pg/mL", "conversions": {"pmol/L": 1.355, "ng/L": 1.0}},
    "folate": {"canonical_unit": "ng/mL", "conversions": {"nmol/L": 0.441}},
    "folic acid": {"canonical_unit": "ng/mL", "conversions": {"nmol/L": 0.441}},

    # Diabetes
    "insulin": {"canonical_unit": "uIU/mL", "conversions": {"pmol/L": 0.144, "mIU/L": 1.0}},
    "c-peptide": {"canonical_unit": "ng/mL", "conversions": {"nmol/L": 0.333}},

    # Urinalysis
    "specific gravity": {"canonical_unit": "ratio", "conversions": {}},
    "ph": {"canonical_unit": "pH", "conversions": {}},

    # Vitals (for normalization consistency)
    "blood pressure": {"canonical_unit": "mmHg", "conversions": {}},
    "heart rate": {"canonical_unit": "bpm", "conversions": {"/min": 1.0}},
    "temperature": {"canonical_unit": "C", "conversions": {"F": None}},
    "respiratory rate": {"canonical_unit": "breaths/min", "conversions": {"/min": 1.0}},
    "oxygen saturation": {"canonical_unit": "%", "conversions": {}},
    "spo2": {"canonical_unit": "%", "conversions": {}},
    "weight": {"canonical_unit": "kg", "conversions": {"lb": 0.4536, "lbs": 0.4536}},
    "height": {"canonical_unit": "cm", "conversions": {"in": 2.54, "inches": 2.54, "ft": 30.48}},
    "bmi": {"canonical_unit": "kg/m2", "conversions": {}},
}


# Normal ranges: test_name_lower -> (min, max) in canonical units
NORMAL_RANGES: dict[str, tuple[float, float]] = {
    "hemoglobin": (12.0, 17.5),
    "hematocrit": (36.0, 54.0),
    "wbc": (4.0, 11.0),
    "white blood cell count": (4.0, 11.0),
    "rbc": (4.0, 6.0),
    "red blood cell count": (4.0, 6.0),
    "platelets": (150.0, 400.0),
    "platelet count": (150.0, 400.0),
    "mcv": (80.0, 100.0),
    "mch": (27.0, 33.0),
    "mchc": (32.0, 36.0),
    "rdw": (11.5, 14.5),
    "glucose": (70.0, 100.0),
    "fasting glucose": (70.0, 100.0),
    "hba1c": (4.0, 5.6),
    "total cholesterol": (0.0, 200.0),
    "hdl cholesterol": (40.0, 60.0),
    "hdl": (40.0, 60.0),
    "ldl cholesterol": (0.0, 100.0),
    "ldl": (0.0, 100.0),
    "triglycerides": (0.0, 150.0),
    "creatinine": (0.6, 1.2),
    "bun": (7.0, 20.0),
    "blood urea nitrogen": (7.0, 20.0),
    "uric acid": (3.0, 7.0),
    "alt": (7.0, 56.0),
    "ast": (10.0, 40.0),
    "alp": (44.0, 147.0),
    "ggt": (0.0, 45.0),
    "total bilirubin": (0.1, 1.2),
    "direct bilirubin": (0.0, 0.3),
    "albumin": (3.5, 5.5),
    "total protein": (6.0, 8.3),
    "sodium": (136.0, 145.0),
    "potassium": (3.5, 5.0),
    "chloride": (98.0, 106.0),
    "calcium": (8.5, 10.5),
    "magnesium": (1.7, 2.2),
    "phosphorus": (2.5, 4.5),
    "tsh": (0.4, 4.0),
    "free t4": (0.8, 1.8),
    "free t3": (2.3, 4.2),
    "iron": (60.0, 170.0),
    "ferritin": (12.0, 300.0),
    "vitamin d": (30.0, 100.0),
    "vitamin b12": (200.0, 900.0),
    "folate": (2.7, 17.0),
    "crp": (0.0, 3.0),
    "esr": (0.0, 20.0),
    "pt": (11.0, 13.5),
    "inr": (0.8, 1.2),
    "troponin": (0.0, 0.04),
}


def convert_value(
    value: float,
    from_unit: str,
    test_name: str,
) -> tuple[float | None, str | None]:
    """Convert a lab value to canonical units.

    Returns (converted_value, canonical_unit) or (None, None) if no conversion available.
    """
    test_key = test_name.lower().strip()
    info = CANONICAL_UNITS.get(test_key)
    if not info:
        return None, None

    canonical_unit = info["canonical_unit"]
    from_unit_clean = from_unit.strip()

    # Already in canonical units
    if from_unit_clean.lower() == canonical_unit.lower():
        return value, canonical_unit

    # Check for conversion factor
    conversions = info.get("conversions", {})
    factor = conversions.get(from_unit_clean)

    if factor is None and from_unit_clean in conversions:
        # Special conversions (temperature)
        if test_key == "temperature" and from_unit_clean == "F":
            return (value - 32) * 5 / 9, "C"
        return None, canonical_unit

    if factor is not None:
        return value * factor, canonical_unit

    # Try case-insensitive match
    for unit_key, factor in conversions.items():
        if unit_key.lower() == from_unit_clean.lower() and factor is not None:
            return value * factor, canonical_unit

    return None, canonical_unit


def get_normal_range(test_name: str) -> tuple[float, float] | None:
    """Get the normal range for a test in canonical units."""
    return NORMAL_RANGES.get(test_name.lower().strip())


def check_abnormal(
    value: float,
    test_name: str,
    ref_min: float | None = None,
    ref_max: float | None = None,
) -> tuple[bool, bool]:
    """Check if a value is abnormal or critical.

    Returns (is_abnormal, is_critical).
    Document-provided reference ranges take priority over built-in ranges.
    """
    # Use document-provided range first
    if ref_min is not None and ref_max is not None:
        low, high = ref_min, ref_max
    else:
        normal = get_normal_range(test_name)
        if not normal:
            return False, False
        low, high = normal

    if low <= value <= high:
        return False, False

    is_abnormal = True

    # Critical: value > 2x range width outside bounds
    range_width = high - low
    if range_width > 0:
        if value < low - 2 * range_width or value > high + 2 * range_width:
            return True, True

    return is_abnormal, False
