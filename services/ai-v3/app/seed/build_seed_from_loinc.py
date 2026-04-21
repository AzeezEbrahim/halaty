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
    # Additional classes for auto-selected codes
    "MICRO": "microbiology",
    "ALLERGY": "immunology",
}

# LOINC SYSTEM → specimen_types mapping
SYSTEM_TO_SPECIMEN = {
    "Bld": ["blood"],
    "Ser": ["serum"],
    "Plas": ["plasma"],
    "Ser/Plas": ["serum", "plasma"],
    "Bld/Bone mar": ["blood", "bone_marrow"],
    "Urine": ["urine"],
    "CSF": ["cerebrospinal_fluid"],
    "Saliva": ["saliva"],
    "Tiss": ["tissue"],
    "BldA": ["arterial_blood"],
    "BldV": ["venous_blood"],
    "BldC": ["cord_blood"],
    "BldCo": ["cord_blood"],
    "Amn": ["amniotic_fluid"],
    "Synv": ["synovial_fluid"],
    "Per": ["peritoneal_fluid"],
    "Pleu": ["pleural_fluid"],
    "Prt": ["pericardial_fluid"],
    "Semen": ["semen"],
    "Stool": ["stool"],
    "Sweat": ["sweat"],
    "Tears": ["tears"],
    "Hair": ["hair"],
    "Nail": ["nail"],
    "Bite": ["bite_wound"],
    "Burn": ["burn_tissue"],
    "Cxl": ["chorionic_villus"],
    "Cyst": ["cyst_fluid"],
    "Dent": ["dental"],
    "Drn": ["drainage"],
    "Equiv": ["equivocal"],
    "Exhl": ["exhaled_breath"],
    "Fibr": ["fibrin"],
    "Fist": ["fistula"],
    "Flui": ["body_fluid"],
    "Gases": ["gases"],
    "Gen": ["genital"],
    "Imag": ["imaging"],
    "Inh": ["inhalation"],
    "Intub": ["intubation"],
    "Isld": ["islet_cells"],
    "Joint": ["joint_fluid"],
    "Lns": ["lens"],
    "Lymph": ["lymph"],
    "Marc": ["amniotic_membrane"],
    "Mol": ["molar"],
    "Muc": ["mucous"],
    "Nails": ["nails"],
    "Neph": ["nephrectomy"],
    "Nphl": ["nephrolith"],
    "Onco": ["oncology"],
    "Oral": ["oral"],
    "Pap": ["pap_smear"],
    "Pilon": ["pilonidal_cyst"],
    "Pust": ["pustule"],
    "RBC": ["red_blood_cells"],
    "Retch": ["retch"],
    "Secret": ["secretion"],
    "Ser/Plas/Bld": ["serum", "plasma", "blood"],
    "Skin": ["skin"],
    "Spec": ["specimen"],
    "Sput": ["sputum"],
    "SptC": ["sputum_cytology"],
    "SptX": ["sputum_expectorated"],
    "Syrng": ["syringe"],
    "Tasp": ["throat_swab"],
    "TaspA": ["throat_swab_anterior"],
    "Tkg": ["tracheal_aspirate"],
    "U bladder": ["urinary_bladder"],
    "Ure": ["urethra"],
    "Uris": ["urethral_swab"],
    "Vag": ["vaginal"],
    "VitF": ["vitreous_fluid"],
    "Vomit": ["vomit"],
    "WBC": ["white_blood_cells"],
    "Whl": ["whole"],
    "Wound": ["wound"],
    "WouD": ["wound_deep"],
    "WouS": ["wound_superficial"],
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


def parse_specimen_types(system: str) -> list[str]:
    """Parse LOINC SYSTEM column to specimen_types list."""
    if not system:
        return []
    # Handle compound systems like "Bld^Patient" or "Ser/Plas"
    parts = system.replace("^", "/").split("/")
    specimens = []
    for part in parts:
        part = part.strip()
        if part in SYSTEM_TO_SPECIMEN:
            specimens.extend(SYSTEM_TO_SPECIMEN[part])
        elif part.startswith("^"):
            # Skip patient context markers like ^Patient
            continue
    return list(dict.fromkeys(specimens))  # Dedup preserving order


def derive_canonical_name(row: dict) -> str:
    """Derive canonical name from LOINC row.

    Uses LONG_COMMON_NAME which includes specimen context, making it unique.
    Falls back to COMPONENT if LONG_COMMON_NAME is missing.
    """
    long_name = row.get("LONG_COMMON_NAME", "").strip()
    component = row.get("COMPONENT", "").strip()

    # Prefer LONG_COMMON_NAME as it includes specimen type
    # e.g., "Hemoglobin [Mass/volume] in Blood" vs "Hemoglobin [Mass/volume] in Urine"
    if long_name:
        return long_name

    return component or row.get("SHORTNAME", "")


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


# ── Auto-selection of LOINC codes ────────────────────────────────────────


def auto_select_loinc_codes(
    curated_codes: set[str],
    loinc_data_all: dict[str, dict],
    max_rank: int = 2700,
) -> list[dict]:
    """Auto-select common lab tests from LOINC not in curated list.

    Selection criteria:
    - STATUS = ACTIVE
    - SCALE_TYP = Qn (quantitative only)
    - CLASSTYPE = 1 (laboratory tests only)
    - COMMON_TEST_RANK > 0 and <= max_rank (top ranked tests only)
    - Has EXAMPLE_UCUM_UNITS (excludes narrative/ordinal)

    Returns list of entries ready for build_seed().
    """
    codes = []

    for code, row in loinc_data_all.items():
        # Skip curated (handled separately with manual ranges)
        if code in curated_codes:
            continue

        # Filter: ACTIVE + quantitative + lab class
        if row.get("STATUS") != "ACTIVE":
            continue
        if row.get("SCALE_TYP") != "Qn":
            continue
        if row.get("CLASSTYPE", "2") != "1":
            continue

        # Skip if no unit (usually non-numeric or placeholder)
        if not row.get("EXAMPLE_UCUM_UNITS"):
            continue

        # Only ranked tests within max_rank
        rank_str = row.get("COMMON_TEST_RANK", "") or "0"
        try:
            rank = int(float(rank_str))
        except ValueError:
            continue
        if rank == 0 or rank > max_rank:
            continue

        # Derive canonical name
        canonical_name = derive_canonical_name(row)

        # Get category from CLASS
        loinc_class = row.get("CLASS", "")
        category = CLASS_TO_CATEGORY.get(loinc_class, "chemistry")

        # Parse specimen types
        specimen_types = parse_specimen_types(row.get("SYSTEM", ""))

        codes.append({
            "code": code,
            "canonical_name": canonical_name,
            "category": category,
            "canonical_unit": row.get("EXAMPLE_UCUM_UNITS", ""),
            "specimen_types": specimen_types,
            "rank": rank,
            "reference_source": "pending",  # No curated ranges
        })

    # Sort by rank (lower = more common, so ascending)
    return sorted(codes, key=lambda x: x["rank"])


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

        # Add specimen_types (from entry or derive from LOINC SYSTEM)
        specimen_types = entry.get("specimen_types")
        if specimen_types is None and loinc_row:
            specimen_types = parse_specimen_types(loinc_row.get("SYSTEM", ""))
        if specimen_types:
            metadata["specimen_types"] = specimen_types

        # Add reference_source
        metadata["reference_source"] = entry.get("reference_source", "curated")

        # Extract aliases from LOINC
        raw_aliases = extract_loinc_aliases(
            code, loinc_data, consumer_names, lang_variants, blocklist
        )

        # Add canonical_name itself as first alias
        raw_aliases.insert(0, canonical_name)

        # Add extra_aliases from entry (for curated codes to claim priority aliases)
        # These are inserted after canonical_name so they have priority
        extra_aliases = entry.get("extra_aliases", [])
        if extra_aliases:
            raw_aliases[1:1] = extra_aliases  # Insert after canonical_name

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
            "metadata": metadata,
        }
        concepts.append(concept)

    return concepts


def load_all_loinc_data() -> dict[str, dict]:
    """Load entire Loinc.csv into memory for auto-selection."""
    result = {}
    path = LOINC_DIR / "Loinc.csv"
    if not path.exists():
        print(f"ERROR: {path} not found.", file=sys.stderr)
        sys.exit(1)
    with open(path, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            result[row["LOINC_NUM"]] = row
    return result


def main():
    # Load curated LOINC codes
    print("Loading curated LOINC codes...")
    with open(LOINC_CODES_FILE, encoding="utf-8") as f:
        curated_entries = json.load(f)
    curated_codes = {e["code"] for e in curated_entries}
    print(f"  {len(curated_entries)} curated lab test codes")

    non_lab_concepts = []
    if NON_LOINC_FILE.exists():
        with open(NON_LOINC_FILE, encoding="utf-8") as f:
            non_lab_concepts = json.load(f)
        print(f"  {len(non_lab_concepts)} non-lab concepts (medications, diagnoses, vitals)")

    # Load ALL LOINC data for auto-selection
    print("\nLoading all LOINC data...")
    loinc_data_all = load_all_loinc_data()
    print(f"  {len(loinc_data_all)} total LOINC codes")

    # Auto-select codes not in curated list
    print("\nAuto-selecting common lab tests...")
    auto_entries = auto_select_loinc_codes(curated_codes, loinc_data_all)
    print(f"  {len(auto_entries)} auto-selected codes")

    # Merge curated + auto-selected (curated first for priority)
    all_loinc_entries = curated_entries + auto_entries
    all_loinc_codes = {e["code"] for e in all_loinc_entries}
    print(f"  Total: {len(all_loinc_entries)} LOINC codes")

    # Load auxiliary data for all codes
    print("\nLoading auxiliary LOINC data...")
    consumer_names = load_consumer_names(all_loinc_codes)
    print(f"  {len(consumer_names)} consumer names")

    print("Loading linguistic variants...")
    lang_variants = load_linguistic_variants(all_loinc_codes)
    for lang, data in lang_variants.items():
        print(f"  {lang}: {len(data)}/{len(all_loinc_codes)} codes")

    # Build blocklist with scaled threshold
    print("\nBuilding blocklist...")
    # Scale threshold: 2% of codes, minimum 5
    threshold = max(5, int(len(all_loinc_entries) * 0.02))
    dynamic_blocklist = build_dynamic_blocklist(loinc_data_all, threshold=threshold)
    blocklist = STATIC_BLOCKLIST | dynamic_blocklist
    print(f"  Static: {len(STATIC_BLOCKLIST)}, Dynamic: {len(dynamic_blocklist)}, Total: {len(blocklist)}")

    # Build lab test concepts
    print("\nBuilding lab test concepts...")
    lab_concepts = build_seed(
        all_loinc_entries, loinc_data_all, consumer_names, lang_variants, blocklist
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
    curated_count = len(curated_entries)
    auto_count = len(auto_entries)
    total_aliases = sum(len(c.get("aliases", [])) for c in all_concepts)
    lab_aliases = sum(len(c.get("aliases", [])) for c in lab_concepts)

    print(f"\nStats:")
    print(f"  Curated lab concepts: {curated_count}")
    print(f"  Auto-selected lab concepts: {auto_count}")
    print(f"  Non-lab concepts: {len(non_lab_concepts)}")
    print(f"  Total concepts: {len(all_concepts)}")
    print(f"  Lab aliases: {lab_aliases}")
    print(f"  Total aliases: {total_aliases}")

    # Count concepts with reference ranges
    with_ranges = sum(1 for c in lab_concepts if c.get("metadata", {}).get("normal_ranges"))
    print(f"  Concepts with reference ranges: {with_ranges}/{len(lab_concepts)}")

    # Write output
    print(f"\nWriting {OUTPUT_FILE.name}...")
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(all_concepts, f, ensure_ascii=False, indent=2)
    print("Done!")


if __name__ == "__main__":
    main()
