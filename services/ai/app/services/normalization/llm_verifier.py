"""LLM-based term verification and fallback classification."""

import json

import structlog

from app.prompts.normalization import build_normalization_prompt
from app.services.llm_client import get_llm_client
from app.services.supabase_client import SupabaseClient, get_supabase_client

logger = structlog.get_logger()


async def verify_or_classify(
    raw_term: str,
    context: str = "",
    db: SupabaseClient | None = None,
) -> dict | None:
    """Use LLM to verify a mapping or classify an unknown term.

    First checks the terminology_cache table. If not cached, calls LLM and caches result.

    Returns:
        Dict with canonical_name, loinc_code, confidence, or None if unresolvable.
    """
    if db is None:
        db = get_supabase_client()

    # Check cache
    cached = await db.get_cached_term(raw_term, "lab_result")
    if cached:
        return {
            "canonical_name": cached.get("standard_name"),
            "loinc_code": cached.get("code"),
            "confidence": cached.get("confidence", 0.5),
        }

    # Call LLM
    llm = get_llm_client()
    messages = build_normalization_prompt(raw_term, context)

    try:
        response = await llm.chat_completion(
            messages=messages,
            max_tokens=500,
            temperature=0.1,
            response_format={"type": "json_object"},
        )

        data = json.loads(response.strip())
        canonical_name = data.get("canonical_name")
        loinc_code = data.get("loinc_code")
        confidence = float(data.get("confidence", 0.5))

        # Cache the result
        await db.cache_term({
            "original_term": raw_term,
            "category": "lab_result",
            "standard_name": canonical_name,
            "code": loinc_code,
            "code_system": "LOINC" if loinc_code else None,
            "confidence": confidence,
            "source": "llm_fallback",
        })

        if canonical_name:
            return {
                "canonical_name": canonical_name,
                "loinc_code": loinc_code,
                "confidence": confidence,
            }

    except Exception as e:
        logger.warning("llm_verification_failed", term=raw_term, error=str(e))

    return None
