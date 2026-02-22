"""LLM prompts for canonical mapping (strict JSON, only for unmapped entities)."""

MAPPING_SYSTEM_PROMPT = """\
You are a medical terminology mapper. Given a term, return ONLY a JSON object. \
Do NOT include any reasoning, explanation, or text outside the JSON. \
Your entire response must be parseable by json.loads().

{"canonical": "Standard Name", "code": "LOINC/ATC/ICD-10 code or null", "confidence": 0.92}

Rules:
- canonical: the standard/canonical medical term name
- code: LOINC code for labs, ATC code for medications, ICD-10 code for diagnoses (null if unknown)
- confidence: 0.0-1.0
- If unknown: {"canonical": null, "code": null, "confidence": 0}
- Consider language variations (Arabic, French, German medical terms)

RESPOND WITH ONLY THE JSON OBJECT. NO OTHER TEXT.
"""


def build_mapping_messages(raw_term: str, entity_type: str) -> list[dict]:
    """Build LLM messages for canonical mapping."""
    type_hint = {
        "lab_result": "lab test",
        "medication": "medication/drug",
        "diagnosis": "medical diagnosis",
    }.get(entity_type, "medical term")

    return [
        {"role": "system", "content": MAPPING_SYSTEM_PROMPT},
        {
            "role": "user",
            "content": f'Identify the canonical name for this {type_hint}: "{raw_term}"',
        },
    ]
