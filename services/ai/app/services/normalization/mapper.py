"""Static lookup from canonical catalog — O(1) term → canonical entry mapping."""

import json
from pathlib import Path

import structlog

logger = structlog.get_logger()

_catalog: list[dict] = []
_synonym_index: dict[str, dict] = {}  # lowercase synonym → catalog entry


def _load_catalog():
    global _catalog, _synonym_index
    catalog_path = Path(__file__).parent.parent.parent / "data" / "canonical_catalog.json"
    if not catalog_path.exists():
        logger.warning("canonical_catalog_not_found", path=str(catalog_path))
        return

    with open(catalog_path) as f:
        _catalog = json.load(f)

    # Build inverted synonym index
    for entry in _catalog:
        canonical = entry["canonical_name"].lower()
        _synonym_index[canonical] = entry
        for syn in entry.get("synonyms", []):
            _synonym_index[syn.lower()] = entry

    logger.info("canonical_catalog_loaded", entries=len(_catalog), synonyms=len(_synonym_index))


def lookup(term: str) -> dict | None:
    """Look up a term in the canonical catalog.

    Returns the catalog entry if found, None otherwise.
    Case-insensitive matching against canonical names and all synonyms.
    """
    if not _synonym_index:
        _load_catalog()

    return _synonym_index.get(term.lower().strip())


def get_all_entries() -> list[dict]:
    """Return all catalog entries."""
    if not _catalog:
        _load_catalog()
    return _catalog
