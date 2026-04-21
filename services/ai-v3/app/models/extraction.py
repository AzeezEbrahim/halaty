"""Extraction models — 5 entity types matching existing DB schema."""

from pydantic import BaseModel, Field


class LabResultEntity(BaseModel):
    """Extracted lab result — fields match lab_results DB table."""

    test_name: str
    test_code: str | None = None
    value: float | None = None
    raw_value_text: str | None = None
    unit: str | None = None
    reference_min: float | None = None
    reference_max: float | None = None
    original_reference_min: float | None = None
    original_reference_max: float | None = None
    db_reference_min: float | None = None  # From canonical_concepts metadata
    db_reference_max: float | None = None  # From canonical_concepts metadata
    is_abnormal: bool = False
    is_critical: bool = False
    test_date: str | None = None  # YYYY-MM-DD
    extraction_confidence: float = 0.5
    source_text: str = ""
    # Populated after canonical mapping
    canonical_name: str | None = None
    canonical_unit: str | None = None
    normalized_value: float | None = None
    mapping_method: str | None = None  # "alias", "embedding", "llm", "unmapped"
    category: str | None = None
    needs_review: bool = False
    notes: str | None = None
    ai_notes: str | None = None
    # Transient — from canonical_concepts.metadata, not saved to DB
    concept_metadata: dict | None = None
    concept_id: str | None = None
    paddle_row_text: str | None = None  # PaddleOCR row text for unit fallback


class MedicationEntity(BaseModel):
    """Extracted medication — fields match medications DB table."""

    name: str
    dosage_amount: float | None = None
    dosage_unit: str | None = None
    frequency_count: int | None = None
    frequency_unit: str | None = None
    medication_code: str | None = None
    start_date: str | None = None  # YYYY-MM-DD
    end_date: str | None = None  # YYYY-MM-DD
    source_text: str = ""
    notes: str | None = None  # instructions like "take with food"
    ai_suggested: bool = True
    user_confirmed: bool = False
    # Canonical mapping
    canonical_name: str | None = None
    mapping_method: str | None = None
    needs_review: bool = False
    ai_notes: str | None = None


class VitalSignEntity(BaseModel):
    """Extracted vital sign — one value per entity, no compound values."""

    vital_type: str
    value_primary: float | None = None
    unit: str | None = None
    measurement_date: str | None = None  # YYYY-MM-DD
    source_text: str = ""
    ai_notes: str | None = None


class DiagnosisEntity(BaseModel):
    """Extracted diagnosis — fields match diagnoses DB table."""

    name: str
    diagnosis_code: str | None = None
    code_system: str = "ICD-10"
    diagnosis_date: str | None = None  # YYYY-MM-DD
    extraction_confidence: float = 0.5
    source_text: str = ""
    ai_notes: str | None = None
    # Canonical mapping
    canonical_name: str | None = None
    mapping_method: str | None = None
    needs_review: bool = False


class MetadataEntity(BaseModel):
    """Document-level metadata extracted by the pipeline."""

    title: str | None = None
    document_date: str | None = None
    hospital_name: str | None = None
    doctor_name: str | None = None
    document_type: str | None = None
    patient_name: str | None = None
    notes: str | None = None
    ai_notes: str | None = None


class ExtractionSourceEntity(BaseModel):
    """Provenance record for an extracted entity."""

    entity_type: str = ""
    entity_table: str = ""
    entity_id: str | None = None
    entity_index: int | None = None  # 0-based index within entity type array
    source_type: str = "char_interval"
    page_number: int | None = None
    raw_text: str = ""
    confidence: float = 0.5
    bounding_box: dict | None = None
    char_interval: dict | None = None


class ExtractionResult(BaseModel):
    """Complete extraction output from all pipeline stages."""

    lab_results: list[LabResultEntity] = []
    medications: list[MedicationEntity] = []
    vital_signs: list[VitalSignEntity] = []
    diagnoses: list[DiagnosisEntity] = []
    metadata: MetadataEntity = Field(default_factory=MetadataEntity)
    extraction_sources: list[ExtractionSourceEntity] = []
