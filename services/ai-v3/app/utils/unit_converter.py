"""Deterministic unit conversion tables for common lab tests.

Static dicts are a FALLBACK — prefer DB-driven conversions from canonical_concepts.metadata.
OCR normalization and equivalence groups handle common noise before any lookup.
"""

import re
import unicodedata

# ── Part 1: OCR + Unicode Unit Normalization ─────────────────────────────

# Unicode character replacements (physics/encoding facts, not medical knowledge)
_UNICODE_MAP: dict[str, str] = {
    "\u00b5": "u",      # µ (micro sign)
    "\u03bc": "u",      # μ (Greek mu)
    "\u00b2": "^2",     # ²
    "\u00b3": "^3",     # ³
    "\u00d7": "x",      # ×
    "\u2013": "-",      # en-dash
    "\u2014": "-",      # em-dash
    "\u2018": "'",      # left single quote
    "\u2019": "'",      # right single quote
    "\u201c": '"',      # left double quote
    "\u201d": '"',      # right double quote
    "\u00b0": "",       # ° degree sign (removed)
}

# OCR error corrections: pattern → replacement (l/1 confusion, O/0, etc.)
_OCR_FIXES: list[tuple[re.Pattern, str]] = [
    (re.compile(r"\bmmo1\b", re.I), "mmol"),
    (re.compile(r"\bmmoi\b", re.I), "mmol"),
    (re.compile(r"\bumo1\b", re.I), "umol"),
    (re.compile(r"\bumoi\b", re.I), "umol"),
    (re.compile(r"\bg/d1\b", re.I), "g/dl"),
    (re.compile(r"\bmg/d1\b", re.I), "mg/dl"),
    (re.compile(r"\bug/d1\b", re.I), "ug/dl"),
    (re.compile(r"\bng/d1\b", re.I), "ng/dl"),
    (re.compile(r"\bu/1\b", re.I), "u/l"),
    (re.compile(r"\biu/1\b", re.I), "iu/l"),
    (re.compile(r"\bm1/min\b", re.I), "ml/min"),
    (re.compile(r"\bce11s\b", re.I), "cells"),
    (re.compile(r"\bce1ls\b", re.I), "cells"),
    (re.compile(r"\bcel1s\b", re.I), "cells"),
    (re.compile(r"\bf1\b", re.I), "fl"),        # femtoliters
    (re.compile(r"\bp9\b", re.I), "pg"),         # picograms OCR of pg
    (re.compile(r"\bm1U\b"), "mIU"),             # mIU OCR
    (re.compile(r"\bmlU\b"), "mIU"),             # mIU OCR
    # PaddleOCR drops superscripts — "x10^9/L" becomes "x109/L" or "109/L"
    (re.compile(r"\bx?109/", re.I), "x10^9/"),   # WBC, platelets
    (re.compile(r"\bx?1012/", re.I), "x10^12/"), # RBC
    (re.compile(r"\bx?103/", re.I), "x10^3/"),   # WBC alt (thou/uL)
    (re.compile(r"\bx?106/", re.I), "x10^6/"),   # RBC alt (M/uL)
    # OCR artifact: ×10⁹ → x10%  (percent sign misread from superscript 9)
    (re.compile(r"\bx\s*10%/", re.I), "x10^9/"),
    # Old-style lab notations
    (re.compile(r"\bGM/DL\b", re.I), "g/dl"),
    (re.compile(r"\bGM/L\b", re.I), "g/l"),
    (re.compile(r"\bUNITS/L\b", re.I), "u/l"),
    (re.compile(r"\bUNITS/\b", re.I), "u/l"),              # truncated
    (re.compile(r"\bmill?\.?/mm3\b", re.I), "x10^6/ul"),   # MIL./MM3
    (re.compile(r"\bTHOUS\.?/CU\.?\s*MM\b", re.I), "x10^3/ul"),
    (re.compile(r"\bMIL\.?/CU\.?\s*MM\b", re.I), "x10^6/ul"),
]

# Common shorthands / alternate notations
_SHORTHAND_MAP: dict[str, str] = {
    "micro": "u",
    "cu.mm": "/ul",    # cu.mm = per cubic mm = per µL (1 µL = 1 mm³)
    "cu mm": "/ul",
    "/cmm": "/ul",
    "cmm": "/ul",      # bare cmm = cells per cubic mm = per µL
    "cumm": "/ul",
    "mcg": "ug",
    "thou": "x10^3",
}


def normalize_unit_str(raw: str) -> str:
    """Normalize a unit string: Unicode → OCR fix → shorthand → lowercase + strip.

    Called before ANY unit comparison. These are universal OCR/encoding facts.
    """
    if not raw:
        return ""

    s = raw.strip()

    # 1. Unicode normalization (NFC) then character replacements
    s = unicodedata.normalize("NFC", s)
    for char, replacement in _UNICODE_MAP.items():
        s = s.replace(char, replacement)

    # 2. OCR error correction
    for pattern, fix in _OCR_FIXES:
        s = pattern.sub(fix, s)

    # 3. Common shorthands
    s_lower = s.lower()
    for shorthand, canonical in _SHORTHAND_MAP.items():
        s_lower = s_lower.replace(shorthand, canonical)

    return s_lower.strip()


# ── Part 2: Unit Equivalence Groups ──────────────────────────────────────

# Sets of units that are chemically equivalent (no math needed, just relabel).
# These are stoichiometric/definitional facts — they don't change per user.
_UNIT_EQUIVALENCE_GROUPS: list[set[str]] = [
    {"meq/l", "mmol/l"},                           # monovalent electrolytes
    {"iu/l", "u/l"},                                # enzyme activity
    {"uiu/ml", "miu/l", "mu/l"},                    # TSH
    {"ug/l", "ng/ml", "mcg/l"},                     # ferritin, prolactin
    {"pg/ml", "ng/l"},                              # troponin, BNP
    {"k/ul", "x10^3/ul", "thou/ul", "10^3/ul"},    # WBC, platelets (thousands)
    {"m/ul", "x10^6/ul", "10^6/ul"},               # RBC (millions)
    {"sec", "seconds", "s"},                        # time
    {"mm/h", "mm/hr"},                              # ESR
    {"ug/dl", "mcg/dl"},                            # micro concentration
    {"%", "percent"},
    {"ml/min/1.73m2", "ml/min/1.73m^2"},           # eGFR
    {"/ul", "/mm3", "cells/ul", "cells/mm3"},       # cell count per volume (1 µL = 1 mm³)
]

# Build lookup: normalized_unit → set index for O(1) equivalence check
_EQUIV_LOOKUP: dict[str, int] = {}
for _idx, _group in enumerate(_UNIT_EQUIVALENCE_GROUPS):
    for _unit in _group:
        _EQUIV_LOOKUP[_unit] = _idx


def units_equivalent(a: str, b: str) -> bool:
    """Check if two (already-normalized) units are chemically equivalent."""
    idx_a = _EQUIV_LOOKUP.get(a)
    idx_b = _EQUIV_LOOKUP.get(b)
    if idx_a is not None and idx_b is not None and idx_a == idx_b:
        return True
    return False


# Backwards-compatible alias
_units_equivalent = units_equivalent


# ── Unit Dimension Classifier ─────────────────────────────────────────

# Pattern-based dimension classification (used by canonical layer's dimension guard)
_DIM_PERCENT = re.compile(r"^(%|percent)$", re.I)
_DIM_COUNT_PER_VOL = re.compile(
    r"(x10\^?\d+/|/[um]l|/mm3|cells/|/cmm|thou/|k/ul|m/ul)", re.I
)
_DIM_CONCENTRATION = re.compile(
    r"(g/[dl]l|mg/[dl]l|ug/[dl]l|ng/[dl]l|ng/ml|pg/ml|mmol/l|umol/l|nmol/l|pmol/l|meq/l|miu/l|u/l|iu/l)", re.I
)
_DIM_MASS_OR_VOL = re.compile(r"^(fl|pg|g|mg|ug|ng|ml|dl|l)$", re.I)


def classify_unit_dimension(unit: str) -> str:
    """Classify a normalized unit string into a broad dimension category.

    Returns one of: "percent", "count_per_vol", "concentration",
    "mass_or_volume", "ratio", "time", "other", "unknown".
    """
    if not unit:
        return "unknown"

    u = normalize_unit_str(unit)

    if _DIM_PERCENT.match(u):
        return "percent"
    if _DIM_COUNT_PER_VOL.search(u):
        return "count_per_vol"
    if _DIM_CONCENTRATION.search(u):
        return "concentration"
    if _DIM_MASS_OR_VOL.match(u):
        return "mass_or_volume"
    if u in ("ratio", "ph"):
        return "ratio"
    if u in ("seconds", "sec", "s", "mm/hr", "mm/h"):
        return "time"

    return "other"


# ── Static fallback: Test-specific canonical units + conversion factors ──

# Maps: test_name_lower -> {canonical_unit, conversions: {from_unit -> factor}}
# This is the FALLBACK — prefer DB-driven conversions from concept metadata.
CANONICAL_UNITS: dict[str, dict] = {
    # Hematology
    "hemoglobin": {"canonical_unit": "g/dL", "conversions": {"g/l": 0.1, "mmol/l": 1.611}},
    "hematocrit": {"canonical_unit": "%", "conversions": {"l/l": 100, "ratio": 100}},
    "wbc": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/ul": 1.0, "/ul": 0.001, "cells/ul": 0.001}},
    "white blood cell count": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/ul": 1.0, "/ul": 0.001}},
    "rbc": {"canonical_unit": "x10^12/L", "conversions": {"x10^6/ul": 1.0, "m/ul": 1.0}},
    "red blood cell count": {"canonical_unit": "x10^12/L", "conversions": {"x10^6/ul": 1.0}},
    "platelets": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/ul": 1.0, "/ul": 0.001}},
    "platelet count": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/ul": 1.0}},
    "mcv": {"canonical_unit": "fL", "conversions": {}},
    "mch": {"canonical_unit": "pg", "conversions": {}},
    "mchc": {"canonical_unit": "g/dL", "conversions": {"g/l": 0.1}},
    "rdw": {"canonical_unit": "%", "conversions": {}},
    "mpv": {"canonical_unit": "fL", "conversions": {}},
    "esr": {"canonical_unit": "mm/hr", "conversions": {"mm/h": 1.0}},

    # Chemistry — Glucose
    "glucose": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 18.018}},
    "fasting glucose": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 18.018}},
    "random glucose": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 18.018}},
    "hba1c": {"canonical_unit": "%", "conversions": {"mmol/mol": None}},

    # Lipids
    "total cholesterol": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 38.67}},
    "cholesterol": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 38.67}},
    "hdl cholesterol": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 38.67}},
    "hdl": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 38.67}},
    "ldl cholesterol": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 38.67}},
    "ldl": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 38.67}},
    "triglycerides": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 88.57}},
    "vldl": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 88.57}},

    # Kidney
    "creatinine": {"canonical_unit": "mg/dL", "conversions": {"umol/l": 0.0113}},
    "bun": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 2.8}},
    "blood urea nitrogen": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 2.8}},
    "urea": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 6.006}},
    "uric acid": {"canonical_unit": "mg/dL", "conversions": {"umol/l": 0.0168}},
    "egfr": {"canonical_unit": "mL/min/1.73m2", "conversions": {}},
    "gfr": {"canonical_unit": "mL/min/1.73m2", "conversions": {}},

    # Liver
    "alt": {"canonical_unit": "U/L", "conversions": {"iu/l": 1.0}},
    "alanine aminotransferase": {"canonical_unit": "U/L", "conversions": {"iu/l": 1.0}},
    "ast": {"canonical_unit": "U/L", "conversions": {"iu/l": 1.0}},
    "aspartate aminotransferase": {"canonical_unit": "U/L", "conversions": {"iu/l": 1.0}},
    "alp": {"canonical_unit": "U/L", "conversions": {"iu/l": 1.0}},
    "alkaline phosphatase": {"canonical_unit": "U/L", "conversions": {"iu/l": 1.0}},
    "ggt": {"canonical_unit": "U/L", "conversions": {"iu/l": 1.0}},
    "total bilirubin": {"canonical_unit": "mg/dL", "conversions": {"umol/l": 0.0585}},
    "direct bilirubin": {"canonical_unit": "mg/dL", "conversions": {"umol/l": 0.0585}},
    "albumin": {"canonical_unit": "g/dL", "conversions": {"g/l": 0.1}},
    "total protein": {"canonical_unit": "g/dL", "conversions": {"g/l": 0.1}},

    # Electrolytes
    "sodium": {"canonical_unit": "mEq/L", "conversions": {"mmol/l": 1.0}},
    "potassium": {"canonical_unit": "mEq/L", "conversions": {"mmol/l": 1.0}},
    "chloride": {"canonical_unit": "mEq/L", "conversions": {"mmol/l": 1.0}},
    "calcium": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 4.008}},
    "phosphorus": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 3.097}},
    "magnesium": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 2.431}},
    "bicarbonate": {"canonical_unit": "mEq/L", "conversions": {"mmol/l": 1.0}},
    "co2": {"canonical_unit": "mEq/L", "conversions": {"mmol/l": 1.0}},

    # Thyroid
    "tsh": {"canonical_unit": "mIU/L", "conversions": {"uiu/ml": 1.0}},
    "free t4": {"canonical_unit": "ng/dL", "conversions": {"pmol/l": 0.0777}},
    "free t3": {"canonical_unit": "pg/mL", "conversions": {"pmol/l": 0.651}},
    "t4": {"canonical_unit": "ug/dL", "conversions": {"nmol/l": 0.0777}},
    "t3": {"canonical_unit": "ng/dL", "conversions": {"nmol/l": 65.1}},

    # Iron
    "iron": {"canonical_unit": "ug/dL", "conversions": {"umol/l": 5.585}},
    "ferritin": {"canonical_unit": "ng/mL", "conversions": {"ug/l": 1.0, "pmol/l": 0.449}},
    "tibc": {"canonical_unit": "ug/dL", "conversions": {"umol/l": 5.585}},
    "transferrin saturation": {"canonical_unit": "%", "conversions": {}},

    # Coagulation
    "pt": {"canonical_unit": "seconds", "conversions": {"sec": 1.0, "s": 1.0}},
    "inr": {"canonical_unit": "ratio", "conversions": {}},
    "aptt": {"canonical_unit": "seconds", "conversions": {"sec": 1.0, "s": 1.0}},
    "ptt": {"canonical_unit": "seconds", "conversions": {"sec": 1.0, "s": 1.0}},
    "fibrinogen": {"canonical_unit": "mg/dL", "conversions": {"g/l": 100}},
    "d-dimer": {"canonical_unit": "ng/mL", "conversions": {"ug/ml": 1000, "mg/l": 1000}},

    # Cardiac
    "troponin": {"canonical_unit": "ng/mL", "conversions": {"ug/l": 1.0, "ng/l": 0.001}},
    "troponin i": {"canonical_unit": "ng/mL", "conversions": {"ug/l": 1.0, "ng/l": 0.001}},
    "troponin t": {"canonical_unit": "ng/mL", "conversions": {"ug/l": 1.0, "ng/l": 0.001}},
    "bnp": {"canonical_unit": "pg/mL", "conversions": {"ng/l": 1.0}},
    "nt-probnp": {"canonical_unit": "pg/mL", "conversions": {"ng/l": 1.0}},
    "ck": {"canonical_unit": "U/L", "conversions": {"iu/l": 1.0}},
    "ck-mb": {"canonical_unit": "ng/mL", "conversions": {"ug/l": 1.0}},
    "ldh": {"canonical_unit": "U/L", "conversions": {"iu/l": 1.0}},

    # Inflammatory
    "crp": {"canonical_unit": "mg/L", "conversions": {"mg/dl": 10.0}},
    "c-reactive protein": {"canonical_unit": "mg/L", "conversions": {"mg/dl": 10.0}},
    "hs-crp": {"canonical_unit": "mg/L", "conversions": {"mg/dl": 10.0}},
    "procalcitonin": {"canonical_unit": "ng/mL", "conversions": {"ug/l": 1.0}},

    # Vitamins
    "vitamin d": {"canonical_unit": "ng/mL", "conversions": {"nmol/l": 0.4, "ug/l": 1.0}},
    "25-hydroxyvitamin d": {"canonical_unit": "ng/mL", "conversions": {"nmol/l": 0.4}},
    "vitamin b12": {"canonical_unit": "pg/mL", "conversions": {"pmol/l": 1.355, "ng/l": 1.0}},
    "folate": {"canonical_unit": "ng/mL", "conversions": {"nmol/l": 0.441}},
    "folic acid": {"canonical_unit": "ng/mL", "conversions": {"nmol/l": 0.441}},

    # Diabetes
    "insulin": {"canonical_unit": "uIU/mL", "conversions": {"pmol/l": 0.144, "miu/l": 1.0}},
    "c-peptide": {"canonical_unit": "ng/mL", "conversions": {"nmol/l": 0.333}},

    # Urinalysis
    "specific gravity": {"canonical_unit": "ratio", "conversions": {}},
    "ph": {"canonical_unit": "pH", "conversions": {}},

    # Vitals
    "blood pressure": {"canonical_unit": "mmHg", "conversions": {}},
    "heart rate": {"canonical_unit": "bpm", "conversions": {"/min": 1.0}},
    "temperature": {"canonical_unit": "C", "conversions": {"f": None}},
    "respiratory rate": {"canonical_unit": "breaths/min", "conversions": {"/min": 1.0}},
    "oxygen saturation": {"canonical_unit": "%", "conversions": {}},
    "spo2": {"canonical_unit": "%", "conversions": {}},
    "weight": {"canonical_unit": "kg", "conversions": {"lb": 0.4536, "lbs": 0.4536}},
    "height": {"canonical_unit": "cm", "conversions": {"in": 2.54, "inches": 2.54, "ft": 30.48}},
    "bmi": {"canonical_unit": "kg/m2", "conversions": {}},

    # Canonical name forms
    "mean corpuscular volume": {"canonical_unit": "fL", "conversions": {}},
    "mean corpuscular hemoglobin": {"canonical_unit": "pg", "conversions": {}},
    "mean corpuscular hemoglobin concentration": {"canonical_unit": "g/dL", "conversions": {"g/l": 0.1}},
    "red cell distribution width": {"canonical_unit": "%", "conversions": {}},
    "erythrocyte sedimentation rate": {"canonical_unit": "mm/hr", "conversions": {"mm/h": 1.0}},
    "mean platelet volume": {"canonical_unit": "fL", "conversions": {}},
    "vldl cholesterol": {"canonical_unit": "mg/dL", "conversions": {"mmol/l": 88.57}},
    # Differentials (%)
    "neutrophils": {"canonical_unit": "%", "conversions": {}},
    "lymphocytes": {"canonical_unit": "%", "conversions": {}},
    "monocytes": {"canonical_unit": "%", "conversions": {}},
    "eosinophils": {"canonical_unit": "%", "conversions": {}},
    "basophils": {"canonical_unit": "%", "conversions": {}},
    # Differentials (absolute)
    "neutrophils, absolute": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/ul": 1.0, "/ul": 0.001, "cells/ul": 0.001}},
    "lymphocytes, absolute": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/ul": 1.0, "/ul": 0.001, "cells/ul": 0.001}},
    "monocytes, absolute": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/ul": 1.0, "/ul": 0.001, "cells/ul": 0.001}},
    "eosinophils, absolute": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/ul": 1.0, "/ul": 0.001, "cells/ul": 0.001}},
    "basophils, absolute": {"canonical_unit": "x10^9/L", "conversions": {"x10^3/ul": 1.0, "/ul": 0.001, "cells/ul": 0.001}},
}


# Normal ranges: test_name_lower -> (min, max) in canonical units
# This is the FALLBACK — prefer DB-driven ranges from concept metadata.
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
    # Canonical name forms
    "mean corpuscular volume": (80.0, 100.0),
    "mean corpuscular hemoglobin": (27.0, 33.0),
    "mean corpuscular hemoglobin concentration": (32.0, 36.0),
    "red cell distribution width": (11.5, 14.5),
    "erythrocyte sedimentation rate": (0.0, 20.0),
    "neutrophils": (40.0, 70.0),
    "lymphocytes": (20.0, 40.0),
    "monocytes": (2.0, 8.0),
    "eosinophils": (1.0, 4.0),
    "basophils": (0.0, 1.0),
    # Differentials (absolute) — x10^9/L
    "neutrophils, absolute": (2.0, 7.0),
    "lymphocytes, absolute": (1.0, 3.5),
    "monocytes, absolute": (0.2, 0.8),
    "eosinophils, absolute": (0.04, 0.4),
    "basophils, absolute": (0.0, 0.1),
    "vldl cholesterol": (5.0, 40.0),
    "alkaline phosphatase": (44.0, 147.0),
    "alanine aminotransferase": (7.0, 56.0),
    "aspartate aminotransferase": (10.0, 40.0),
    "c-reactive protein": (0.0, 3.0),
    "mean platelet volume": (7.5, 11.5),
}


# ── Public API ───────────────────────────────────────────────────────────

def check_plausibility(
    value: float,
    test_name: str,
    ref_min: float | None = None,
    ref_max: float | None = None,
    db_ranges: dict | None = None,
) -> bool:
    """Returns True if plausible, False if almost certainly an OCR error.

    Derives plausible bounds dynamically:
    1. From document-provided reference range (10x width outside bounds)
    2. From DB-driven normal ranges (concept metadata)
    3. From NORMAL_RANGES lookup (10x width outside bounds)
    4. If no range known, accepts any non-negative value
    """
    low: float | None = None
    high: float | None = None

    # Prefer document-provided reference range
    if ref_min is not None and ref_max is not None and ref_max > ref_min:
        low, high = ref_min, ref_max
    else:
        # Try DB-driven ranges first
        db_range = _resolve_db_range(db_ranges)
        if db_range:
            low, high = db_range
        else:
            # Fallback to built-in normal ranges
            normal = NORMAL_RANGES.get(test_name.lower().strip())
            if normal:
                low, high = normal

    if low is None or high is None:
        # No range known — only reject negative values for tests that can't be negative
        return value >= 0

    # Plausible = within 10x the range width on either side
    width = high - low
    if width <= 0:
        return True
    plausible_min = max(0, low - 10 * width)
    plausible_max = high + 10 * width
    return plausible_min <= value <= plausible_max


def convert_value(
    value: float,
    from_unit: str,
    test_name: str,
    db_conversions: dict | None = None,
    target_unit: str | None = None,
) -> tuple[float | None, str | None]:
    """Convert a lab value to canonical units.

    Priority:
    1. Normalize unit strings (OCR/Unicode)
    2. Exact match (already canonical)
    3. Unit equivalence groups (no math)
    4. DB-driven conversions (from concept metadata)
    5. Static CANONICAL_UNITS fallback
    6. Return (None, None) if nothing works

    target_unit: optional canonical_unit from concept metadata (used when
    the test name is not in the static CANONICAL_UNITS dict).

    Returns (converted_value, canonical_unit) or (None, None).
    """
    test_key = test_name.lower().strip()

    # Normalize the from_unit
    from_norm = normalize_unit_str(from_unit)
    if not from_norm:
        return None, None

    # Determine canonical unit — from static dict, fallback to target_unit param
    info = CANONICAL_UNITS.get(test_key)
    canonical_unit = info["canonical_unit"] if info else target_unit

    # If we don't know the canonical unit at all, we can't convert
    if not canonical_unit:
        return None, None

    canonical_norm = normalize_unit_str(canonical_unit)

    # 1. Already in canonical units (exact string match after normalization)
    if from_norm == canonical_norm:
        return value, canonical_unit

    # 2. Unit equivalence groups (chemically identical, no math)
    if _units_equivalent(from_norm, canonical_norm):
        return value, canonical_unit

    # 3. DB-driven conversions (from concept metadata) — highest priority for factors
    if db_conversions:
        factor = _lookup_conversion(from_norm, db_conversions)
        if factor is not None:
            if factor is False:
                # Explicitly marked as impossible (null in DB)
                return None, None
            return value * factor, canonical_unit

    # 4. Static CANONICAL_UNITS fallback
    if info:
        conversions = info.get("conversions", {})

        # Special conversions
        if test_key == "temperature" and from_norm == "f":
            return (value - 32) * 5 / 9, "C"
        if test_key == "hba1c" and from_norm in ("mmol/mol",):
            return (value * 0.0915) + 2.15, "%"  # IFCC -> NGSP

        factor = _lookup_conversion(from_norm, conversions)
        if factor is not None:
            if factor is False:
                return None, None
            return value * factor, canonical_unit

    return None, None


def get_normal_range(
    test_name: str,
    db_ranges: dict | None = None,
) -> tuple[float, float] | None:
    """Get the normal range for a test in canonical units.

    Checks DB-driven ranges first, falls back to static dict.
    """
    # DB-driven ranges first
    db_range = _resolve_db_range(db_ranges)
    if db_range:
        return db_range

    return NORMAL_RANGES.get(test_name.lower().strip())


def check_abnormal(
    value: float,
    test_name: str,
    ref_min: float | None = None,
    ref_max: float | None = None,
    db_ranges: dict | None = None,
) -> tuple[bool, bool]:
    """Check if a value is abnormal or critical.

    Returns (is_abnormal, is_critical).
    Document-provided reference ranges take priority over built-in ranges.
    """
    # Use document-provided range first (supports single-bound: only min or only max)
    if ref_min is not None or ref_max is not None:
        # Single-bound: e.g. "<0.03" means ref_max=0.03, ref_min=None
        if ref_min is not None and ref_max is not None:
            low, high = ref_min, ref_max
        elif ref_max is not None:
            # Only upper bound (e.g. "<3.4") — abnormal if value > ref_max
            if value > ref_max:
                # Critical: value > 3x the upper bound
                if ref_max > 0 and value > 3 * ref_max:
                    return True, True
                return True, False
            return False, False
        else:
            # Only lower bound (e.g. ">60") — abnormal if value < ref_min
            if value < ref_min:
                if ref_min > 0 and value < ref_min / 3:
                    return True, True
                return True, False
            return False, False
    else:
        normal = get_normal_range(test_name, db_ranges)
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


# ── Internal helpers ─────────────────────────────────────────────────────

def _lookup_conversion(from_norm: str, conversions: dict) -> float | None | bool:
    """Look up a conversion factor, normalizing keys for comparison.

    Checks exact match first, then equivalence groups (e.g. /mm3 ≡ /ul).

    Returns:
    - float: the multiplication factor
    - False: explicitly impossible (null in source)
    - None: not found
    """
    # Pass 1: exact match
    for unit_key, factor in conversions.items():
        key_norm = normalize_unit_str(unit_key)
        if key_norm == from_norm:
            if factor is None:
                return False  # Explicitly impossible
            return factor
    # Pass 2: equivalence match (e.g. "/mm3" matches "/ul" entry)
    for unit_key, factor in conversions.items():
        key_norm = normalize_unit_str(unit_key)
        if _units_equivalent(key_norm, from_norm):
            if factor is None:
                return False
            return factor
    return None


def _resolve_db_range(db_ranges: dict | None) -> tuple[float, float] | None:
    """Extract (min, max) from DB metadata normal_ranges dict.

    Supports: {"default": [min, max], "male": [...], "female": [...]}
    Uses "default" range — gender-specific requires additional context.
    """
    if not db_ranges:
        return None

    # Use "default" key, fallback to first available range
    range_val = db_ranges.get("default")
    if not range_val:
        # Try first available range
        for key, val in db_ranges.items():
            if isinstance(val, (list, tuple)) and len(val) == 2:
                range_val = val
                break

    if isinstance(range_val, (list, tuple)) and len(range_val) == 2:
        try:
            return (float(range_val[0]), float(range_val[1]))
        except (ValueError, TypeError):
            return None

    return None
