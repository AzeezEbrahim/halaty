"""LLM prompts for canonical mapping arbitration."""

MAPPING_SYSTEM_PROMPT = """\
You are a medical terminology mapper. Given a term and candidate canonical names, \
decide which canonical name best matches, or say none match. \
Do NOT include any reasoning, explanation, or text outside the JSON. \
Your entire response must be parseable by json.loads().

{"match": "Canonical Name" or null, "confidence": 0.92, "reason": "brief reason"}

Rules:
- match: the canonical name from the candidates that best matches, or null if none match
- confidence: 0.0-1.0
- Consider synonyms, abbreviations, and alternate spellings
- If the term is clearly a different test/medication/diagnosis, return null

RESPOND WITH ONLY THE JSON OBJECT. NO OTHER TEXT.
"""

MAPPING_NEW_CONCEPT_PROMPT = """\
You are a medical terminology standardizer. Given a medical term, return its standard/canonical form. \
Do NOT include any reasoning or text outside the JSON.

{"canonical_name": "Standard Name", "code": "LOINC/ATC/ICD-10 code or null", "code_system": "LOINC", "category": "hematology", "canonical_unit": "g/dL", "confidence": 0.85}

Rules:
- canonical_name: the standard medical term name in English (short, clean — e.g. "CK-MB", NOT "Creatine kinase.MB [Mass/volume] in Serum or Plasma")
- code: LOINC for labs, ATC for medications, ICD-10 for diagnoses (null if unknown)
- code_system: "LOINC", "ATC", or "ICD-10"
- category: medical category (e.g., "hematology", "lipids", "liver", "kidney", "cardiology")
- canonical_unit: the standard reporting unit for lab tests (e.g., "g/dL", "mg/dL", "x10^9/L", "%", "U/L"). null for medications/diagnoses.
- If unknown: {"canonical_name": null, "code": null, "code_system": null, "category": null, "canonical_unit": null, "confidence": 0}

RESPOND WITH ONLY THE JSON OBJECT. NO OTHER TEXT.
"""


def build_arbitration_messages(
    raw_term: str,
    entity_type: str,
    candidates: list[dict],
) -> list[dict]:
    """Build LLM messages for canonical mapping arbitration."""
    candidate_list = "\n".join(
        f"- {c['canonical_name']} (similarity: {c.get('similarity', 0):.2f})"
        for c in candidates
    )

    type_hint = {
        "lab_test": "lab test",
        "medication": "medication/drug",
        "diagnosis": "medical diagnosis",
        "vital_sign": "vital sign measurement",
    }.get(entity_type, "medical term")

    return [
        {"role": "system", "content": MAPPING_SYSTEM_PROMPT},
        {
            "role": "user",
            "content": (
                f'The extracted {type_hint} term is: "{raw_term}"\n\n'
                f"Candidate canonical names:\n{candidate_list}\n\n"
                f"Which candidate best matches this term?"
            ),
        },
    ]


def build_new_concept_messages(raw_term: str, entity_type: str) -> list[dict]:
    """Build LLM messages to create a new canonical concept."""
    type_hint = {
        "lab_test": "lab test",
        "medication": "medication/drug",
        "diagnosis": "medical diagnosis",
        "vital_sign": "vital sign measurement",
    }.get(entity_type, "medical term")

    return [
        {"role": "system", "content": MAPPING_NEW_CONCEPT_PROMPT},
        {
            "role": "user",
            "content": f'Standardize this {type_hint}: "{raw_term}"',
        },
    ]
