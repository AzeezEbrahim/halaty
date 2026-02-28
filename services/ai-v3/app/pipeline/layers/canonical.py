"""Layer 4: Canonical mapping — alias -> prefix-strip -> embedding similarity -> LLM arbitration.

Four-tier matching:
1. Exact alias (instant): check aliases array in canonical_concepts
1.5 Prefix/suffix stripping (free): strip common medical prefixes/suffixes, retry alias
2. Embedding similarity (fast): vector search, auto-accept if >= 0.85
3. LLM arbitration (slow): ask Gemini Flash if 0.65-0.85, create new concept if < 0.65

Optimized: batch alias checks, batch embeddings, parallel vector searches.
Self-learning: stripped-form matches get the original name added as an alias.
"""

import asyncio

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

# ── Prefix/suffix stripping (Tier 1.5) ──────────────────────────────────

_STRIP_PREFIXES = [
    "serum ", "blood ", "plasma ", "s. ", "total ", "fasting ", "random ",
    "urine ", "whole blood ", "free ", "direct ", "indirect ",
]
_STRIP_SUFFIXES = [
    " level", " levels", " count", " test", " value", " result",
    " measurement", " concentration",
]


def _strip_medical_affixes(name: str) -> str | None:
    """Strip common medical prefixes/suffixes from a name.

    Returns stripped name if any affix was removed, None otherwise.
    """
    lower = name.lower().strip()
    changed = False

    for prefix in _STRIP_PREFIXES:
        if lower.startswith(prefix):
            lower = lower[len(prefix):]
            changed = True
            break  # Only strip one prefix

    for suffix in _STRIP_SUFFIXES:
        if lower.endswith(suffix):
            lower = lower[:-len(suffix)]
            changed = True
            break  # Only strip one suffix

    if changed and lower:
        return lower
    return None


# ── Entity descriptor: lightweight reference to an entity + its type ─────

class _EntityRef:
    """Lightweight reference linking an extracted entity to its concept type."""
    __slots__ = ("name", "concept_type", "user_id")

    def __init__(self, name: str, concept_type: str, user_id: str | None):
        self.name = name
        self.concept_type = concept_type
        self.user_id = user_id


async def run_canonical_mapping(
    result: ExtractionResult,
    db: SupabaseClient,
    llm: MultiLLMClient,
    user_id: str | None = None,
) -> ExtractionResult:
    """Layer 4: Map extracted entities to canonical concepts (batched)."""

    # ── Step 1: Collect all entity refs with dedup ───────────────────────
    entity_refs: list[_EntityRef] = []
    for lab in result.lab_results:
        if lab.test_name and lab.test_name.strip():
            entity_refs.append(_EntityRef(lab.test_name.strip(), "lab_test", user_id))
    for med in result.medications:
        if med.name and med.name.strip():
            entity_refs.append(_EntityRef(med.name.strip(), "medication", user_id))
    for diag in result.diagnoses:
        if diag.name and diag.name.strip():
            entity_refs.append(_EntityRef(diag.name.strip(), "diagnosis", user_id))

    if not entity_refs:
        logger.info("canonical_mapping_complete", mapped=0, unmapped=0)
        return result

    # Dedup by (name_lower, concept_type) — map unique key → first ref
    seen: dict[tuple[str, str], _EntityRef] = {}
    for ref in entity_refs:
        key = (ref.name.lower(), ref.concept_type)
        if key not in seen:
            seen[key] = ref
    unique_refs = list(seen.values())

    logger.info(
        "canonical_batch_start",
        total_entities=len(entity_refs),
        unique_entities=len(unique_refs),
    )

    # ── Step 2: Batch alias check ────────────────────────────────────────
    # Results cache: (name_lower, concept_type) → match dict or None
    match_cache: dict[tuple[str, str], dict | None] = {}
    needs_embedding: list[_EntityRef] = []

    alias_tasks = [
        db.get_canonical_by_alias(ref.name, ref.concept_type, ref.user_id)
        for ref in unique_refs
    ]
    alias_results = await asyncio.gather(*alias_tasks, return_exceptions=True)

    for ref, alias_result in zip(unique_refs, alias_results):
        key = (ref.name.lower(), ref.concept_type)
        if isinstance(alias_result, Exception):
            logger.warning("canonical_alias_check_failed", term=ref.name, error=str(alias_result))
            needs_embedding.append(ref)
            continue
        if alias_result:
            match_cache[key] = {
                "canonical_name": alias_result["canonical_name"],
                "method": "alias",
                "code": alias_result.get("canonical_code"),
                "code_system": alias_result.get("code_system"),
                "category": alias_result.get("category"),
                "canonical_unit": alias_result.get("canonical_unit"),
                "metadata": alias_result.get("metadata") or {},
                "concept_id": alias_result.get("id"),
                "needs_review": False,
            }
        else:
            needs_embedding.append(ref)

    logger.info(
        "canonical_alias_done",
        alias_hits=len(unique_refs) - len(needs_embedding),
        needs_embedding=len(needs_embedding),
    )

    # ── Step 2.5: Prefix/suffix stripping (Tier 1.5) ─────────────────────
    # Free pre-match: strip common prefixes/suffixes and retry alias lookup.
    # Self-learning: if found, add original name as alias for future instant hits.
    still_needs_embedding: list[_EntityRef] = []

    if needs_embedding:
        strip_tasks = []
        strip_refs: list[tuple[_EntityRef, str]] = []  # (ref, stripped_name)
        no_strip_refs: list[_EntityRef] = []

        for ref in needs_embedding:
            stripped = _strip_medical_affixes(ref.name)
            if stripped:
                strip_tasks.append(
                    db.get_canonical_by_alias(stripped, ref.concept_type, ref.user_id)
                )
                strip_refs.append((ref, stripped))
            else:
                no_strip_refs.append(ref)

        still_needs_embedding.extend(no_strip_refs)

        if strip_tasks:
            strip_results = await asyncio.gather(*strip_tasks, return_exceptions=True)
            strip_hit_count = 0

            for (ref, stripped), strip_result in zip(strip_refs, strip_results):
                key = (ref.name.lower(), ref.concept_type)
                if isinstance(strip_result, Exception) or not strip_result:
                    still_needs_embedding.append(ref)
                    continue

                # Match found via stripping — cache it
                match_cache[key] = {
                    "canonical_name": strip_result["canonical_name"],
                    "method": "alias_stripped",
                    "code": strip_result.get("canonical_code"),
                    "code_system": strip_result.get("code_system"),
                    "category": strip_result.get("category"),
                    "canonical_unit": strip_result.get("canonical_unit"),
                    "metadata": strip_result.get("metadata") or {},
                    "concept_id": strip_result.get("id"),
                    "needs_review": False,
                }
                strip_hit_count += 1

                # Self-learn: add original name as alias for future instant hits
                if strip_result.get("id"):
                    await _add_alias(db, strip_result["id"], ref.name)

            if strip_hit_count:
                logger.info("canonical_strip_hits", count=strip_hit_count)

        needs_embedding = still_needs_embedding

    # ── Step 3: Batch embed unmatched names ──────────────────────────────
    if needs_embedding:
        embed_texts = [ref.name for ref in needs_embedding]
        try:
            embeddings = await llm.get_embeddings_batch(embed_texts)
        except Exception as e:
            logger.error("canonical_batch_embed_failed", error=str(e))
            # Fallback: mark all as unmapped
            for ref in needs_embedding:
                key = (ref.name.lower(), ref.concept_type)
                match_cache[key] = None
            embeddings = []

        # ── Step 4: Parallel vector search ───────────────────────────────
        if embeddings:
            search_tasks = [
                db.match_canonical_concepts(
                    query_embedding=emb,
                    concept_type=ref.concept_type,
                    user_id=ref.user_id,
                    threshold=settings.canonical_medium_threshold,
                    count=5,
                )
                for ref, emb in zip(needs_embedding, embeddings)
            ]
            search_results = await asyncio.gather(*search_tasks, return_exceptions=True)

            # ── Step 5: Process vector search results ────────────────────
            needs_arbitration: list[tuple[_EntityRef, list[dict]]] = []
            needs_creation: list[_EntityRef] = []

            for ref, emb, search_result in zip(needs_embedding, embeddings, search_results):
                key = (ref.name.lower(), ref.concept_type)

                if isinstance(search_result, Exception):
                    logger.warning("canonical_vector_search_failed", term=ref.name, error=str(search_result))
                    needs_creation.append(ref)
                    continue

                if not search_result:
                    needs_creation.append(ref)
                    continue

                best = search_result[0]
                similarity = best.get("similarity", 0)

                if similarity >= settings.canonical_high_threshold:
                    # Auto-accept — add alias for future lookups
                    await _add_alias(db, best["id"], ref.name)
                    match_cache[key] = {
                        "canonical_name": best["canonical_name"],
                        "method": "embedding",
                        "code": best.get("canonical_code"),
                        "code_system": best.get("code_system"),
                        "category": best.get("category"),
                        "canonical_unit": best.get("canonical_unit"),
                        "metadata": best.get("metadata") or {},
                        "concept_id": best.get("id"),
                        "needs_review": False,
                    }
                elif similarity >= settings.canonical_medium_threshold:
                    needs_arbitration.append((ref, search_result))
                else:
                    needs_creation.append(ref)

            # ── Step 6: LLM arbitration (sequential — few entities) ──────
            for ref, candidates in needs_arbitration:
                key = (ref.name.lower(), ref.concept_type)
                arb_result = await _llm_arbitrate(
                    raw_name=ref.name,
                    concept_type=ref.concept_type,
                    candidates=candidates,
                    db=db,
                    llm=llm,
                    user_id=ref.user_id,
                )
                match_cache[key] = arb_result

            # ── Step 7: Create new concepts (sequential — few entities) ──
            for ref in needs_creation:
                key = (ref.name.lower(), ref.concept_type)
                new_result = await _create_new_concept(
                    ref.name, ref.concept_type, db, llm, ref.user_id
                )
                match_cache[key] = new_result

    # ── Step 8: Apply results back to entities ───────────────────────────
    mapped = 0
    unmapped = 0

    for lab in result.lab_results:
        name = (lab.test_name or "").strip()
        if not name:
            continue
        key = (name.lower(), "lab_test")
        match = match_cache.get(key)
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
            # Propagate metadata for normalization layer
            lab.concept_metadata = match.get("metadata") or None
            lab.concept_id = match.get("concept_id")
            mapped += 1
        else:
            lab.mapping_method = "unmapped"
            lab.needs_review = True
            unmapped += 1

    for med in result.medications:
        name = (med.name or "").strip()
        if not name:
            continue
        key = (name.lower(), "medication")
        match = match_cache.get(key)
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

    for diag in result.diagnoses:
        name = (diag.name or "").strip()
        if not name:
            continue
        key = (name.lower(), "diagnosis")
        match = match_cache.get(key)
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
                            "metadata": candidate.get("metadata") or {},
                            "concept_id": candidate.get("id"),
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
    """Create a new canonical concept via LLM standardization.

    After LLM returns a canonical_name, checks if that concept already exists
    in the DB (global or user-specific). If so, links via alias instead of
    inserting a duplicate.
    """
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

        # Check if this concept already exists (LLM often recognizes garbled OCR
        # as an existing concept — e.g. "HENOXOLBIN (HGB)" → "Hemoglobin")
        existing = await db.get_canonical_by_alias(canonical_name, concept_type, user_id)
        if existing:
            # Concept exists — just add the raw OCR name as an alias
            await _add_alias(db, existing["id"], raw_name)
            logger.info(
                "canonical_reuse_existing",
                raw=raw_name,
                canonical=canonical_name,
            )
            return {
                "canonical_name": existing["canonical_name"],
                "method": "llm",
                "code": existing.get("canonical_code"),
                "code_system": existing.get("code_system"),
                "category": existing.get("category"),
                "canonical_unit": existing.get("canonical_unit"),
                "metadata": existing.get("metadata") or {},
                "concept_id": existing.get("id"),
                "needs_review": False,
            }

        # Truly new concept — generate embedding and insert
        embedding = await llm.get_embedding(canonical_name)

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
            "metadata": {},
            "concept_id": inserted.get("id") if inserted else None,
            "needs_review": True,
        }

    except Exception as e:
        logger.warning("canonical_create_concept_failed", term=raw_name, error=str(e))
        return None


async def _add_alias(db: SupabaseClient, concept_id: str, alias: str) -> None:
    """Add an alias to an existing canonical concept (fetch-then-update)."""
    try:
        # Fetch current concept to get existing aliases
        resp = await db._client.get(
            "/canonical_concepts",
            params={"id": f"eq.{concept_id}", "select": "aliases"},
        )
        rows = resp.json()
        if not rows:
            return

        current_aliases: list[str] = rows[0].get("aliases") or []

        # Check if alias already exists (case-insensitive)
        alias_lower = alias.lower()
        if any(a.lower() == alias_lower for a in current_aliases):
            return

        # Append and update
        current_aliases.append(alias)
        await db.update_canonical_concept(concept_id, {"aliases": current_aliases})
        logger.debug("alias_added", concept_id=concept_id, alias=alias)
    except Exception as e:
        logger.debug("add_alias_failed", concept_id=concept_id, alias=alias, error=str(e))
