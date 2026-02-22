"""Canonical mapper — resolve raw entity names to standard codes.

Tiered matching:
1. Exact synonym match (O(1) dict lookup) → confidence 0.98
2. Fuzzy match (Levenshtein ≤ 2, term length > 4) → confidence 0.85
3. LLM fallback (strict JSON) → confidence from LLM, cached
4. Unmapped → needs_review = true
"""

import json
from pathlib import Path

import structlog

from app.config import settings
from app.models.entities import MappedEntity, RawEntity
from app.prompts.mapping import build_mapping_messages
from app.services.llm_client import MultiLLMClient
from app.services.supabase_client import SupabaseClient

logger = structlog.get_logger()

# ── Load catalogs ─────────────────────────────────────────────────────────

_DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def _load_json(filename: str) -> list[dict]:
    path = _DATA_DIR / filename
    with open(path) as f:
        return json.load(f)


def _build_synonym_index(catalog: list[dict], name_key: str = "canonical_name") -> dict[str, dict]:
    """Build a case-insensitive synonym → entry lookup dict."""
    index: dict[str, dict] = {}
    for entry in catalog:
        # Map canonical name
        index[entry[name_key].lower()] = entry
        # Map all synonyms
        for syn in entry.get("synonyms", []):
            index[syn.lower()] = entry
    return index


# Lazy-loaded catalogs
_lab_catalog: list[dict] | None = None
_lab_index: dict[str, dict] | None = None
_med_catalog: list[dict] | None = None
_med_index: dict[str, dict] | None = None
_diag_catalog: list[dict] | None = None
_diag_index: dict[str, dict] | None = None


def _get_lab_index() -> tuple[list[dict], dict[str, dict]]:
    global _lab_catalog, _lab_index
    if _lab_catalog is None:
        _lab_catalog = _load_json("canonical_catalog.json")
        _lab_index = _build_synonym_index(_lab_catalog, "canonical_name")
    return _lab_catalog, _lab_index


def _get_med_index() -> tuple[list[dict], dict[str, dict]]:
    global _med_catalog, _med_index
    if _med_catalog is None:
        _med_catalog = _load_json("atc_mappings.json")
        _med_index = _build_synonym_index(_med_catalog, "name")
    return _med_catalog, _med_index


def _get_diag_index() -> tuple[list[dict], dict[str, dict]]:
    global _diag_catalog, _diag_index
    if _diag_catalog is None:
        _diag_catalog = _load_json("icd_mappings.json")
        _diag_index = _build_synonym_index(_diag_catalog, "name")
    return _diag_catalog, _diag_index


def _levenshtein_distance(s1: str, s2: str) -> int:
    """Compute Levenshtein edit distance between two strings."""
    if len(s1) < len(s2):
        return _levenshtein_distance(s2, s1)
    if len(s2) == 0:
        return len(s1)

    prev_row = list(range(len(s2) + 1))
    for i, c1 in enumerate(s1):
        curr_row = [i + 1]
        for j, c2 in enumerate(s2):
            insertions = prev_row[j + 1] + 1
            deletions = curr_row[j] + 1
            substitutions = prev_row[j] + (c1 != c2)
            curr_row.append(min(insertions, deletions, substitutions))
        prev_row = curr_row
    return prev_row[-1]


def _fuzzy_match(term: str, index: dict[str, dict], catalog: list[dict],
                 max_distance: int | None = None, min_length: int | None = None) -> dict | None:
    """Find closest match using Levenshtein distance."""
    max_dist = max_distance or settings.fuzzy_match_max_distance
    min_len = min_length or settings.fuzzy_match_min_length

    if len(term) < min_len:
        return None

    term_lower = term.lower()
    best_match = None
    best_distance = max_dist + 1

    for key, entry in index.items():
        if abs(len(key) - len(term_lower)) > max_dist:
            continue
        dist = _levenshtein_distance(term_lower, key)
        if dist <= max_dist and dist < best_distance:
            best_distance = dist
            best_match = entry

    return best_match


async def map_entities(
    entities: list[RawEntity],
    llm: MultiLLMClient,
    db: SupabaseClient,
    provider: str | None = None,
) -> list[MappedEntity]:
    """Map all entities to canonical names/codes using tiered matching."""
    mapped: list[MappedEntity] = []

    for entity in entities:
        if entity.entity_type == "lab_result":
            result = await _map_lab(entity, llm, db, provider)
        elif entity.entity_type == "medication":
            result = await _map_medication(entity, llm, db, provider)
        elif entity.entity_type == "diagnosis":
            result = await _map_diagnosis(entity, llm, db, provider)
        else:
            # Vital signs don't need canonical mapping
            result = MappedEntity(**entity.model_dump(), mapping_method="passthrough")

        mapped.append(result)

    logger.info(
        "mapping_complete",
        total=len(mapped),
        exact=sum(1 for m in mapped if m.mapping_method == "exact"),
        fuzzy=sum(1 for m in mapped if m.mapping_method == "fuzzy"),
        llm=sum(1 for m in mapped if m.mapping_method == "llm"),
        unmapped=sum(1 for m in mapped if m.mapping_method == "unmapped"),
    )
    return mapped


async def _map_lab(entity: RawEntity, llm: MultiLLMClient, db: SupabaseClient,
                   provider: str | None) -> MappedEntity:
    """Map a lab result to canonical catalog."""
    catalog, index = _get_lab_index()
    name = entity.name.strip()

    # Tier 1: Exact synonym match
    entry = index.get(name.lower())
    if entry:
        return _lab_entry_to_mapped(entity, entry, "exact")

    # Tier 2: Fuzzy match
    entry = _fuzzy_match(name, index, catalog)
    if entry:
        return _lab_entry_to_mapped(entity, entry, "fuzzy")

    # Tier 3: LLM fallback (check cache first)
    cached = await db.get_cached_term(name, "lab")
    if cached and cached.get("canonical_name"):
        entry = index.get(cached["canonical_name"].lower())
        if entry:
            return _lab_entry_to_mapped(entity, entry, "llm")

    # Call LLM
    messages = build_mapping_messages(name, "lab_result")
    llm_result = await llm.chat_completion_json(messages=messages, provider=provider, max_tokens=1000)
    if isinstance(llm_result, dict) and llm_result.get("canonical"):
        canonical = llm_result["canonical"]
        entry = index.get(canonical.lower())
        # Cache the result
        await db.cache_term({
            "original_term": name,
            "category": "lab",
            "canonical_name": canonical,
            "canonical_code": llm_result.get("code"),
            "confidence": llm_result.get("confidence", 0.5),
        })
        if entry:
            return _lab_entry_to_mapped(entity, entry, "llm")

    # Tier 4: Unmapped
    return MappedEntity(**entity.model_dump(), mapping_method="unmapped")


def _lab_entry_to_mapped(entity: RawEntity, entry: dict, method: str) -> MappedEntity:
    """Convert a lab catalog entry to a MappedEntity."""
    return MappedEntity(
        **entity.model_dump(),
        canonical_name=entry["canonical_name"],
        canonical_unit=entry["canonical_unit"],
        canonical_code=entry.get("loinc_code"),
        code_system="LOINC",
        category=entry.get("category"),
        mapping_method=method,
        unit_type=entry.get("unit_type", "numeric"),
        normal_ranges=entry.get("normal_ranges", {}),
    )


async def _map_medication(entity: RawEntity, llm: MultiLLMClient, db: SupabaseClient,
                          provider: str | None) -> MappedEntity:
    """Map a medication to ATC catalog."""
    catalog, index = _get_med_index()
    name = entity.name.strip()

    # Tier 1: Exact
    entry = index.get(name.lower())
    if entry:
        return MappedEntity(
            **entity.model_dump(),
            canonical_name=entry["name"],
            canonical_code=entry["atc_code"],
            code_system="ATC",
            category=entry.get("category"),
            mapping_method="exact",
        )

    # Tier 2: Fuzzy
    entry = _fuzzy_match(name, index, catalog)
    if entry:
        return MappedEntity(
            **entity.model_dump(),
            canonical_name=entry["name"],
            canonical_code=entry["atc_code"],
            code_system="ATC",
            category=entry.get("category"),
            mapping_method="fuzzy",
        )

    # Tier 3: LLM
    cached = await db.get_cached_term(name, "medication")
    if cached and cached.get("canonical_name"):
        entry = index.get(cached["canonical_name"].lower())
        if entry:
            return MappedEntity(
                **entity.model_dump(),
                canonical_name=entry["name"],
                canonical_code=entry["atc_code"],
                code_system="ATC",
                category=entry.get("category"),
                mapping_method="llm",
            )

    messages = build_mapping_messages(name, "medication")
    llm_result = await llm.chat_completion_json(messages=messages, provider=provider, max_tokens=1000)
    if isinstance(llm_result, dict) and llm_result.get("canonical"):
        canonical = llm_result["canonical"]
        await db.cache_term({
            "original_term": name,
            "category": "medication",
            "canonical_name": canonical,
            "canonical_code": llm_result.get("code"),
            "confidence": llm_result.get("confidence", 0.5),
        })
        entry = index.get(canonical.lower())
        if entry:
            return MappedEntity(
                **entity.model_dump(),
                canonical_name=entry["name"],
                canonical_code=entry["atc_code"],
                code_system="ATC",
                category=entry.get("category"),
                mapping_method="llm",
            )

    return MappedEntity(**entity.model_dump(), mapping_method="unmapped")


async def _map_diagnosis(entity: RawEntity, llm: MultiLLMClient, db: SupabaseClient,
                         provider: str | None) -> MappedEntity:
    """Map a diagnosis to ICD-10 catalog."""
    catalog, index = _get_diag_index()
    name = entity.name.strip()

    entry = index.get(name.lower())
    if entry:
        return MappedEntity(
            **entity.model_dump(),
            canonical_name=entry["name"],
            canonical_code=entry["icd_code"],
            code_system="ICD-10",
            category=entry.get("category"),
            mapping_method="exact",
        )

    entry = _fuzzy_match(name, index, catalog)
    if entry:
        return MappedEntity(
            **entity.model_dump(),
            canonical_name=entry["name"],
            canonical_code=entry["icd_code"],
            code_system="ICD-10",
            category=entry.get("category"),
            mapping_method="fuzzy",
        )

    cached = await db.get_cached_term(name, "diagnosis")
    if cached and cached.get("canonical_name"):
        entry = index.get(cached["canonical_name"].lower())
        if entry:
            return MappedEntity(
                **entity.model_dump(),
                canonical_name=entry["name"],
                canonical_code=entry["icd_code"],
                code_system="ICD-10",
                category=entry.get("category"),
                mapping_method="llm",
            )

    messages = build_mapping_messages(name, "diagnosis")
    llm_result = await llm.chat_completion_json(messages=messages, provider=provider, max_tokens=1000)
    if isinstance(llm_result, dict) and llm_result.get("canonical"):
        canonical = llm_result["canonical"]
        await db.cache_term({
            "original_term": name,
            "category": "diagnosis",
            "canonical_name": canonical,
            "canonical_code": llm_result.get("code"),
            "confidence": llm_result.get("confidence", 0.5),
        })
        entry = index.get(canonical.lower())
        if entry:
            return MappedEntity(
                **entity.model_dump(),
                canonical_name=entry["name"],
                canonical_code=entry["icd_code"],
                code_system="ICD-10",
                category=entry.get("category"),
                mapping_method="llm",
            )

    return MappedEntity(**entity.model_dump(), mapping_method="unmapped")
