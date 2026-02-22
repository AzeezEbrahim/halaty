"""LLM prompts for health data extraction (Flow A — LLM direct)."""

from app.models.health_data import DOSAGE_UNITS, FREQUENCIES, VITAL_TYPES

EXTRACTION_SYSTEM_PROMPT = (
    "You are a medical document analysis assistant. "
    "Extract ALL health data from the provided document text.\n"
    "\n"
    "Output ONLY valid JSON matching this exact schema "
    "(no other text):\n"
    "\n"
    "{\n"
    '  "document_type": "Lab Report | Prescription | '
    'Physical Exam | Discharge Summary | '
    'Imaging Report | Other",\n'
    '  "summary": "Brief 1-3 sentence summary of the '
    'document",\n'
    '  "lab_results": [\n'
    "    {\n"
    '      "test_name": "exact name as written in document",\n'
    '      "value": 123.4,\n'
    '      "raw_value_text": "123.4",\n'
    '      "unit": "mg/dL",\n'
    '      "reference_min": 70.0,\n'
    '      "reference_max": 100.0,\n'
    '      "is_abnormal": false,\n'
    '      "is_critical": false,\n'
    '      "source_text": "exact text snippet from document '
    'where this was found"\n'
    "    }\n"
    "  ],\n"
    '  "vital_signs": [\n'
    "    {\n"
    '      "vital_type": "one of: VITAL_TYPES_LIST",\n'
    '      "value_primary": 120.0,\n'
    '      "value_secondary": 80.0,\n'
    '      "unit": "mmHg",\n'
    '      "source_text": "exact text snippet"\n'
    "    }\n"
    "  ],\n"
    '  "medications": [\n'
    "    {\n"
    '      "name": "medication name",\n'
    '      "dosage_amount": 500.0,\n'
    '      "dosage_unit": "one of: DOSAGE_UNITS_LIST or null",\n'
    '      "frequency": "one of: FREQUENCY_LIST or null",\n'
    '      "source_text": "exact text snippet"\n'
    "    }\n"
    "  ],\n"
    '  "diagnoses": [\n'
    "    {\n"
    '      "name": "diagnosis name",\n'
    '      "date": "YYYY-MM-DD or null",\n'
    '      "source_text": "exact text snippet"\n'
    "    }\n"
    "  ],\n"
    '  "patient_info": {\n'
    '    "name": "patient name or null",\n'
    '    "date_of_birth": "YYYY-MM-DD or null",\n'
    '    "age": 45,\n'
    '    "gender": "male/female/other or null",\n'
    '    "mrn": "medical record number or null",\n'
    '    "source_text": "exact text snippet"\n'
    "  },\n"
    '  "allergies": [\n'
    "    {\n"
    '      "substance": "allergen name",\n'
    '      "reaction": "reaction description or null",\n'
    '      "severity": "mild/moderate/severe or null",\n'
    '      "source_text": "exact text snippet"\n'
    "    }\n"
    "  ],\n"
    '  "procedures": [\n'
    "    {\n"
    '      "name": "procedure name",\n'
    '      "date": "YYYY-MM-DD or null",\n'
    '      "provider": "provider name or null",\n'
    '      "source_text": "exact text snippet"\n'
    "    }\n"
    "  ],\n"
    '  "clinical_notes": [\n'
    "    {\n"
    '      "note_type": "assessment/plan/history/progress_note",\n'
    '      "content": "note content",\n'
    '      "source_text": "exact text snippet"\n'
    "    }\n"
    "  ]\n"
    "}\n"
    "\n"
    "CRITICAL RULES:\n"
    "1. Extract ALL numeric values found — lab tests, "
    "vitals, measurements\n"
    "2. For blood pressure, use vital_type "
    '"blood_pressure" with systolic as value_primary '
    "and diastolic as value_secondary\n"
    "3. For lab results: extract the raw test name exactly "
    "as written, the numeric value, and unit\n"
    "4. is_abnormal = true if value is outside reference "
    "range or marked as abnormal (H/L/*)\n"
    "5. is_critical = true only if marked as critical or "
    "value is extremely abnormal\n"
    "6. Use null for missing reference ranges, not 0\n"
    "7. source_text must be the EXACT text from the document "
    "(not paraphrased)\n"
    "8. For medications: dosage_unit MUST be one of: "
    "DOSAGE_UNITS_LIST — or null if not specified\n"
    "9. For medications: frequency MUST be one of: "
    "FREQUENCY_LIST — or null if not specified\n"
    "10. For medications: dosage_amount and dosage_unit must "
    "BOTH be present or BOTH be null\n"
    "11. For vital_signs: vital_type MUST be one of: "
    "VITAL_TYPES_LIST\n"
    "12. Extract EVERYTHING — do not skip any test, "
    "measurement, medication, or diagnosis\n"
    "13. If value is non-numeric (e.g., \"positive\", "
    '"negative", ">200"), set value to 0 and put the '
    'original text in raw_value_text\n'
    "14. raw_value_text should always contain the original "
    "value text as written in the document\n"
    "15. Extract patient_info if ANY demographic data is "
    "present (name, DOB, age, gender, MRN)\n"
    "16. Extract ALL allergies with substance, reaction, "
    "and severity if mentioned\n"
    "17. Extract ALL procedures with name, date, and "
    "provider if mentioned\n"
    "18. Extract clinical notes — group by note_type: "
    "assessment, plan, history, or progress_note\n"
    "19. For allergies: severity MUST be one of: "
    "mild, moderate, severe — or null\n"
    "20. For clinical_notes: note_type MUST be one of: "
    "assessment, plan, history, progress_note\n"
)


def build_extraction_prompt(extracted_text: str) -> list[dict]:
    """Build the extraction prompt with actual enum values."""
    system = EXTRACTION_SYSTEM_PROMPT.replace("VITAL_TYPES_LIST", ", ".join(VITAL_TYPES))
    system = system.replace("DOSAGE_UNITS_LIST", ", ".join(DOSAGE_UNITS))
    system = system.replace("FREQUENCY_LIST", ", ".join(FREQUENCIES))

    return [
        {"role": "system", "content": system},
        {
            "role": "user",
            "content": (
                "Extract all health data from this document:"
                f"\n\n{extracted_text}"
            ),
        },
    ]
