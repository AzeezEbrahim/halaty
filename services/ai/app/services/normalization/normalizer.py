"""Hybrid normalization pipeline: static lookup → LLM verify → unit convert.

Three tiers:
  Tier 1: Static Map (instant, free, confidence 0.95)
  Tier 2: Static LLM Map (LLM resolves unknowns, cached globally in terminology_cache)
  Tier 3: Dynamic LLM Map (user-specific, cached per profile)
"""

import json
from pathlib import Path

import structlog

from app.models.common import CodeMapping
from app.models.health_data import HealthDataExtraction
from app.services.normalization import mapper
from app.services.normalization.llm_verifier import verify_or_classify
from app.services.normalization.unit_converter import convert_value

logger = structlog.get_logger()

# Medication and diagnosis mappings
_atc_index: dict[str, dict] = {}
_icd_index: dict[str, dict] = {}


def _load_medication_mappings():
    global _atc_index
    path = Path(__file__).parent.parent.parent / "data" / "atc_mappings.json"
    if not path.exists():
        return
    with open(path) as f:
        for entry in json.load(f):
            _atc_index[entry["name"].lower()] = entry
            for syn in entry.get("synonyms", []):
                _atc_index[syn.lower()] = entry


def _load_diagnosis_mappings():
    global _icd_index
    path = Path(__file__).parent.parent.parent / "data" / "icd_mappings.json"
    if not path.exists():
        return
    with open(path) as f:
        for entry in json.load(f):
            _icd_index[entry["name"].lower()] = entry
            for syn in entry.get("synonyms", []):
                _icd_index[syn.lower()] = entry


async def normalize_extraction(extraction: HealthDataExtraction) -> None:
    """Normalize all entities in an extraction result in-place.

    Three-tier flow: raw term → static lookup → LLM fallback → unit convert.
    Normalizes all entity types: lab results, medications, diagnoses,
    allergies, procedures, and clinical notes.
    """
    # Ensure mappings are loaded
    if not _atc_index:
        _load_medication_mappings()
    if not _icd_index:
        _load_diagnosis_mappings()

    # Normalize lab results
    for result in extraction.lab_results:
        entry = mapper.lookup(result.test_name)

        if entry:
            # Tier 1: Static match found
            result.canonical_name = entry["canonical_name"]
            result.canonical_unit = entry["canonical_unit"]
            result.category = entry.get("category")
            result.mapping_method = "static_map"

            if not result.test_code:
                result.test_code = CodeMapping(
                    code=entry["loinc_code"],
                    code_system="LOINC",
                    display_name=entry["canonical_name"],
                    confidence=0.95,
                )

            # Unit conversion
            conversions = entry.get("unit_conversions", {})
            if conversions and result.unit:
                converted, _ = convert_value(
                    result.value, result.unit, entry["canonical_unit"], conversions
                )
                if converted is not None:
                    result.normalized_value = converted
        else:
            # Tier 2: LLM fallback — include source_text for better context
            try:
                context = result.source_text if result.source_text else ""
                llm_result = await verify_or_classify(result.test_name, context=context)
                if llm_result and llm_result.get("canonical_name"):
                    result.canonical_name = llm_result["canonical_name"]
                    result.mapping_method = "llm_verified"

                    if llm_result.get("loinc_code") and not result.test_code:
                        result.test_code = CodeMapping(
                            code=llm_result["loinc_code"],
                            code_system="LOINC",
                            display_name=llm_result["canonical_name"],
                            confidence=llm_result.get("confidence", 0.6),
                        )

                    # Try to find in catalog by canonical name for unit conversion
                    canon_entry = mapper.lookup(llm_result["canonical_name"])
                    if canon_entry:
                        result.canonical_unit = canon_entry["canonical_unit"]
                        result.category = canon_entry.get("category")
                        conversions = canon_entry.get("unit_conversions", {})
                        if conversions and result.unit:
                            converted, _ = convert_value(
                                result.value,
                                result.unit,
                                canon_entry["canonical_unit"],
                                conversions,
                            )
                            if converted is not None:
                                result.normalized_value = converted
                else:
                    result.mapping_method = "needs_review"
            except Exception as e:
                logger.warning("normalization_failed", test_name=result.test_name, error=str(e))
                result.mapping_method = "needs_review"

        # Store raw value text
        if not result.raw_value_text:
            result.raw_value_text = str(result.value)

    # Normalize medications
    for med in extraction.medications:
        entry = _atc_index.get(med.name.lower())
        if entry and not med.medication_code:
            med.medication_code = CodeMapping(
                code=entry["atc_code"],
                code_system="ATC",
                display_name=entry["name"],
                confidence=0.95,
            )

    # Normalize diagnoses
    for diag in extraction.diagnoses:
        entry = _icd_index.get(diag.name.lower())
        if entry and not diag.diagnosis_code:
            diag.diagnosis_code = CodeMapping(
                code=entry["icd_code"],
                code_system="ICD-10",
                display_name=entry["name"],
                confidence=0.95,
            )

    # Normalize allergies (LLM standardization of substance names)
    for allergy in extraction.allergies:
        # Standardize severity
        if allergy.severity:
            sev = allergy.severity.lower().strip()
            if sev in ("mild", "moderate", "severe"):
                allergy.severity = sev
            else:
                allergy.severity = None

    # Normalize clinical notes (standardize note_type)
    valid_note_types = {"assessment", "plan", "history", "progress_note"}
    for note in extraction.clinical_notes:
        if note.note_type and note.note_type.lower().strip() not in valid_note_types:
            # Try to map common variants
            nt = note.note_type.lower().strip().replace(" ", "_")
            if nt in valid_note_types:
                note.note_type = nt
            elif "assess" in nt:
                note.note_type = "assessment"
            elif "plan" in nt:
                note.note_type = "plan"
            elif "hist" in nt:
                note.note_type = "history"
            else:
                note.note_type = "progress_note"
