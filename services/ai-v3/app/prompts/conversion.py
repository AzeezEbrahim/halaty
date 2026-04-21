"""LLM prompt for batch unit conversion discovery.

Used when deterministic conversion fails — single LLM call for all unknown conversions.
Results are cached back into canonical_concepts.metadata for future instant lookups.
"""

CONVERSION_SYSTEM = """You are a clinical chemistry unit conversion expert.
Given pairs of (test_name, from_unit, to_unit), return the multiplication factor.
Return a JSON array of objects.
Each object: {"test": "...", "from": "...", "to": "...", "factor": <number or null>}
- factor: multiply the from_unit value by this to get to_unit value.
- If the conversion is impossible or meaningless (e.g. different physical dimensions), set factor to null.
- Use well-established clinical chemistry conversion factors only.
RESPOND WITH ONLY THE JSON ARRAY. No explanation."""


def build_conversion_messages(unknowns: list[tuple[str, str, str]]) -> list[dict]:
    """Build messages for batch unit conversion LLM call.

    Args:
        unknowns: list of (test_name, from_unit, to_unit) tuples

    Returns:
        Chat messages for LLM completion
    """
    items = []
    for test, from_u, to_u in unknowns:
        items.append(f"- {test}: {from_u} -> {to_u}")
    user_content = "Convert these:\n" + "\n".join(items)

    return [
        {"role": "system", "content": CONVERSION_SYSTEM},
        {"role": "user", "content": user_content},
    ]
