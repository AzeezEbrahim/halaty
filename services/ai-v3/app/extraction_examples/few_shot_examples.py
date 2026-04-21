"""Few-shot examples for LangExtract Stage A.

These examples teach the model the expected output format
for different types of medical documents.
"""

import json

FEW_SHOT_EXAMPLES = [
    {
        "input": (
            "LABORATORY REPORT\n"
            "Patient: John Smith    Date: 2024-01-15\n"
            "Hospital: City Medical Center\n\n"
            "Complete Blood Count (CBC)\n"
            "Test           Result    Unit      Reference Range\n"
            "Hemoglobin     14.2      g/dL      12.0 - 17.5\n"
            "WBC            8.5       x10^9/L   4.0 - 11.0\n"
            "Platelets      245       x10^9/L   150 - 400\n"
            "RBC            4.8       x10^12/L  4.0 - 6.0\n\n"
            "Lipid Panel\n"
            "Total Cholesterol  220   mg/dL     < 200\n"
            "HDL                55    mg/dL     > 40\n"
            "LDL                140   mg/dL     < 100\n"
            "Triglycerides      125   mg/dL     < 150\n"
        ),
        "output": json.dumps([
            {"entity_type": "lab_result", "name": "Hemoglobin", "value": 14.2, "raw_value_text": "14.2", "unit": "g/dL", "reference_min": 12.0, "reference_max": 17.5, "is_abnormal": False, "source_text": "Hemoglobin     14.2      g/dL      12.0 - 17.5", "confidence": 0.95, "notes": None, "ai_notes": None},
            {"entity_type": "lab_result", "name": "WBC", "value": 8.5, "raw_value_text": "8.5", "unit": "x10^9/L", "reference_min": 4.0, "reference_max": 11.0, "is_abnormal": False, "source_text": "WBC            8.5       x10^9/L   4.0 - 11.0", "confidence": 0.95, "notes": None, "ai_notes": None},
            {"entity_type": "lab_result", "name": "Platelets", "value": 245, "raw_value_text": "245", "unit": "x10^9/L", "reference_min": 150, "reference_max": 400, "is_abnormal": False, "source_text": "Platelets      245       x10^9/L   150 - 400", "confidence": 0.95, "notes": None, "ai_notes": None},
            {"entity_type": "lab_result", "name": "RBC", "value": 4.8, "raw_value_text": "4.8", "unit": "x10^12/L", "reference_min": 4.0, "reference_max": 6.0, "is_abnormal": False, "source_text": "RBC            4.8       x10^12/L  4.0 - 6.0", "confidence": 0.95, "notes": None, "ai_notes": None},
            {"entity_type": "lab_result", "name": "Total Cholesterol", "value": 220, "raw_value_text": "220", "unit": "mg/dL", "reference_min": None, "reference_max": 200, "is_abnormal": True, "source_text": "Total Cholesterol  220   mg/dL     < 200", "confidence": 0.90, "notes": None, "ai_notes": None},
            {"entity_type": "lab_result", "name": "HDL", "value": 55, "raw_value_text": "55", "unit": "mg/dL", "reference_min": 40, "reference_max": None, "is_abnormal": False, "source_text": "HDL                55    mg/dL     > 40", "confidence": 0.90, "notes": None, "ai_notes": None},
            {"entity_type": "lab_result", "name": "LDL", "value": 140, "raw_value_text": "140", "unit": "mg/dL", "reference_min": None, "reference_max": 100, "is_abnormal": True, "source_text": "LDL                140   mg/dL     < 100", "confidence": 0.90, "notes": None, "ai_notes": None},
            {"entity_type": "lab_result", "name": "Triglycerides", "value": 125, "raw_value_text": "125", "unit": "mg/dL", "reference_min": None, "reference_max": 150, "is_abnormal": False, "source_text": "Triglycerides      125   mg/dL     < 150", "confidence": 0.90, "notes": None, "ai_notes": None},
        ]),
    },
    {
        "input": (
            "PRESCRIPTION\n"
            "Dr. Ahmed Hassan — Family Medicine\n"
            "Date: 2024-02-10\n\n"
            "1. Metformin 500mg — 2 tablets daily with meals\n"
            "2. Lisinopril 10mg — 1 tablet daily\n"
            "3. Atorvastatin 20mg — 1 tablet at bedtime\n\n"
            "Dx: T2DM, HTN, Dyslipidemia\n\n"
            "Vitals:\n"
            "BP: 140/90 mmHg\n"
            "HR: 78 bpm\n"
            "Weight: 85 kg\n"
        ),
        "output": json.dumps([
            {"entity_type": "medication", "name": "Metformin", "dosage_amount": 500, "dosage_unit": "mg", "frequency_count": 2, "frequency_unit": "day", "start_date": None, "end_date": None, "source_text": "Metformin 500mg — 2 tablets daily with meals", "confidence": 0.95, "notes": "with meals", "ai_notes": None},
            {"entity_type": "medication", "name": "Lisinopril", "dosage_amount": 10, "dosage_unit": "mg", "frequency_count": 1, "frequency_unit": "day", "start_date": None, "end_date": None, "source_text": "Lisinopril 10mg — 1 tablet daily", "confidence": 0.95, "notes": None, "ai_notes": None},
            {"entity_type": "medication", "name": "Atorvastatin", "dosage_amount": 20, "dosage_unit": "mg", "frequency_count": 1, "frequency_unit": "day", "start_date": None, "end_date": None, "source_text": "Atorvastatin 20mg — 1 tablet at bedtime", "confidence": 0.95, "notes": "at bedtime", "ai_notes": None},
            {"entity_type": "diagnosis", "name": "Type 2 Diabetes Mellitus", "diagnosis_date": None, "source_text": "T2DM", "confidence": 0.90, "ai_notes": None},
            {"entity_type": "diagnosis", "name": "Hypertension", "diagnosis_date": None, "source_text": "HTN", "confidence": 0.90, "ai_notes": None},
            {"entity_type": "diagnosis", "name": "Dyslipidemia", "diagnosis_date": None, "source_text": "Dyslipidemia", "confidence": 0.90, "ai_notes": None},
            {"entity_type": "vital_sign", "vital_type": "systolic_blood_pressure", "value_primary": 140, "unit": "mmHg", "source_text": "140/90 mmHg", "confidence": 0.95, "ai_notes": None},
            {"entity_type": "vital_sign", "vital_type": "diastolic_blood_pressure", "value_primary": 90, "unit": "mmHg", "source_text": "140/90 mmHg", "confidence": 0.95, "ai_notes": None},
            {"entity_type": "vital_sign", "vital_type": "heart_rate", "value_primary": 78, "unit": "bpm", "source_text": "HR: 78 bpm", "confidence": 0.95, "ai_notes": None},
            {"entity_type": "vital_sign", "vital_type": "weight", "value_primary": 85, "unit": "kg", "source_text": "Weight: 85 kg", "confidence": 0.95, "ai_notes": None},
        ]),
    },
    {
        "input": (
            "Lab Results — King Fahad Hospital\n"
            "Date: 2024-03-20    Patient ID: 12345\n\n"
            "Test               Result    Flag    Unit       Normal Range\n"
            "Glucose, Fasting   128       H       mg/dL      70 - 100\n"
            "HbA1c              7.2       H       %          4.0 - 5.6\n"
            "Creatinine         0.9               mg/dL      0.7 - 1.3\n"
            "Urea               45        H       mg/dL      15 - 40\n"
            "TSH                2.5               mIU/L      0.4 - 4.0\n"
            "Vitamin D          18        L       ng/mL      30 - 100\n"
        ),
        "output": json.dumps([
            {"entity_type": "lab_result", "name": "Fasting Glucose", "value": 128, "raw_value_text": "128", "unit": "mg/dL", "reference_min": 70, "reference_max": 100, "is_abnormal": True, "source_text": "Glucose, Fasting   128       H       mg/dL      70 - 100", "confidence": 0.95, "notes": "fasting", "ai_notes": None},
            {"entity_type": "lab_result", "name": "HbA1c", "value": 7.2, "raw_value_text": "7.2", "unit": "%", "reference_min": 4.0, "reference_max": 5.6, "is_abnormal": True, "source_text": "HbA1c              7.2       H       %          4.0 - 5.6", "confidence": 0.95, "notes": None, "ai_notes": None},
            {"entity_type": "lab_result", "name": "Creatinine", "value": 0.9, "raw_value_text": "0.9", "unit": "mg/dL", "reference_min": 0.7, "reference_max": 1.3, "is_abnormal": False, "source_text": "Creatinine         0.9               mg/dL      0.7 - 1.3", "confidence": 0.95, "notes": None, "ai_notes": None},
            {"entity_type": "lab_result", "name": "Urea", "value": 45, "raw_value_text": "45", "unit": "mg/dL", "reference_min": 15, "reference_max": 40, "is_abnormal": True, "source_text": "Urea               45        H       mg/dL      15 - 40", "confidence": 0.95, "notes": None, "ai_notes": None},
            {"entity_type": "lab_result", "name": "TSH", "value": 2.5, "raw_value_text": "2.5", "unit": "mIU/L", "reference_min": 0.4, "reference_max": 4.0, "is_abnormal": False, "source_text": "TSH                2.5               mIU/L      0.4 - 4.0", "confidence": 0.95, "notes": None, "ai_notes": None},
            {"entity_type": "lab_result", "name": "Vitamin D", "value": 18, "raw_value_text": "18", "unit": "ng/mL", "reference_min": 30, "reference_max": 100, "is_abnormal": True, "source_text": "Vitamin D          18        L       ng/mL      30 - 100", "confidence": 0.95, "notes": None, "ai_notes": None},
        ]),
    },
]
