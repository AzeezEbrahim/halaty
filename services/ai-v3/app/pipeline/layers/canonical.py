"""Layer 4: Canonical mapping — multi-term alias -> embedding similarity -> LLM arbitration.

Four-tier matching:
1. Multi-term alias (instant): extract search terms from raw name, check aliases
2. Embedding similarity (fast): vector search, auto-accept if >= 0.85
3. LLM arbitration (slow): ask Gemini Flash if 0.65-0.85, create new concept if < 0.65

Dimension guard: for lab tests, checks unit compatibility (% vs count_per_vol)
to prevent mixing e.g. Lymphocytes % with Lymphocytes absolute.

Optimized: batch alias checks, batch embeddings, parallel vector searches.
Self-learning: sub-term matches get the original name added as an alias.
"""

import asyncio
import re

import structlog

from app.config import settings
from app.models.extraction import ExtractionResult
from app.prompts.mapping import build_arbitration_messages, build_new_concept_messages
from app.services.llm_client import MultiLLMClient, _extract_json
from app.services.supabase_client import SupabaseClient
from app.utils.unit_converter import classify_unit_dimension

logger = structlog.get_logger()

# Map entity types to concept types
_ENTITY_TO_CONCEPT = {
    "lab_result": "lab_test",
    "medication": "medication",
    "diagnosis": "diagnosis",
    "vital_sign": "vital_sign",
}

# ── Prefix/suffix stripping ──────────────────────────────────────────────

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


# ── Multi-term search extraction ─────────────────────────────────────────

# Parenthetical abbreviation extraction (handles ASCII and fullwidth parens)
_PAREN_RE = re.compile(r"[(\uff08]([^)\uff09]+)[)\uff09]")


def _extract_search_terms(raw_name: str) -> list[str]:
    """Generate multiple lowercase search candidates from a raw test name.

    Returns terms in priority order (most specific first).
    Example: "HEMATOCRIT (HCT)" -> ["hematocrit (hct)", "hct", "hematocrit"]
    Example: "LDL CHOL., CALCULATED" -> ["ldl chol., calculated", "ldl chol.", "ldl"]
    """
    terms: list[str] = []
    seen: set[str] = set()

    def _add(t: str) -> None:
        t = t.strip()
        if t and t not in seen:
            seen.add(t)
            terms.append(t)

    lower = raw_name.lower().strip()
    _add(lower)  # Full name

    # Extract parenthetical abbreviation: "hematocrit (hct)" -> "hct"
    paren_match = _PAREN_RE.search(lower)
    if paren_match:
        abbrev = paren_match.group(1).strip()
        _add(abbrev)
        # Name without parenthetical: "hematocrit"
        without_parens = _PAREN_RE.sub("", lower).strip()
        _add(without_parens)

    # Before comma: "ldl chol., calculated" -> "ldl chol."
    if "," in lower:
        before_comma = lower.split(",")[0].strip()
        _add(before_comma)

    # First word if short (likely abbreviation): "ldl" from "ldl chol., calculated"
    first_word = lower.split()[0] if lower else ""
    if first_word and len(first_word) <= 6:
        _add(first_word)

    # Affix-stripped forms of all terms collected so far
    for t in list(terms):
        stripped = _strip_medical_affixes(t)
        if stripped:
            _add(stripped)

    return terms


# ── Dimension guard ──────────────────────────────────────────────────────

def _unit_compatible(entity_unit: str | None, concept_unit: str | None) -> bool:
    """Check if extracted unit is dimensionally compatible with concept unit.

    Only rejects when CERTAIN of incompatibility: percent vs count/concentration.
    Lenient for everything else — false negatives (missing a mismatch) are better
    than false positives (rejecting a valid match) since normalization can still
    convert between compatible units.
    """
    if not entity_unit or not concept_unit:
        return True  # Missing info — can't reject

    dim_entity = classify_unit_dimension(entity_unit)
    dim_concept = classify_unit_dimension(concept_unit)

    # Lenient for unknown or unclassifiable units
    if dim_entity in ("unknown", "other") or dim_concept in ("unknown", "other"):
        return True

    # Only reject when clearly incompatible
    # percent vs count/concentration
    if dim_entity == "percent" and dim_concept in ("count_per_vol", "concentration"):
        return False
    if dim_concept == "percent" and dim_entity in ("count_per_vol", "concentration"):
        return False
    # concentration vs mass_or_volume (e.g. g/dL vs pg — MCHC vs MCH)
    if dim_entity == "concentration" and dim_concept == "mass_or_volume":
        return False
    if dim_entity == "mass_or_volume" and dim_concept == "concentration":
        return False

    return True


# ── Entity descriptor: lightweight reference to an entity + its type ─────

class _EntityRef:
    """Lightweight reference linking an extracted entity to its concept type."""
    __slots__ = ("name", "concept_type", "user_id", "unit")

    def __init__(self, name: str, concept_type: str, user_id: str | None, unit: str | None = None):
        self.name = name
        self.concept_type = concept_type
        self.user_id = user_id
        self.unit = unit


def _build_match_dict(alias_result: dict, method: str = "alias") -> dict:
    """Build a match cache entry from a DB concept row."""
    return {
        "canonical_name": alias_result["canonical_name"],
        "method": method,
        "code": alias_result.get("canonical_code"),
        "code_system": alias_result.get("code_system"),
        "category": alias_result.get("category"),
        "canonical_unit": alias_result.get("canonical_unit"),
        "metadata": alias_result.get("metadata") or {},
        "concept_id": alias_result.get("id"),
        "needs_review": False,
    }


def _dedup_key(ref: _EntityRef) -> tuple:
    """Build dedup key: (name_lower, concept_type, dim) for lab tests, else (name_lower, concept_type)."""
    if ref.concept_type == "lab_test" and ref.unit:
        dim = classify_unit_dimension(ref.unit)
        return (ref.name.lower(), ref.concept_type, dim)
    return (ref.name.lower(), ref.concept_type)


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
            entity_refs.append(_EntityRef(lab.test_name.strip(), "lab_test", user_id, lab.unit))
    for med in result.medications:
        if med.name and med.name.strip():
            entity_refs.append(_EntityRef(med.name.strip(), "medication", user_id))
    for diag in result.diagnoses:
        if diag.name and diag.name.strip():
            entity_refs.append(_EntityRef(diag.name.strip(), "diagnosis", user_id))

    if not entity_refs:
        logger.info("canonical_mapping_complete", mapped=0, unmapped=0)
        return result

    # Dedup by (name_lower, concept_type, dim) — map unique key -> first ref
    seen: dict[tuple, _EntityRef] = {}
    for ref in entity_refs:
        key = _dedup_key(ref)
        if key not in seen:
            seen[key] = ref
    unique_refs = list(seen.values())

    logger.info(
        "canonical_batch_start",
        total_entities=len(entity_refs),
        unique_entities=len(unique_refs),
    )

    # ── Step 2: Multi-term alias search with dimension guard ────────────
    # Results cache: dedup_key -> match dict or None
    match_cache: dict[tuple, dict | None] = {}
    needs_embedding: list[_EntityRef] = []

    for ref in unique_refs:
        key = _dedup_key(ref)
        search_terms = _extract_search_terms(ref.name)
        matched = False

        for term in search_terms:
            try:
                alias_results = await db.get_canonical_by_alias_all(term, ref.concept_type, ref.user_id)
            except Exception as e:
                logger.warning("canonical_alias_check_failed", term=term, error=str(e))
                continue

            for alias_result in alias_results:
                # Dimension guard: check unit compatibility for lab tests
                if ref.concept_type == "lab_test" and not _unit_compatible(
                    ref.unit, alias_result.get("canonical_unit")
                ):
                    logger.debug(
                        "canonical_dim_mismatch",
                        term=ref.name,
                        concept=alias_result["canonical_name"],
                        entity_unit=ref.unit,
                        concept_unit=alias_result.get("canonical_unit"),
                    )
                    continue  # Skip dimension-incompatible, try next match

                match_cache[key] = _build_match_dict(alias_result, "alias")
                matched = True

                # Self-learn: if matched via sub-term, add original name as alias
                if term != ref.name.lower().strip() and alias_result.get("id"):
                    await _add_alias(db, alias_result["id"], ref.name)

                break  # Found compatible match, stop iterating alias_results

            if matched:
                break  # Stop iterating search terms

        if not matched:
            needs_embedding.append(ref)

    logger.info(
        "canonical_alias_done",
        alias_hits=len(unique_refs) - len(needs_embedding),
        needs_embedding=len(needs_embedding),
    )

    # ── Step 3: Batch embed unmatched names ──────────────────────────────
    if needs_embedding:
        embed_texts = [ref.name for ref in needs_embedding]
        try:
            embeddings = await llm.get_embeddings_batch(embed_texts, user=user_id)
        except Exception as e:
            logger.error("canonical_batch_embed_failed", error=str(e))
            # Fallback: mark all as unmapped
            for ref in needs_embedding:
                key = _dedup_key(ref)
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
                key = _dedup_key(ref)

                if isinstance(search_result, Exception):
                    logger.warning("canonical_vector_search_failed", term=ref.name, error=str(search_result))
                    needs_creation.append(ref)
                    continue

                if not search_result:
                    needs_creation.append(ref)
                    continue

                # Find best dimension-compatible candidate
                accepted = False
                compatible_candidates: list[dict] = []

                for candidate in search_result:
                    # Dimension guard for embedding matches too
                    if ref.concept_type == "lab_test" and not _unit_compatible(
                        ref.unit, candidate.get("canonical_unit")
                    ):
                        continue
                    compatible_candidates.append(candidate)

                if not compatible_candidates:
                    needs_creation.append(ref)
                    continue

                best = compatible_candidates[0]
                similarity = best.get("similarity", 0)

                if similarity >= settings.canonical_high_threshold:
                    # Auto-accept — add alias for future lookups
                    await _add_alias(db, best["id"], ref.name)
                    match_cache[key] = _build_match_dict(best, "embedding")
                    accepted = True
                elif similarity >= settings.canonical_medium_threshold:
                    needs_arbitration.append((ref, compatible_candidates))
                else:
                    needs_creation.append(ref)

            # ── Step 6: LLM arbitration (sequential — few entities) ──────
            for ref, candidates in needs_arbitration:
                key = _dedup_key(ref)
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
                key = _dedup_key(ref)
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
        # Build lookup key with dimension
        ref = _EntityRef(name, "lab_test", user_id, lab.unit)
        key = _dedup_key(ref)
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
            user=user_id,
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
                        return _build_match_dict(candidate, "llm")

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
            user=user_id,
        )

        parsed = _extract_json(content)
        if not parsed or not isinstance(parsed, dict):
            return None

        canonical_name = parsed.get("canonical_name")
        if not canonical_name:
            return None

        # Check if this concept already exists (LLM often recognizes garbled OCR
        # as an existing concept — e.g. "HENOXOLBIN (HGB)" -> "Hemoglobin")
        existing = await db.get_canonical_by_alias(canonical_name, concept_type, user_id)
        if existing:
            # Concept exists — just add the raw OCR name as an alias
            await _add_alias(db, existing["id"], raw_name)
            logger.info(
                "canonical_reuse_existing",
                raw=raw_name,
                canonical=canonical_name,
            )
            return _build_match_dict(existing, "llm")

        # Truly new concept — generate embedding and insert
        embedding = await llm.get_embedding(canonical_name, user=user_id)

        concept_data = {
            "user_id": user_id,  # NULL = global, non-NULL = per-user
            "concept_type": concept_type,
            "canonical_name": canonical_name,
            "canonical_code": parsed.get("code"),
            "code_system": parsed.get("code_system"),
            "aliases": [raw_name.lower().strip()],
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
    """Add an alias to an existing canonical concept (fetch-then-update).

    Always stores lowercase to ensure case-insensitive matching.
    """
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

        # Normalize to lowercase
        alias_lower = alias.lower().strip()
        if not alias_lower:
            return

        # Check if alias already exists
        if alias_lower in current_aliases:
            return

        # Append and update
        current_aliases.append(alias_lower)
        await db.update_canonical_concept(concept_id, {"aliases": current_aliases})
        logger.debug("alias_added", concept_id=concept_id, alias=alias_lower)
    except Exception as e:
        logger.debug("add_alias_failed", concept_id=concept_id, alias=alias, error=str(e))
