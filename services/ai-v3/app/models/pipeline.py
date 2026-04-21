"""Pipeline orchestration models."""

from pydantic import BaseModel, Field

from app.models.extraction import ExtractionResult


class LayerStatus(BaseModel):
    """Status of a single pipeline layer."""

    name: str
    status: str = "pending"  # "pending", "running", "completed", "failed", "skipped"
    duration_ms: int = 0
    error: str | None = None
    details: dict = {}


class PipelineResult(BaseModel):
    """Final result of the full extraction pipeline."""

    # Extraction results
    extraction: ExtractionResult = Field(default_factory=ExtractionResult)

    # Document metadata
    extracted_text: str = ""
    summary: str = ""
    document_type: str = "Unknown"
    page_count: int = 1
    input_method: str | None = None  # "reader", "ocr"
    ocr_method: str | None = None  # "paddle_only", "glm_only", "merged"

    # Pipeline telemetry
    ai_metadata: dict = {}
    layer_statuses: list[LayerStatus] = []

    # Counts
    total_entities: int = 0
    lab_count: int = 0
    medication_count: int = 0
    vital_count: int = 0
    diagnosis_count: int = 0
    needs_review_count: int = 0


class PreprocessResult(BaseModel):
    """Result of text preprocessing (regex-based metadata extraction)."""

    cleaned_text: str = ""
    suggested_date: str | None = None  # YYYY-MM-DD
    suggested_type: str | None = None
    suggested_hospital: str | None = None
    suggested_doctor: str | None = None
    suggested_tags: list[str] = []
    suggested_title: str | None = None
    suggested_notes: str | None = None
    language: str = "en"
