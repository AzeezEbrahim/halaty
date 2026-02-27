"""Layer 5: Canonical mapping — alias -> embedding similarity -> LLM arbitration.

Three-tier matching:
1. Exact alias (instant): check aliases array in canonical_concepts
2. Embedding similarity (fast): vector search, auto-accept if >= 0.85
3. LLM arbitration (slow): ask Gemini Flash if 0.65-0.85, create new concept if < 0.65
"""

import structlog

from app.config import settings
from app.models.extraction import ExtractionResult
from app.prompts.mapping import build_arbitration_messages, build_new_concept_messages
from app.services.llm_client import MultiLLMClient, _extract_json
from app.services.supabase_client import SupabaseClient

logger = structlog.get_logger()

# Map entity types to concept types
_ENTITY_TO_CONCEPT = {
    "lab_result": "lab_test",
    "medication": "medication",
    "diagnosis": "diagnosis",
    "vital_sign": "vital_sign",
}


async def run_canonical_mapping(
    result: ExtractionResult,
    db: SupabaseClient,
    llm: MultiLLMClient,
    user_id: str | None = None,
) -> ExtractionResult:
    """Layer 5: Map extracted entities to canonical concepts."""
    mapped = 0
    unmapped = 0

    # Map lab results
    for lab in result.lab_results:
        match = await _map_entity(lab.test_name, "lab_test", db, llm, user_id)
        if match:
            lab.canonical_name = match.get("canonical_name")
            lab.mapping_method = match.get("method")
            if match.get("canonical_unit"):
                lab.canonical_unit = lab.canonical_unit or match["canonical_unit"]
            if match.get("category"):
                lab.category = match["category"]
            if match.get("code"):
                lab.test_code = match["code"]
            lab.needs_review = match.get("needs_review", False)
            mapped += 1
        else:
            lab.mapping_method = "unmapped"
            lab.needs_review = True
            unmapped += 1

    # Map medications
    for med in result.medications:
        match = await _map_entity(med.name, "medication", db, llm, user_id)
        if match:
            med.canonical_name = match.get("canonical_name")
            med.mapping_method = match.get("method")
            if match.get("code"):
                med.medication_code = match["code"]
            med.needs_review = match.get("needs_review", False)
            mapped += 1
        else:
            med.mapping_method = "unmapped"
            med.needs_review = True
            unmapped += 1

    # Map diagnoses
    for diag in result.diagnoses:
        match = await _map_entity(diag.name, "diagnosis", db, llm, user_id)
        if match:
            diag.canonical_name = match.get("canonical_name")
            diag.mapping_method = match.get("method")
            if match.get("code"):
                diag.diagnosis_code = match["code"]
            if match.get("code_system"):
                diag.code_system = match["code_system"]
            diag.needs_review = match.get("needs_review", False)
            mapped += 1
        else:
            diag.mapping_method = "unmapped"
            diag.needs_review = True
            unmapped += 1

    logger.info("canonical_mapping_complete", mapped=mapped, unmapped=unmapped)
    return result


async def _map_entity(
    raw_name: str,
    concept_type: str,
    db: SupabaseClient,
    llm: MultiLLMClient,
    user_id: str | None = None,
) -> dict | None:
    """Map a single entity name to a canonical concept.

    Returns dict with canonical_name, method, code, category, etc. or None.
    """
    if not raw_name or not raw_name.strip():
        return None

    name_clean = raw_name.strip()

    # Tier 1: Exact alias match
    concept = await db.get_canonical_by_alias(name_clean, concept_type, user_id)
    if concept:
        return {
            "canonical_name": concept["canonical_name"],
            "method": "alias",
            "code": concept.get("canonical_code"),
            "code_system": concept.get("code_system"),
            "category": concept.get("category"),
            "canonical_unit": concept.get("canonical_unit"),
            "needs_review": False,
        }

    # Tier 2: Embedding similarity
    try:
        embedding = await llm.get_embedding(name_clean)
        matches = await db.match_canonical_concepts(
            query_embedding=embedding,
            concept_type=concept_type,
            user_id=user_id,
            threshold=settings.canonical_medium_threshold,
            count=5,
        )

        if matches:
            best = matches[0]
            similarity = best.get("similarity", 0)

            if similarity >= settings.canonical_high_threshold:
                # Auto-accept
                # Add the raw name as an alias for future lookups
                await _add_alias(db, best["id"], name_clean)
                return {
                    "canonical_name": best["canonical_name"],
                    "method": "embedding",
                    "code": best.get("canonical_code"),
                    "code_system": best.get("code_system"),
                    "category": best.get("category"),
                    "canonical_unit": best.get("canonical_unit"),
                    "needs_review": False,
                }

            elif similarity >= settings.canonical_medium_threshold:
                # Tier 3: LLM arbitration
                return await _llm_arbitrate(
                    raw_name=name_clean,
                    concept_type=concept_type,
                    candidates=matches,
                    db=db,
                    llm=llm,
                    user_id=user_id,
                )

    except Exception as e:
        logger.warning("canonical_embedding_search_failed", term=name_clean, error=str(e))

    # Below threshold or no matches — create new concept
    return await _create_new_concept(name_clean, concept_type, db, llm, user_id)


async def _llm_arbitrate(
    raw_name: str,
    concept_type: str,
    candidates: list[dict],
    db: SupabaseClient,
    llm: MultiLLMClient,
    user_id: str | None,
) -> dict | None:
    """Tier 3: Ask LLM which candidate best matches."""
    messages = build_arbitration_messages(raw_name, concept_type, candidates)

    try:
        content = await llm.chat_completion(
            messages=messages,
            provider="gemini",
            max_tokens=500,
            temperature=0.1,
        )

        parsed = _extract_json(content)
        if parsed and isinstance(parsed, dict):
            match_name = parsed.get("match")
            confidence = parsed.get("confidence", 0)

            if match_name and confidence >= 0.7:
                # Find the matching candidate
                for candidate in candidates:
                    if candidate["canonical_name"].lower() == match_name.lower():
                        await _add_alias(db, candidate["id"], raw_name)
                        return {
                            "canonical_name": candidate["canonical_name"],
                            "method": "llm",
                            "code": candidate.get("canonical_code"),
                            "code_system": candidate.get("code_system"),
                            "category": candidate.get("category"),
                            "canonical_unit": candidate.get("canonical_unit"),
                            "needs_review": False,
                        }

    except Exception as e:
        logger.warning("canonical_llm_arbitration_failed", term=raw_name, error=str(e))

    # LLM said no match — create new concept
    return await _create_new_concept(raw_name, concept_type, db, llm, user_id)


async def _create_new_concept(
    raw_name: str,
    concept_type: str,
    db: SupabaseClient,
    llm: MultiLLMClient,
    user_id: str | None,
) -> dict | None:
    """Create a new canonical concept via LLM standardization."""
    messages = build_new_concept_messages(raw_name, concept_type)

    try:
        content = await llm.chat_completion(
            messages=messages,
            provider="gemini",
            max_tokens=500,
            temperature=0.1,
        )

        parsed = _extract_json(content)
        if not parsed or not isinstance(parsed, dict):
            return None

        canonical_name = parsed.get("canonical_name")
        if not canonical_name:
            return None

        # Generate embedding for the new concept
        embedding = await llm.get_embedding(canonical_name)

        # Insert into DB
        concept_data = {
            "user_id": user_id,  # NULL = global, non-NULL = per-user
            "concept_type": concept_type,
            "canonical_name": canonical_name,
            "canonical_code": parsed.get("code"),
            "code_system": parsed.get("code_system"),
            "aliases": [raw_name],
            "category": parsed.get("category"),
            "embedding": embedding,
        }

        inserted = await db.insert_canonical_concept(concept_data)

        return {
            "canonical_name": canonical_name,
            "method": "llm",
            "code": parsed.get("code"),
            "code_system": parsed.get("code_system"),
            "category": parsed.get("category"),
            "canonical_unit": None,
            "needs_review": True,
        }

    except Exception as e:
        logger.warning("canonical_create_concept_failed", term=raw_name, error=str(e))
        return None


async def _add_alias(db: SupabaseClient, concept_id: str, alias: str) -> None:
    """Add an alias to an existing canonical concept."""
    try:
        # Use raw SQL append via PostgREST — append to aliases array
        # PostgREST doesn't support array_append directly, so we fetch + update
        pass  # Skip for now — alias addition is an optimization, not critical
    except Exception as e:
        logger.debug("add_alias_failed", concept_id=concept_id, alias=alias, error=str(e))
