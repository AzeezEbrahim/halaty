"""
LOINC-first canonical seed generator.

Reads loinc_codes.json (curated LOINC codes + reference ranges) and LOINC CSVs
to generate canonical_seed.json with all aliases derived from LOINC data.

Non-lab concepts (medications, diagnoses, vital signs) are loaded from
non_loinc_concepts.json and merged into the final seed.

Input files:
  - loinc_codes.json          — curated list of LOINC codes + metadata
  - non_loinc_concepts.json   — medications, diagnoses, vital signs
  - data/loinc/Loinc.csv      — LOINC main table
  - data/loinc/ConsumerName.csv
  - data/loinc/*LinguisticVariant.csv (7 languages)

Output:
  - canonical_seed.json       — full seed ready for load_seed.py

Usage:
    cd services/ai-v3
    python -m app.seed.build_seed_from_loinc
"""

import csv
import json
import re
import sys
from collections import Counter
from pathlib import Path

SEED_DIR = Path(__file__).parent
LOINC_DIR = SEED_DIR.parent.parent / "data" / "loinc"

LOINC_CODES_FILE = SEED_DIR / "loinc_codes.json"
NON_LOINC_FILE = SEED_DIR / "non_loinc_concepts.json"
OUTPUT_FILE = SEED_DIR / "canonical_seed.json"

LANG_FILES = {
    "fr": "frFR18LinguisticVariant.csv",
    "es": "esES12LinguisticVariant.csv",
    "de": "deDE15LinguisticVariant.csv",
    "tr": "trTR19LinguisticVariant.csv",
    "zh": "zhCN5LinguisticVariant.csv",
    "ru": "ruRU20LinguisticVariant.csv",
    "ar": "arJO32LinguisticVariant.csv",
}

# LOINC CLASS → category mapping
CLASS_TO_CATEGORY = {
    "HEM/BC": "hematology",
    "CHEM": "chemistry",
    "COAG": "coagulation",
    "UA": "urinalysis",
    "SERO": "immunology",
    "DRUG/TOX": "toxicology",
}

# Terms too generic for alias matching — appear across many LOINC concepts
STATIC_BLOCKLIST = {
    # Specimen/method terms
    "point in time", "random", "qnt", "quan", "quant", "quantitative",
    "chemistry", "universallaborders", "serum", "plasma", "sr", "pl",
    "serpl", "serplas", "serum or plasma", "serum/plasma",
    "level", "mass concentration", "mass", "concentration",
    "hematology/cell counts", "auto", "blood", "wb", "whole blood",
    "cardio", "cardiology", "urinalysis",
    # Scale/property terms
    "mcnc", "scnc", "acnc", "ccnc", "ncnc", "mscnc",
    "catalytic concentration", "catalytic activity",
    "substance concentration", "substance rate",
    "number concentration", "number fraction",
    "arbitrary concentration", "arb", "arbitrary",
    "mass/volume", "moles/volume", "catalytic/volume",
    "volume fraction", "ratio", "rto",
    # Generic method/class
    "automated count", "automated", "manual count",
    "order", "observation", "both",
    # Unhelpful short terms
    "bld", "plas", "ser", "ur",
    # Generic terms from RELATEDNAMES2
    "associated", "bc", "bnd", "bu",
    "active", "activity", "amount", "antigen", "body fluid",
    "count", "fluid", "number", "presence", "total",
    "type", "units", "volume",
    # Generic coagulation/specimen terms
    "clot", "clottable", "coagulation", "coagulation assay", "coag",
    "tilt tube", "platelet poor plasma",
    # Generic terms that cause cross-concept conflicts
    "percent", "discocyte", "erc",
    "mass concentration ratio", "mass ratio", "mcrto",
    "mass fraction", "non-protein bound",
    "fac", "fact", "tot", "totl",
}

MIN_ALIAS_LEN = 2


# ── Helpers ──────────────────────────────────────────────────────────────


def normalize_alias(alias: str) -> str:
    """Normalize for dedup and storage: lowercase, strip, collapse whitespace."""
    return re.sub(r"\s+", " ", alias.strip().lower())


def is_noise(term: str, blocklist: set[str]) -> bool:
    """Check if a term should be filtered out."""
    t = term.lower().strip()
    if not t or len(t) < MIN_ALIAS_LEN:
        return True
    if t in blocklist:
        return True
    if re.match(r"^\d+$", t):
        return True
    if len(t) == 1 and t.isascii():
        return True
    return False


def split_related_names(text: str) -> list[str]:
    """Split RELATEDNAMES2 by semicolons, strip whitespace."""
    if not text:
        return []
    return [t.strip() for t in text.split(";") if t.strip()]


# ── LOINC data loaders ──────────────────────────────────────────────────


def load_loinc_main(codes: set[str]) -> dict[str, dict]:
    """Load Loinc.csv for codes we need."""
    result = {}
    path = LOINC_DIR / "Loinc.csv"
    if not path.exists():
        print(f"ERROR: {path} not found.", file=sys.stderr)
        sys.exit(1)
    with open(path, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["LOINC_NUM"] in codes:
                result[row["LOINC_NUM"]] = row
    return result


def load_consumer_names(codes: set[str]) -> dict[str, str]:
    """Load ConsumerName.csv."""
    result = {}
    path = LOINC_DIR / "ConsumerName.csv"
    if not path.exists():
        return result
    with open(path, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["LoincNumber"] in codes:
                result[row["LoincNumber"]] = row["ConsumerName"]
    return result


def load_linguistic_variants(codes: set[str]) -> dict[str, dict[str, dict]]:
    """Load linguistic variant CSVs. Returns {lang: {LOINC_NUM: row}}."""
    result = {}
    for lang, filename in LANG_FILES.items():
        path = LOINC_DIR / filename
        if not path.exists():
            print(f"  Warning: {filename} not found, skipping {lang}")
            continue
        lang_data = {}
        with open(path, encoding="utf-8") as f:
            for row in csv.DictReader(f):
                if row["LOINC_NUM"] in codes:
                    lang_data[row["LOINC_NUM"]] = row
        result[lang] = lang_data
    return result


def build_dynamic_blocklist(loinc_data: dict[str, dict], threshold: int = 5) -> set[str]:
    """Find terms in RELATEDNAMES2 that appear in >= threshold concepts."""
    term_counts: Counter[str] = Counter()
    for row in loinc_data.values():
        terms = split_related_names(row.get("RELATEDNAMES2", ""))
        unique = {t.lower() for t in terms}
        for t in unique:
            term_counts[t] += 1
    return {term for term, count in term_counts.items() if count >= threshold}


# ── Alias extraction from LOINC ─────────────────────────────────────────


def extract_loinc_aliases(
    code: str,
    loinc_data: dict[str, dict],
    consumer_names: dict[str, str],
    lang_variants: dict[str, dict[str, dict]],
    blocklist: set[str],
) -> list[str]:
    """Extract all alias candidates from LOINC data for a single code.

    Returns raw (unnormalized) aliases. Caller handles dedup and conflict checks.
    """
    loinc_row = loinc_data.get(code)
    if not loinc_row:
        return []

    aliases: list[str] = []

    # 1. COMPONENT (e.g., "Hemoglobin", "Creatine kinase.MB")
    component = loinc_row.get("COMPONENT", "").strip()
    if component and not is_noise(component, blocklist):
        aliases.append(component)

    # 2. SHORTNAME (e.g., "Hgb Bld-mCnc")
    shortname = loinc_row.get("SHORTNAME", "").strip()
    if shortname and not is_noise(shortname, blocklist):
        aliases.append(shortname)

    # 3. DisplayName (e.g., "Hemoglobin (Bld) [Mass/Vol]")
    display = loinc_row.get("DisplayName", "").strip()
    if display and not is_noise(display, blocklist):
        aliases.append(display)

    # 4. CONSUMER_NAME from main table
    consumer_main = loinc_row.get("CONSUMER_NAME", "").strip()
    if consumer_main and not is_noise(consumer_main, blocklist):
        aliases.append(consumer_main)

    # 5. ConsumerName.csv
    consumer_ext = consumer_names.get(code, "").strip()
    if consumer_ext and not is_noise(consumer_ext, blocklist):
        aliases.append(consumer_ext)

    # 6. RELATEDNAMES2 — English synonyms
    related = split_related_names(loinc_row.get("RELATEDNAMES2", ""))
    for term in related:
        if not is_noise(term, blocklist):
            aliases.append(term)

    # 7. Linguistic variants
    for lang, lang_data in lang_variants.items():
        lang_row = lang_data.get(code)
        if not lang_row:
            continue

        # COMPONENT translation
        lang_component = lang_row.get("COMPONENT", "").strip()
        if lang_component:
            aliases.append(lang_component)

        # LONG_COMMON_NAME translation (only if different from English)
        lang_lcn = lang_row.get("LONG_COMMON_NAME", "").strip()
        if lang_lcn and lang_lcn != lang_component:
            eng_lcn = loinc_row.get("LONG_COMMON_NAME", "").strip()
            if lang_lcn != eng_lcn:
                aliases.append(lang_lcn)

        # Arabic RELATEDNAMES2
        if lang == "ar":
            ar_related = lang_row.get("RELATEDNAMES2", "").strip()
            if ar_related:
                for part in ar_related.split(";"):
                    part = part.strip().strip('"').strip()
                    if part:
                        aliases.append(part)

    return aliases


# ── Seed builder ─────────────────────────────────────────────────────────


def build_seed(
    loinc_entries: list[dict],
    loinc_data: dict[str, dict],
    consumer_names: dict[str, str],
    lang_variants: dict[str, dict[str, dict]],
    blocklist: set[str],
) -> list[dict]:
    """Build canonical seed concepts from LOINC codes.

    Cross-concept alias dedup: each alias can only belong to ONE concept.
    """
    # Registry: (alias_lower, concept_type) -> concept_name
    alias_registry: dict[tuple[str, str], str] = {}
    concepts: list[dict] = []

    for entry in loinc_entries:
        code = entry["code"]
        canonical_name = entry["canonical_name"]
        concept_type = "lab_test"

        # Get LOINC row for unit/class defaults
        loinc_row = loinc_data.get(code, {})

        # Canonical unit: prefer entry override, then LOINC EXAMPLE_UCUM_UNITS
        canonical_unit = entry.get("canonical_unit")
        if not canonical_unit:
            canonical_unit = loinc_row.get("EXAMPLE_UCUM_UNITS", "")

        # Category: prefer entry override, then derive from LOINC CLASS
        category = entry.get("category")
        if not category:
            loinc_class = loinc_row.get("CLASS", "")
            category = CLASS_TO_CATEGORY.get(loinc_class, "chemistry")

        # Build metadata
        metadata = {}
        if entry.get("normal_ranges"):
            metadata["normal_ranges"] = entry["normal_ranges"]
        if entry.get("unit_conversions"):
            metadata["unit_conversions"] = entry["unit_conversions"]

        # Extract aliases from LOINC
        raw_aliases = extract_loinc_aliases(
            code, loinc_data, consumer_names, lang_variants, blocklist
        )

        # Add canonical_name itself as first alias
        raw_aliases.insert(0, canonical_name)

        # Normalize, dedup, and filter cross-concept conflicts
        seen: set[str] = set()
        final_aliases: list[str] = []

        for alias in raw_aliases:
            key = normalize_alias(alias)
            if not key or key in seen:
                continue
            seen.add(key)

            # Cross-concept conflict check
            reg_key = (key, concept_type)
            owner = alias_registry.get(reg_key)
            if owner and owner != canonical_name:
                continue  # Already claimed by another concept

            alias_registry[reg_key] = canonical_name
            final_aliases.append(key)  # Store lowercase

        concept = {
            "concept_type": concept_type,
            "canonical_name": canonical_name,
            "canonical_code": code,
            "code_system": "LOINC",
            "aliases": final_aliases,
            "category": category,
            "canonical_unit": canonical_unit or None,
            "metadata": metadata or {},
        }
        concepts.append(concept)

    return concepts


def main():
    # Load input files
    print("Loading LOINC codes definition...")
    with open(LOINC_CODES_FILE, encoding="utf-8") as f:
        loinc_entries = json.load(f)
    print(f"  {len(loinc_entries)} lab test codes")

    non_lab_concepts = []
    if NON_LOINC_FILE.exists():
        with open(NON_LOINC_FILE, encoding="utf-8") as f:
            non_lab_concepts = json.load(f)
        print(f"  {len(non_lab_concepts)} non-lab concepts (medications, diagnoses, vitals)")

    # Collect all LOINC codes
    codes = {e["code"] for e in loinc_entries}
    print(f"\nLoading LOINC data for {len(codes)} codes...")

    loinc_data = load_loinc_main(codes)
    print(f"  Matched {len(loinc_data)}/{len(codes)} codes in Loinc.csv")

    # Report missing codes
    missing = codes - set(loinc_data.keys())
    if missing:
        print(f"  WARNING: {len(missing)} codes not found: {missing}")

    consumer_names = load_consumer_names(codes)
    print(f"  {len(consumer_names)} consumer names")

    print("Loading linguistic variants...")
    lang_variants = load_linguistic_variants(codes)
    for lang, data in lang_variants.items():
        print(f"  {lang}: {len(data)}/{len(codes)} codes")

    print("Building blocklist...")
    dynamic_blocklist = build_dynamic_blocklist(loinc_data, threshold=5)
    blocklist = STATIC_BLOCKLIST | dynamic_blocklist
    print(f"  Static: {len(STATIC_BLOCKLIST)}, Dynamic: {len(dynamic_blocklist)}, Total: {len(blocklist)}")

    # Build lab test concepts
    print("\nBuilding lab test concepts...")
    lab_concepts = build_seed(
        loinc_entries, loinc_data, consumer_names, lang_variants, blocklist
    )

    # Merge with non-lab concepts (ensure their aliases are lowercase too)
    for concept in non_lab_concepts:
        aliases = concept.get("aliases", [])
        concept["aliases"] = list(dict.fromkeys(normalize_alias(a) for a in aliases if normalize_alias(a)))

    all_concepts = lab_concepts + non_lab_concepts

    # Verify zero cross-concept conflicts
    alias_owners: dict[tuple[str, str], list[str]] = {}
    for concept in all_concepts:
        ctype = concept.get("concept_type", "")
        for alias in concept.get("aliases", []):
            key = (alias, ctype)
            if key not in alias_owners:
                alias_owners[key] = []
            alias_owners[key].append(concept["canonical_name"])
    conflicts = {k: v for k, v in alias_owners.items() if len(v) > 1}

    if conflicts:
        print(f"\n  WARNING: {len(conflicts)} cross-concept alias conflicts!")
        for (alias, _), owners in sorted(conflicts.items())[:20]:
            print(f"    \"{alias}\" -> {owners}")
    else:
        print(f"\n  Zero cross-concept alias conflicts")

    # Stats
    total_aliases = sum(len(c.get("aliases", [])) for c in all_concepts)
    lab_aliases = sum(len(c.get("aliases", [])) for c in lab_concepts)
    print(f"\nStats:")
    print(f"  Lab concepts: {len(lab_concepts)}")
    print(f"  Non-lab concepts: {len(non_lab_concepts)}")
    print(f"  Total concepts: {len(all_concepts)}")
    print(f"  Lab aliases: {lab_aliases}")
    print(f"  Total aliases: {total_aliases}")

    # Write output
    print(f"\nWriting {OUTPUT_FILE.name}...")
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(all_concepts, f, ensure_ascii=False, indent=2)
    print("Done!")


if __name__ == "__main__":
    main()
