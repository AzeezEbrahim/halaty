"""Fast path prefill — regex-first, Gemini Flash fallback (<3s).

Used by /documents/prefill endpoint. Extracts document metadata
quickly without running the full pipeline.
"""

import re
import unicodedata

import structlog

from app.models.pipeline import PreprocessResult
from app.prompts.extraction import build_prefill_messages
from app.services.llm_client import MultiLLMClient
from app.utils.date_parser import extract_date, validate_date

logger = structlog.get_logger()

VALID_TAGS = {"lab tests", "medication", "vital sign", "diagnosis"}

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

_HOSPITAL_PATTERN = re.compile(
    r"(?i)(hospital|medical center|clinic|health center|مستشفى|عيادة|مركز)"
)

_DOCTOR_PATTERN = re.compile(
    r"(?i)(Dr\.?\s+\w+[\w\s.,-]*|(?:physician|doctor|attending)\s*:\s*[\w\s.,-]+|دكتور\s+\S+(?:\s+\S+)?)"
)


def clean_text(text: str) -> str:
    """Unicode NFKC normalization, collapse whitespace, strip control chars."""
    text = unicodedata.normalize("NFKC", text)
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    text = re.sub(r"[^\S\n]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def detect_language(text: str) -> str:
    """Simple language detection based on character scripts."""
    sample = text[:500]
    arabic_count = sum(1 for c in sample if "\u0600" <= c <= "\u06ff")
    latin_count = sum(1 for c in sample if "a" <= c.lower() <= "z")
    return "ar" if arabic_count > latin_count else "en"


def detect_type(text: str) -> str | None:
    for doc_type, patterns in _TYPE_PATTERNS.items():
        for pattern in patterns:
            if re.search(pattern, text[:3000]):
                return doc_type
    return None


def extract_hospital(text: str) -> str | None:
    header = text[:500]
    lines = header.split("\n")
    for line in lines[:10]:
        if _HOSPITAL_PATTERN.search(line):
            return line.strip()[:100]
    return None


def extract_doctor(text: str) -> str | None:
    match = _DOCTOR_PATTERN.search(text[:2000])
    if match:
        return match.group(0).strip()[:100]
    return None


def _filter_tags(tags: list) -> list[str]:
    """Filter tags to only the 4 valid categories."""
    if not isinstance(tags, list):
        return []
    result = []
    for tag in tags:
        if not isinstance(tag, str):
            continue
        tag_lower = tag.lower().strip()
        if tag_lower in VALID_TAGS:
            result.append(tag_lower)
    return result


def _verify_in_text(name: str | None, text: str, min_token_ratio: float = 0.5) -> str | None:
    """Verify that an LLM-suggested name actually appears in the OCR text.

    Splits the name into tokens and checks how many appear in the text.
    Returns the name if enough tokens match, None otherwise.
    This catches hallucinated names that the LLM fabricated.
    """
    if not name or not text:
        return None

    text_lower = text.lower()
    # Split into meaningful tokens (words >= 2 chars)
    tokens = [t for t in re.split(r"[\s.,;:()/-]+", name.lower()) if len(t) >= 2]
    if not tokens:
        return None

    matched = sum(1 for t in tokens if t in text_lower)
    ratio = matched / len(tokens)

    if ratio >= min_token_ratio:
        return name
    return None


async def preprocess_quick(
    text: str,
    llm: MultiLLMClient,
    provider: str | None = None,
) -> PreprocessResult:
    """Quick mode: clean text + LLM prefill for fast field suggestions (<3s)."""
    cleaned = clean_text(text)
    language = detect_language(cleaned)

    messages = build_prefill_messages(cleaned)
    llm_result = await llm.chat_completion_json(
        messages=messages,
        provider=provider or "gemini-lite",
        max_tokens=1000,
        temperature=0.1,
    )

    result = PreprocessResult(cleaned_text=cleaned, language=language)

    if isinstance(llm_result, dict):
        result.suggested_title = llm_result.get("title") or None
        result.suggested_date = validate_date(llm_result.get("date"))
        result.suggested_tags = _filter_tags(llm_result.get("tags", []))
        result.suggested_notes = (llm_result.get("notes") or "")[:200] or None
        result.suggested_type = llm_result.get("type") or None

        # Post-verify: null out doctor/hospital if not found in OCR text
        # This catches LLM hallucinations — fabricated names that don't exist
        raw_hospital = llm_result.get("hospital") or None
        raw_doctor = llm_result.get("doctor") or None
        result.suggested_hospital = _verify_in_text(raw_hospital, cleaned)
        result.suggested_doctor = _verify_in_text(raw_doctor, cleaned)

        if raw_hospital and not result.suggested_hospital:
            logger.info("prefill_hospital_rejected", suggested=raw_hospital)
        if raw_doctor and not result.suggested_doctor:
            logger.info("prefill_doctor_rejected", suggested=raw_doctor)

    return result


def preprocess_full(text: str) -> PreprocessResult:
    """Full mode: comprehensive text cleaning + regex metadata extraction."""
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
