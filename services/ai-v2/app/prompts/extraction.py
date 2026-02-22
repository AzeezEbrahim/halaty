"""LLM prompts for the extraction pipeline.

Used only when regex misses entities — LLM runs on full text and returns
strict JSON. The prompt enforces structured output so we never get free-form text.
"""

EXTRACTION_SYSTEM_PROMPT = """\
You are a medical document extraction assistant. Extract ALL health data entities \
from the provided text. Do NOT include any reasoning, explanation, or text outside the JSON. \
Your entire response must be parseable by json.loads().

Output a JSON array:
[{"name":"test name","value":12.5,"raw_value_text":"12.5","unit":"mg/dL","ref_min":4.5,"ref_max":11.0,"entity_type":"lab_result","confidence":0.85,"source_text":"exact snippet"}]

Entity types: "lab_result", "medication", "vital_sign", "diagnosis"
For medications add: "dosage_amount", "dosage_unit", "frequency"
For vital signs add: "vital_type", "value_secondary" (diastolic for BP)
For diagnoses add: "date" (YYYY-MM-DD or null)

RULES:
1. Extract EVERY lab test, medication, vital sign, and diagnosis
2. value must be numeric (use 0 if non-numeric like "positive")
3. raw_value_text: original text (e.g., "positive", ">200", "12.5")
4. source_text: EXACT text from the document
5. ref_min/ref_max: null if not in document
6. confidence: 0.0-1.0

RESPOND WITH ONLY THE JSON ARRAY. NO OTHER TEXT.
"""

PREFILL_SYSTEM_PROMPT = """\
You are a medical document metadata extractor. Given document text, output a single JSON object. \
Do NOT include any explanation, reasoning, markdown, or text outside the JSON. \
Your entire response must be parseable by json.loads().

{"title":"...","date":"YYYY-MM-DD or null","hospital":"...","doctor":"...","tags":["tag1"],"notes":"...","type":"Lab Report"}

Fields:
- title: descriptive title (e.g. "Complete Blood Count Report"), null if unknown
- date: YYYY-MM-DD format from document/report date, null if unknown
- hospital: from letterhead/header/footer, null if unknown
- doctor: from signature/header/"Dr." fields, null if unknown
- tags: categories like "lab results","blood work","prescription","radiology"
- notes: 1-line summary, null if unknown
- type: one of "Lab Report","Prescription","Physical Exam","Discharge Summary","Imaging Report","Other"
- null for any field you cannot determine

RESPOND WITH ONLY THE JSON OBJECT. NO OTHER TEXT.
"""


def build_extraction_messages(text: str) -> list[dict]:
    """Build LLM messages for entity extraction."""
    return [
        {"role": "system", "content": EXTRACTION_SYSTEM_PROMPT},
        {"role": "user", "content": f"Extract all health data entities from this document:\n\n{text}"},
    ]


def build_prefill_messages(text: str) -> list[dict]:
    """Build LLM messages for document prefill."""
    return [
        {"role": "system", "content": PREFILL_SYSTEM_PROMPT},
        {"role": "user", "content": f"Extract metadata from this document:\n\n{text}"},
    ]
