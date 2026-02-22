"""Extractor — hybrid regex + LLM entity extraction.

Strategy: regex and LLM run in parallel, results are merged.
- Regex: fast, high confidence, applied to table segments line by line
- LLM: broader coverage, applied to full text
- Merge: cross-validate, deduplicate, boost confidence where both agree
"""

import re

import structlog

from app.models.entities import RawEntity
from app.models.pipeline import Segment
from app.prompts.extraction import build_extraction_messages
from app.services.llm_client import MultiLLMClient

logger = structlog.get_logger()

# ── Regex patterns for lab results ────────────────────────────────────────

# Pattern 1: "TestName    12.5    K/uL    (4.5-11.0)"
_LAB_P1 = re.compile(
    r"(?P<name>[A-Za-z][\w\s./\-()]+?)\s{2,}"
    r"(?P<value>[\d.]+)\s+"
    r"(?P<unit>[A-Za-z/%µμ^*]+(?:/[A-Za-z0-9µμ^.*]+)?)\s*"
    r"(?:\(?\s*(?P<ref_min>[\d.]+)\s*[-–]\s*(?P<ref_max>[\d.]+)\s*\)?)?"
)

# Pattern 2: "TestName : 12.5 K/uL"
_LAB_P2 = re.compile(
    r"(?P<name>[A-Za-z][\w\s./\-()]+?)\s*:\s*"
    r"(?P<value>[\d.]+)\s*"
    r"(?P<unit>[A-Za-z/%µμ^*]+(?:/[A-Za-z0-9µμ^.*]+)?)?"
)

# Pattern 3: "TestName    12.5    H    4.5-11.0" (with H/L flag)
_LAB_P3 = re.compile(
    r"(?P<name>[A-Za-z][\w\s./\-()]+?)\s{2,}"
    r"(?P<value>[\d.]+)\s+"
    r"(?P<flag>[HLhl*])\s+"
    r"(?P<ref_min>[\d.]+)\s*[-–]\s*(?P<ref_max>[\d.]+)"
)

# Pattern 4: Arabic lab patterns "اسم الفحص    12.5"
_LAB_AR = re.compile(
    r"(?P<name>[\u0600-\u06ff\s]+)\s{2,}"
    r"(?P<value>[\d.]+)\s*"
    r"(?P<unit>[A-Za-z/%µμ^*]+(?:/[A-Za-z0-9µμ^.*]+)?)?"
)

# ── Vital sign patterns ───────────────────────────────────────────────────

_VITAL_PATTERNS = {
    "blood_pressure": re.compile(
        r"(?i)(?:BP|blood\s*pressure|ضغط\s*الدم)\s*[:=]?\s*"
        r"(?P<sys>\d{2,3})\s*/\s*(?P<dia>\d{2,3})\s*(?P<unit>mmHg)?"
    ),
    "heart_rate": re.compile(
        r"(?i)(?:HR|heart\s*rate|pulse|نبض|معدل\s*ضربات\s*القلب)\s*[:=]?\s*"
        r"(?P<value>\d{2,3})\s*(?P<unit>bpm|/min)?"
    ),
    "temperature": re.compile(
        r"(?i)(?:temp|temperature|درجة\s*الحرارة)\s*[:=]?\s*"
        r"(?P<value>\d{2}\.\d)\s*(?P<unit>[°]?[CF])?"
    ),
    "oxygen_saturation": re.compile(
        r"(?i)(?:SpO2|O2\s*sat|oxygen\s*sat|تشبع\s*الأكسجين)\s*[:=]?\s*"
        r"(?P<value>\d{2,3})\s*(?P<unit>%)?"
    ),
    "respiratory_rate": re.compile(
        r"(?i)(?:RR|respiratory\s*rate|معدل\s*التنفس)\s*[:=]?\s*"
        r"(?P<value>\d{1,2})\s*(?P<unit>/min|breaths/min)?"
    ),
}

# ── Medication patterns ───────────────────────────────────────────────────

_MED_PATTERN = re.compile(
    r"(?P<name>[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s+"
    r"(?P<dosage>\d+(?:\.\d+)?)\s*"
    r"(?P<unit>mg|mcg|ml|IU|g)(?![/a-zA-Z])\s*"  # Unit must not be followed by / or letters
    r"(?:(?P<freq>once|twice|three\s+times|four\s+times|every\s+\d+\s+hours?|daily|weekly|"
    r"as\s+needed|BID|TID|QID|QD|PRN|OD)\s*(?:daily|a\s+day)?)?"
    , re.IGNORECASE
)

_FREQ_MAP = {
    "once daily": "once_daily", "od": "once_daily", "qd": "once_daily", "once": "once_daily",
    "daily": "once_daily",
    "twice daily": "twice_daily", "bid": "twice_daily", "twice": "twice_daily",
    "three times daily": "three_times_daily", "tid": "three_times_daily",
    "four times daily": "four_times_daily", "qid": "four_times_daily",
    "every 4 hours": "every_4_hours",
    "every 6 hours": "every_6_hours",
    "every 8 hours": "every_8_hours",
    "every 12 hours": "every_12_hours",
    "as needed": "as_needed", "prn": "as_needed",
    "once weekly": "once_weekly", "weekly": "once_weekly",
}

_UNIT_NORMALIZE = {
    "mg": "mg", "g": "g", "mcg": "mcg", "ml": "ml",
    "iu": "IU",
    "tablet": "tablet", "capsule": "capsule", "drop": "drop",
    "puff": "puff", "patch": "patch", "unit": "unit",
}


def extract_regex(segments: list[Segment]) -> list[RawEntity]:
    """Extract entities from segments using regex patterns."""
    entities: list[RawEntity] = []

    for segment in segments:
        text = segment.text
        page = segment.page_number

        # Lab results — primarily from table segments but try all
        if segment.segment_type in ("table", "paragraph"):
            entities.extend(_extract_labs_regex(text, page))

        # Vital signs — any segment
        entities.extend(_extract_vitals_regex(text, page))

        # Medications — any segment
        entities.extend(_extract_meds_regex(text, page))

    logger.info("regex_extraction", count=len(entities))
    return entities


# Header / metadata terms that should never be matched as lab test names
_LAB_NAME_BLACKLIST = {
    # Table headers
    "test name", "test", "result", "results", "units", "unit", "reference range",
    "reference", "normal range", "normal", "flag", "status", "method",
    # Document metadata
    "date", "time", "time drawn", "specimen", "specimen number", "specimen type",
    "patient name", "patient", "patient id", "sex", "age", "gender", "dob",
    "date drawn", "date received", "date of report", "date of exam", "date of birth",
    "report date", "ordering physician", "physician", "doctor", "dr",
    "account number", "id number", "client name", "address", "phone", "fax",
    "hospital", "clinic", "laboratory", "department", "ward", "room",
    # Imaging/radiology report headers
    "exam description", "reason for exam", "clinical data", "comparison",
    "finding", "findings", "impression", "conclusion", "recommendations",
    "report", "report version", "page", "signed by", "electronically signed by",
    # Other non-lab terms
    "total", "subtotal", "amount", "price", "cost", "quantity", "number",
    "barcode", "code", "mrn", "order", "collected", "received", "reported",
}

# Patterns in the name that indicate it's NOT a lab test
_LAB_NAME_REJECT_PATTERNS = re.compile(
    r"(?i)(date\s+of|report\s+date|page\s+\d|version\s+\d|signed\s+by"
    r"|patient\s+(name|id)|order(ing)?\s|exam\s+desc"
    r"|^\d{4}[-/]|room\s+\d|phone|fax|email)"
)

# Lab values outside this range are almost certainly not lab results
_LAB_VALUE_MIN = 0.001
_LAB_VALUE_MAX = 50000  # Catches years (2025), exam codes (90901), etc.


def _safe_float(val) -> float | None:
    """Safely convert a value to float, returning None on failure."""
    if val is None:
        return None
    try:
        f = float(val)
        if f != f:  # NaN check
            return None
        return f
    except (ValueError, TypeError):
        return None


def _is_valid_lab_name(name: str) -> bool:
    """Check if a name looks like a valid lab test (not a header/metadata field)."""
    lower = name.lower().strip()
    if lower in _LAB_NAME_BLACKLIST:
        return False
    if _LAB_NAME_REJECT_PATTERNS.search(name):
        return False
    # Too short or too long for a lab test name
    if len(lower) < 2 or len(lower) > 60:
        return False
    # Name is all uppercase and > 20 chars — likely a header
    if name.isupper() and len(name) > 20:
        return False
    return True


def _is_valid_lab_value(value: float) -> bool:
    """Check if a numeric value is plausible for a lab result."""
    if value < _LAB_VALUE_MIN or value > _LAB_VALUE_MAX:
        return False
    # Values that look like years (2020-2030)
    if 2000 <= value <= 2099:
        return False
    return True


def _extract_labs_regex(text: str, page: int | None) -> list[RawEntity]:
    """Extract lab results using regex patterns."""
    results = []
    seen = set()

    for line in text.split("\n"):
        line = line.strip()
        if not line or len(line) < 5:
            continue

        # Try pattern 3 first (most specific — has H/L flag)
        match = _LAB_P3.search(line)
        if match:
            name = match.group("name").strip()
            if not _is_valid_lab_name(name):
                continue
            value_str = match.group("value")
            value = _safe_float(value_str)
            if value is None or not _is_valid_lab_value(value):
                continue
            key = (name.lower(), value_str)
            if key not in seen:
                seen.add(key)
                flag = match.group("flag").upper()
                ref_min = _safe_float(match.group("ref_min"))
                ref_max = _safe_float(match.group("ref_max"))
                results.append(RawEntity(
                    entity_type="lab_result",
                    name=name,
                    value=value,
                    raw_value_text=value_str,
                    reference_min=ref_min,
                    reference_max=ref_max,
                    is_abnormal=flag in ("H", "L", "*"),
                    source_text=line,
                    extraction_method="regex",
                    confidence=0.50,
                    page_number=page,
                ))
            continue

        # Pattern 1: spaced columns with optional ref range
        match = _LAB_P1.search(line)
        if match:
            name = match.group("name").strip()
            if not _is_valid_lab_name(name):
                continue
            value_str = match.group("value")
            value = _safe_float(value_str)
            if value is None or not _is_valid_lab_value(value):
                continue
            key = (name.lower(), value_str)
            if key not in seen:
                seen.add(key)
                ref_min = _safe_float(match.group("ref_min")) if match.group("ref_min") else None
                ref_max = _safe_float(match.group("ref_max")) if match.group("ref_max") else None
                results.append(RawEntity(
                    entity_type="lab_result",
                    name=name,
                    value=value,
                    raw_value_text=value_str,
                    unit=match.group("unit"),
                    reference_min=ref_min,
                    reference_max=ref_max,
                    source_text=line,
                    extraction_method="regex",
                    confidence=0.50,
                    page_number=page,
                ))
            continue

        # Pattern 2: colon-separated
        match = _LAB_P2.search(line)
        if match:
            name = match.group("name").strip()
            if not _is_valid_lab_name(name):
                continue
            value_str = match.group("value")
            value = _safe_float(value_str)
            if value is None or not _is_valid_lab_value(value):
                continue
            key = (name.lower(), value_str)
            if key not in seen:
                seen.add(key)
                results.append(RawEntity(
                    entity_type="lab_result",
                    name=name,
                    value=value,
                    raw_value_text=value_str,
                    unit=match.group("unit"),
                    source_text=line,
                    extraction_method="regex",
                    confidence=0.50,
                    page_number=page,
                ))

    return results


def _extract_vitals_regex(text: str, page: int | None) -> list[RawEntity]:
    """Extract vital signs using regex patterns."""
    results = []

    for vital_type, pattern in _VITAL_PATTERNS.items():
        match = pattern.search(text)
        if not match:
            continue

        if vital_type == "blood_pressure":
            results.append(RawEntity(
                entity_type="vital_sign",
                name="Blood Pressure",
                vital_type="blood_pressure",
                value=float(match.group("sys")),
                value_secondary=float(match.group("dia")),
                unit=match.group("unit") or "mmHg",
                source_text=match.group(0),
                extraction_method="regex",
                confidence=0.50,
                page_number=page,
            ))
        else:
            unit = match.group("unit") or {
                "heart_rate": "bpm",
                "temperature": "°C",
                "oxygen_saturation": "%",
                "respiratory_rate": "/min",
            }.get(vital_type, "")

            results.append(RawEntity(
                entity_type="vital_sign",
                name=vital_type.replace("_", " ").title(),
                vital_type=vital_type,
                value=float(match.group("value")),
                unit=unit,
                source_text=match.group(0),
                extraction_method="regex",
                confidence=0.50,
                page_number=page,
            ))

    return results


# Words that should not be treated as medication names
_MED_NAME_BLACKLIST = {
    "page", "date", "report", "patient", "version", "age", "male", "female",
    "total", "finding", "impression", "conclusion", "signed", "exam",
    "clinical", "comparison", "history", "diagnosis", "right", "left",
    "normal", "abnormal", "acute", "chronic", "mild", "moderate", "severe",
}


def _extract_meds_regex(text: str, page: int | None) -> list[RawEntity]:
    """Extract medications using regex patterns."""
    results = []
    seen = set()

    for match in _MED_PATTERN.finditer(text):
        name = match.group("name").strip()
        if name.lower() in seen or len(name) < 3:
            continue
        # Filter out non-medication names
        if name.lower() in _MED_NAME_BLACKLIST:
            continue
        if name.split()[0].lower() in _MED_NAME_BLACKLIST:
            continue
        seen.add(name.lower())

        freq_raw = (match.group("freq") or "").lower().strip()
        freq = _FREQ_MAP.get(freq_raw)

        results.append(RawEntity(
            entity_type="medication",
            name=name,
            dosage_amount=float(match.group("dosage")),
            dosage_unit=_UNIT_NORMALIZE.get(match.group("unit").lower(), match.group("unit")),
            frequency=freq,
            source_text=match.group(0),
            extraction_method="regex",
            confidence=0.50,
            page_number=page,
        ))

    return results


async def extract_llm(text: str, llm: MultiLLMClient, provider: str | None = None) -> list[RawEntity]:
    """Extract entities using LLM on full text."""
    messages = build_extraction_messages(text)
    result = await llm.chat_completion_json(
        messages=messages,
        provider=provider,
        max_tokens=4000,
        temperature=0.1,
    )

    if not result:
        return []

    # Handle both array and object responses
    items = result if isinstance(result, list) else result.get("entities", result.get("results", []))
    if not isinstance(items, list):
        return []

    entities = []
    for item in items:
        if not isinstance(item, dict):
            continue
        name = item.get("name")
        if not name:
            continue

        entity_type = item.get("entity_type", "lab_result")
        value = item.get("value")
        try:
            value = float(value) if value is not None else None
        except (ValueError, TypeError):
            value = 0.0

        entity = RawEntity(
            entity_type=entity_type,
            name=name,
            value=value,
            raw_value_text=item.get("raw_value_text", str(item.get("value", ""))),
            unit=item.get("unit"),
            reference_min=_safe_float(item.get("ref_min")),
            reference_max=_safe_float(item.get("ref_max")),
            source_text=item.get("source_text", ""),
            extraction_method="llm",
            confidence=min(max(float(item.get("confidence", 0.35)), 0.0), 1.0),
        )

        # Medication-specific
        if entity_type == "medication":
            entity.dosage_amount = _safe_float(item.get("dosage_amount"))
            entity.dosage_unit = item.get("dosage_unit")
            entity.frequency = item.get("frequency")

        # Vital sign-specific
        if entity_type == "vital_sign":
            entity.vital_type = item.get("vital_type")
            entity.value_secondary = _safe_float(item.get("value_secondary"))

        # Diagnosis-specific
        if entity_type == "diagnosis":
            entity.date = item.get("date")

        entities.append(entity)

    logger.info("llm_extraction", count=len(entities))
    return entities


def merge_entities(regex_entities: list[RawEntity], llm_entities: list[RawEntity]) -> list[RawEntity]:
    """Merge regex and LLM results with deduplication and confidence boosting.

    1. Both found same entity → extraction_method="both", confidence boosted (+0.15)
    2. Regex only → extraction_method="regex", base confidence 0.50
    3. LLM only → extraction_method="llm", base confidence 0.35
    """
    merged: list[RawEntity] = []
    used_llm: set[int] = set()

    for regex_ent in regex_entities:
        best_match_idx = None
        best_match_score = 0.0

        for i, llm_ent in enumerate(llm_entities):
            if i in used_llm:
                continue
            if regex_ent.entity_type != llm_ent.entity_type:
                continue

            # Match by name similarity + value match
            score = _match_score(regex_ent, llm_ent)
            if score > best_match_score and score > 0.5:
                best_match_score = score
                best_match_idx = i

        if best_match_idx is not None:
            used_llm.add(best_match_idx)
            llm_ent = llm_entities[best_match_idx]

            # Merge: prefer regex data but fill gaps from LLM
            merged_ent = regex_ent.model_copy()
            merged_ent.extraction_method = "both"
            merged_ent.confidence = 0.65  # Boosted base for cross-validation

            # Fill missing fields from LLM
            if not merged_ent.unit and llm_ent.unit:
                merged_ent.unit = llm_ent.unit
            if merged_ent.reference_min is None and llm_ent.reference_min is not None:
                merged_ent.reference_min = llm_ent.reference_min
            if merged_ent.reference_max is None and llm_ent.reference_max is not None:
                merged_ent.reference_max = llm_ent.reference_max
            if not merged_ent.source_text and llm_ent.source_text:
                merged_ent.source_text = llm_ent.source_text

            merged.append(merged_ent)
        else:
            merged.append(regex_ent)

    # Add LLM-only entities
    for i, llm_ent in enumerate(llm_entities):
        if i not in used_llm:
            llm_ent.confidence = max(llm_ent.confidence, 0.35)
            merged.append(llm_ent)

    logger.info(
        "merge_result",
        regex=len(regex_entities),
        llm=len(llm_entities),
        merged=len(merged),
        both=sum(1 for e in merged if e.extraction_method == "both"),
    )
    return merged


def _match_score(a: RawEntity, b: RawEntity) -> float:
    """Score how well two entities match (0.0 to 1.0)."""
    score = 0.0
    # Name similarity (case-insensitive)
    a_name = a.name.lower().strip()
    b_name = b.name.lower().strip()
    if a_name == b_name:
        score += 0.6
    elif a_name in b_name or b_name in a_name:
        score += 0.4
    else:
        # Check word overlap
        a_words = set(a_name.split())
        b_words = set(b_name.split())
        if a_words and b_words:
            overlap = len(a_words & b_words) / max(len(a_words), len(b_words))
            score += overlap * 0.3

    # Value match
    if a.value is not None and b.value is not None and a.value == b.value:
        score += 0.4

    return score


