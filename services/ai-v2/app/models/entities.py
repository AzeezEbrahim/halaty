"""Entity models for the extraction pipeline.

These represent candidates at various pipeline stages:
- RawEntity: output of extractor (regex/LLM)
- MappedEntity: after canonical mapping
- NormalizedEntity: after unit conversion + abnormal detection
- ValidatedEntity: after confidence scoring
"""

from pydantic import BaseModel, Field


class RawEntity(BaseModel):
    """Entity extracted by regex or LLM (before mapping)."""

    entity_type: str  # "lab_result", "medication", "vital_sign", "diagnosis"
    name: str
    value: float | None = None
    raw_value_text: str | None = None
    unit: str | None = None
    reference_min: float | None = None
    reference_max: float | None = None
    is_abnormal: bool = False
    source_text: str = ""
    extraction_method: str = "regex"  # "regex", "llm", "both"
    confidence: float = 0.50
    page_number: int | None = None
    char_start: int | None = None
    char_end: int | None = None

    # Medication-specific
    dosage_amount: float | None = None
    dosage_unit: str | None = None
    frequency: str | None = None

    # Vital sign-specific
    vital_type: str | None = None
    value_secondary: float | None = None

    # Diagnosis-specific
    date: str | None = None


class MappedEntity(RawEntity):
    """Entity after canonical mapping."""

    canonical_name: str | None = None
    canonical_unit: str | None = None
    canonical_code: str | None = None
    code_system: str | None = None  # "LOINC", "ATC", "ICD-10"
    category: str | None = None
    mapping_method: str | None = None  # "exact", "fuzzy", "llm", "unmapped"
    unit_type: str | None = None  # "numeric", "qualitative"
    normal_ranges: dict | None = None  # {"default": [min, max]}


class NormalizedEntity(MappedEntity):
    """Entity after unit conversion and abnormal detection."""

    normalized_value: float | None = None
    is_critical: bool = False
    abnormal_direction: str | None = None  # "high", "low", None


class ValidatedEntity(NormalizedEntity):
    """Entity after confidence scoring and review flagging."""

    final_confidence: float = 0.0
    confidence_tier: str = "LOW"  # "HIGH", "MEDIUM", "LOW"
    needs_review: bool = False
    review_reasons: list[str] = Field(default_factory=list)


class LabResultCandidate(BaseModel):
    """Final lab result ready for DB insertion."""

    test_name: str
    test_code: str | None = None
    value: float
    unit: str
    reference_min: float | None = None
    reference_max: float | None = None
    is_abnormal: bool = False
    is_critical: bool = False
    test_date: str | None = None  # YYYY-MM-DD
    extraction_confidence: float = 0.85
    source_text: str = ""
    canonical_name: str | None = None
    canonical_unit: str | None = None
    normalized_value: float | None = None
    raw_value_text: str | None = None
    mapping_method: str | None = None
    category: str | None = None
    needs_review: bool = False


class MedicationCandidate(BaseModel):
    """Final medication ready for DB insertion."""

    name: str
    dosage_amount: float | None = None
    dosage_unit: str | None = None
    frequency: str | None = None
    medication_code: str | None = None
    source_text: str = ""
    ai_suggested: bool = True
    user_confirmed: bool = False


class VitalSignCandidate(BaseModel):
    """Final vital sign ready for DB insertion."""

    vital_type: str
    value_primary: float
    value_secondary: float | None = None
    unit: str
    measurement_date: str | None = None  # YYYY-MM-DD
    source_text: str = ""


class DiagnosisCandidate(BaseModel):
    """Final diagnosis ready for DB insertion."""

    name: str
    diagnosis_code: str | None = None
    code_system: str = "ICD-10"
    diagnosis_date: str | None = None  # YYYY-MM-DD
    extraction_confidence: float | None = None
    mapping_method: str | None = None
    needs_review: bool = False
    source_text: str = ""


class ExtractionSourceCandidate(BaseModel):
    """Provenance record for an extracted entity."""

    entity_type: str  # "lab_result", "medication", "vital_sign", "diagnosis"
    entity_table: str
    entity_id: str | None = None  # filled after DB insert
    source_type: str | None = None  # "bounding_box", "char_interval"
    page_number: int | None = None
    raw_text: str | None = None
    confidence: float | None = None
    bounding_box: dict | None = None
    char_interval: dict | None = None
