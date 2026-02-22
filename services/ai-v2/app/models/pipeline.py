"""Pipeline stage IO models."""

from pydantic import BaseModel, Field

from app.models.entities import (
    DiagnosisCandidate,
    ExtractionSourceCandidate,
    LabResultCandidate,
    MedicationCandidate,
    ValidatedEntity,
    VitalSignCandidate,
)


class PreprocessResult(BaseModel):
    """Output of the preprocessor stage."""

    cleaned_text: str = ""
    suggested_date: str | None = None  # YYYY-MM-DD
    suggested_type: str | None = None  # "Lab Report", "Prescription", etc.
    suggested_hospital: str | None = None
    suggested_doctor: str | None = None
    suggested_tags: list[str] = Field(default_factory=list)
    suggested_title: str | None = None
    suggested_notes: str | None = None
    language: str = "en"


class Segment(BaseModel):
    """A detected segment of the document."""

    segment_type: str  # "table", "header", "list", "paragraph"
    text: str
    start_offset: int
    end_offset: int
    page_number: int | None = None


class ValidationResult(BaseModel):
    """Output of the validator stage."""

    entities: list[ValidatedEntity] = Field(default_factory=list)
    high_confidence_count: int = 0
    medium_confidence_count: int = 0
    low_confidence_count: int = 0
    needs_review_count: int = 0


class PipelineResult(BaseModel):
    """Final output of the full extraction pipeline."""

    # Entities ready for DB
    lab_results: list[LabResultCandidate] = Field(default_factory=list)
    medications: list[MedicationCandidate] = Field(default_factory=list)
    vital_signs: list[VitalSignCandidate] = Field(default_factory=list)
    diagnoses: list[DiagnosisCandidate] = Field(default_factory=list)
    extraction_sources: list[ExtractionSourceCandidate] = Field(default_factory=list)

    # Metadata
    extracted_text: str = ""
    summary: str = ""
    document_type: str = "Unknown"
    page_count: int = 1
    input_method: str | None = None  # "reader" or "ocr"
    ocr_provider: str | None = None

    # Pipeline telemetry
    ai_metadata: dict = Field(default_factory=dict)

    # Validation summary
    total_entities: int = 0
    high_confidence_count: int = 0
    medium_confidence_count: int = 0
    low_confidence_count: int = 0
    needs_review_count: int = 0
