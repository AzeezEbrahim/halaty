"""Preprocessor — text cleaning, metadata extraction via regex + LLM prefill.

Two modes:
  - Quick mode (prefill): first page → small LLM → suggest fields (<3s)
  - Full mode (pipeline): full text cleaning + regex-based metadata extraction
"""

import re
import unicodedata

import structlog

from app.models.pipeline import PreprocessResult
from app.prompts.extraction import build_prefill_messages
from app.services.llm_client import MultiLLMClient

logger = structlog.get_logger()

# Default tags that are allowed for document tagging
DEFAULT_DOCUMENT_TAGS = {
    "lab results", "blood work", "prescription", "radiology", "imaging",
    "discharge summary", "consultation", "physical exam", "pathology",
    "cardiology", "surgery", "ophthalmology", "dermatology", "dental",
    "vaccination", "insurance", "referral", "follow-up", "emergency",
    "mental health", "pediatrics", "obstetrics", "gynecology",
}

# Date patterns (YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, DD-MM-YYYY, etc.)
_DATE_PATTERNS = [
    r"\b(\d{4})[/-](\d{1,2})[/-](\d{1,2})\b",  # YYYY-MM-DD or YYYY/MM/DD
    r"\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b",  # DD/MM/YYYY or MM/DD/YYYY
    r"\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})\b",
    r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b",
]

_MONTH_MAP = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}

# Document type indicators
_TYPE_PATTERNS = {
    "Lab Report": [
        r"(?i)(complete blood count|CBC|laboratory|lab report|test results|blood test)",
        r"(?i)(hemoglobin|hematocrit|glucose|creatinine|cholesterol|HbA1c)",
    ],
    "Prescription": [
        r"(?i)(prescription|Rx|refill|dispense|pharmacy)",
        r"(?i)(tablet|capsule|mg\s+\d|dosage|take\s+\d)",
    ],
    "Physical Exam": [
        r"(?i)(physical exam|examination|clinical exam|vitals|assessment)",
    ],
    "Discharge Summary": [
        r"(?i)(discharge summar|discharge instruction|admitted|hospital stay)",
    ],
    "Imaging Report": [
        r"(?i)(x-ray|xray|CT scan|MRI|ultrasound|radiology|imaging)",
        r"(?i)(impression|findings|contrast|anatomical)",
    ],
}

# Hospital/clinic patterns
_HOSPITAL_PATTERN = re.compile(
    r"(?i)(hospital|medical center|clinic|health center|مستشفى|عيادة|مركز)"
)

# Doctor patterns — require ":" context for doctor/physician labels to avoid false positives
_DOCTOR_PATTERN = re.compile(
    r"(?i)(Dr\.?\s+\w+[\w\s.,-]*|(?:physician|doctor|attending)\s*:\s*[\w\s.,-]+|دكتور\s+\S+(?:\s+\S+)?)"
)


def clean_text(text: str) -> str:
    """Unicode NFKC normalization, collapse whitespace, strip control chars."""
    text = unicodedata.normalize("NFKC", text)
    # Remove control characters except newlines and tabs
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    # Collapse multiple spaces (but preserve newlines)
    text = re.sub(r"[^\S\n]+", " ", text)
    # Collapse 3+ consecutive newlines into 2
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def detect_language(text: str) -> str:
    """Simple language detection based on character scripts."""
    sample = text[:500]
    arabic_count = sum(1 for c in sample if "\u0600" <= c <= "\u06ff")
    latin_count = sum(1 for c in sample if "a" <= c.lower() <= "z")
    if arabic_count > latin_count:
        return "ar"
    # Could add French detection etc., but "en" is safe default
    return "en"


def extract_date(text: str) -> str | None:
    """Extract the first valid date from text, return as YYYY-MM-DD."""
    for pattern in _DATE_PATTERNS:
        match = re.search(pattern, text[:2000])
        if not match:
            continue
        groups = match.groups()
        try:
            if re.match(r"\d{4}", groups[0]):
                # YYYY-MM-DD
                y, m, d = int(groups[0]), int(groups[1]), int(groups[2])
            elif groups[0].isdigit() and groups[1].isdigit() and len(groups) == 3 and groups[2].isdigit() and len(groups[2]) == 4:
                # DD/MM/YYYY — assume DD/MM/YYYY for medical docs
                d, m, y = int(groups[0]), int(groups[1]), int(groups[2])
            elif not groups[0].isdigit():
                # Month DD, YYYY
                month_str = groups[0][:3].lower()
                m = _MONTH_MAP.get(month_str, 0)
                d = int(groups[1].rstrip(","))
                y = int(groups[2])
            else:
                # DD Month YYYY
                d = int(groups[0])
                month_str = groups[1][:3].lower()
                m = _MONTH_MAP.get(month_str, 0)
                y = int(groups[2])

            if 1900 < y < 2100 and 1 <= m <= 12 and 1 <= d <= 31:
                return f"{y:04d}-{m:02d}-{d:02d}"
        except (ValueError, IndexError):
            continue
    return None


def detect_type(text: str) -> str | None:
    """Detect document type from content patterns."""
    for doc_type, patterns in _TYPE_PATTERNS.items():
        for pattern in patterns:
            if re.search(pattern, text[:3000]):
                return doc_type
    return None


def extract_hospital(text: str) -> str | None:
    """Extract hospital/clinic name from header area."""
    header = text[:500]
    lines = header.split("\n")
    for line in lines[:10]:
        if _HOSPITAL_PATTERN.search(line):
            return line.strip()[:100]
    return None


def extract_doctor(text: str) -> str | None:
    """Extract doctor name from text."""
    match = _DOCTOR_PATTERN.search(text[:2000])
    if match:
        return match.group(0).strip()[:100]
    return None


def _validate_date(date_str: str | None) -> str | None:
    """Validate that a date string is YYYY-MM-DD format."""
    if not date_str:
        return None
    match = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", date_str)
    if not match:
        return None
    y, m, d = int(match.group(1)), int(match.group(2)), int(match.group(3))
    if 1900 < y < 2100 and 1 <= m <= 12 and 1 <= d <= 31:
        return date_str
    return None


def _filter_tags(tags: list) -> list[str]:
    """Filter tags against allowlist and sanitize."""
    if not isinstance(tags, list):
        return []
    result = []
    for tag in tags:
        if not isinstance(tag, str):
            continue
        tag_lower = tag.lower().strip()
        if tag_lower in DEFAULT_DOCUMENT_TAGS:
            result.append(tag_lower)
        elif len(tag_lower) >= 3 and len(tag_lower) <= 30:
            # Allow custom tags if they look reasonable
            result.append(tag_lower)
    return result[:10]  # Max 10 tags


async def preprocess_quick(
    text: str,
    llm: MultiLLMClient,
    provider: str | None = None,
) -> PreprocessResult:
    """Quick mode: clean text + LLM prefill for fast field suggestions.

    Used by the /documents/prefill endpoint. Should complete in <3 seconds.
    """
    cleaned = clean_text(text)
    language = detect_language(cleaned)

    # Send to LLM for field extraction
    messages = build_prefill_messages(cleaned)
    llm_result = await llm.chat_completion_json(
        messages=messages,
        provider=provider,
        max_tokens=2000,
        temperature=0.1,
    )

    result = PreprocessResult(cleaned_text=cleaned, language=language)

    if isinstance(llm_result, dict):
        result.suggested_title = llm_result.get("title") or None
        result.suggested_date = _validate_date(llm_result.get("date"))
        result.suggested_hospital = llm_result.get("hospital") or None
        result.suggested_doctor = llm_result.get("doctor") or None
        result.suggested_tags = _filter_tags(llm_result.get("tags", []))
        result.suggested_notes = (llm_result.get("notes") or "")[:200] or None
        result.suggested_type = llm_result.get("type") or None

    return result


def preprocess_full(text: str) -> PreprocessResult:
    """Full mode: comprehensive text cleaning + regex metadata extraction.

    Used by the full extraction pipeline.
    """
    cleaned = clean_text(text)
    language = detect_language(cleaned)

    return PreprocessResult(
        cleaned_text=cleaned,
        suggested_date=extract_date(cleaned),
        suggested_type=detect_type(cleaned),
        suggested_hospital=extract_hospital(cleaned),
        suggested_doctor=extract_doctor(cleaned),
        language=language,
    )
