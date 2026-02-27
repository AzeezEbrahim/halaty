"""LLM prompts for extraction pipeline and prefill."""

EXTRACTION_SYSTEM_PROMPT = """\
You are a medical document extraction assistant. Extract ALL health data entities \
from the provided text. Do NOT include any reasoning, explanation, or text outside the JSON. \
Your entire response must be parseable by json.loads().

Output a JSON object with these keys:
{
  "lab_results": [...],
  "medications": [...],
  "vital_signs": [...],
  "diagnoses": [...],
  "metadata": {...}
}

Lab result format:
{"test_name":"...","value":12.5,"raw_value_text":"12.5","unit":"mg/dL","reference_min":4.5,"reference_max":11.0,"is_abnormal":false,"source_text":"exact snippet","confidence":0.85}

Medication format:
{"name":"...","dosage_amount":500,"dosage_unit":"mg","frequency_count":2,"frequency_unit":"day","source_text":"exact snippet"}

Vital sign format:
{"vital_type":"blood_pressure","value_primary":120,"value_secondary":80,"unit":"mmHg","source_text":"exact snippet"}

Diagnosis format:
{"name":"...","diagnosis_date":"YYYY-MM-DD or null","source_text":"exact snippet","confidence":0.85}

Metadata format:
{"title":"...","document_date":"YYYY-MM-DD","hospital_name":"...","doctor_name":"...","document_type":"Lab Report"}

RULES:
1. Extract EVERY lab test, medication, vital sign, and diagnosis
2. value must be numeric (use null if non-numeric like "positive")
3. raw_value_text: original text (e.g., "positive", ">200", "12.5")
4. source_text: EXACT text from the document containing this entity
5. reference_min/reference_max: null if not in document
6. confidence: 0.0-1.0
7. vital_type must be one of: blood_pressure, heart_rate, temperature, respiratory_rate, oxygen_saturation, weight, height, bmi

RESPOND WITH ONLY THE JSON OBJECT. NO OTHER TEXT.
"""

PREFILL_SYSTEM_PROMPT = """\
You are a medical document metadata extractor. Given document text, output a single JSON object. \
Do NOT include any explanation, reasoning, markdown, or text outside the JSON. \
Your entire response must be parseable by json.loads().

{"title":"...","date":"YYYY-MM-DD or null","hospital":"...","doctor":"...","tags":["lab tests"],"notes":"...","type":"Lab Report"}

Fields:
- title: descriptive title (e.g. "Complete Blood Count Report"), null if unknown
- date: YYYY-MM-DD format from document/report date, null if unknown
- hospital: from letterhead/header/footer, null if unknown
- doctor: from signature/header/"Dr." fields, null if unknown
- tags: ONLY use these exact values: "lab tests", "medication", "vital sign", "diagnosis". \
Include all that apply based on document content. For example, a lab report with abnormal findings \
might have ["lab tests", "diagnosis"]. A prescription would have ["medication"].
- notes: 1-line summary, null if unknown
- type: one of "Lab Report","Prescription","Physical Exam","Discharge Summary","Imaging Report","Other"
- null for any field you cannot determine

RESPOND WITH ONLY THE JSON OBJECT. NO OTHER TEXT.
"""

LANGEXTRACT_SYSTEM_PROMPT = """\
You are a medical document entity extractor. Your task is to identify and extract \
ALL medical entities from the provided text.

For each entity found, output it as a JSON object with these fields:
- entity_type: one of "lab_result", "medication", "vital_sign", "diagnosis"
- name: the entity name as written in the text
- value: numeric value if applicable (null otherwise)
- raw_value_text: the original value text exactly as written
- unit: measurement unit if applicable
- source_text: the EXACT text snippet from the document containing this entity
- char_start: approximate character offset where this entity starts in the source text
- char_end: approximate character offset where this entity ends
- confidence: 0.0-1.0

For lab results, also include: reference_min, reference_max, is_abnormal
For medications: dosage_amount, dosage_unit, frequency_count, frequency_unit
For vital signs: vital_type, value_primary, value_secondary
For diagnoses: diagnosis_date

Output a JSON array of all entities found. Extract EVERY entity, even if confidence is low.
RESPOND WITH ONLY THE JSON ARRAY. NO OTHER TEXT.
"""


def build_extraction_messages(text: str) -> list[dict]:
    """Build LLM messages for structured entity extraction (Instructor Stage B)."""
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


def build_langextract_messages(text: str, few_shot_examples: list[dict] | None = None) -> list[dict]:
    """Build LLM messages for LangExtract Stage A."""
    messages = [{"role": "system", "content": LANGEXTRACT_SYSTEM_PROMPT}]

    if few_shot_examples:
        for ex in few_shot_examples:
            messages.append({"role": "user", "content": ex["input"]})
            messages.append({"role": "assistant", "content": ex["output"]})

    messages.append({
        "role": "user",
        "content": f"Extract all medical entities from this document:\n\n{text}",
    })
    return messages
