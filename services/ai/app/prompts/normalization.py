"""LLM prompts for medical terminology normalization."""

NORMALIZATION_SYSTEM_PROMPT = (
    "You are a medical terminology expert. Given a lab test name "
    "extracted from a medical document, identify the "
    "standard/canonical name and LOINC code.\n"
    "\n"
    "Output ONLY valid JSON:\n"
    "{\n"
    '  "canonical_name": "Standard test name '
    '(e.g., Hemoglobin)",\n'
    '  "loinc_code": "LOINC code (e.g., 718-7) or null '
    'if unknown",\n'
    '  "confidence": 0.95,\n'
    '  "reasoning": "Brief explanation of why this mapping '
    'is correct"\n'
    "}\n"
    "\n"
    "Rules:\n"
    "- Match to the most specific standard test name\n"
    "- If the term is clearly a lab test but you're unsure "
    "of the exact mapping, set confidence < 0.7\n"
    "- If the term is NOT a lab test or is ambiguous, "
    "return canonical_name as null\n"
    "- Consider language variations (Arabic, French, German "
    "medical terms)\n"
    "- Common abbreviations: CBC = Complete Blood Count, "
    "BMP = Basic Metabolic Panel, "
    "CMP = Comprehensive Metabolic Panel, "
    "LFT = Liver Function Tests\n"
)


def build_normalization_prompt(raw_term: str, context: str = "") -> list[dict]:
    messages = [{"role": "system", "content": NORMALIZATION_SYSTEM_PROMPT}]
    user_msg = f"Identify the standard name for this lab test: \"{raw_term}\""
    if context:
        user_msg += f"\n\nDocument context: {context}"
    messages.append({"role": "user", "content": user_msg})
    return messages
