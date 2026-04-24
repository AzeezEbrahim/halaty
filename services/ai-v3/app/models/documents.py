"""Request/Response models for document endpoints."""

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.models.pipeline import LayerStatus

# Valid storage path pattern. Required prefix is {authId-uuid}/{profileId-uuid}/
# (RLS depends on first segment matching auth.uid()), then one or more
# alphanumeric segments ending with a file extension.
#
# Accepted shapes:
#   {uuid}/{uuid}/{anything}.{ext}                            ← current documents path (timestamp-name)
#   {uuid}/{uuid}/{type}/{anything}.{ext}                     ← legacy "type" prefix shape
#   {uuid}/{uuid}/{type}/{deeper}/.../{anything}.{ext}        ← imaging studies (study/series/instance)
_STORAGE_PATH_RE = re.compile(
    r"^[0-9a-f-]{36}/[0-9a-f-]{36}(/[a-zA-Z0-9_.-]+)+\.\w{1,10}$"
)

VALID_LAYERS = {"ingestion", "ocr", "extraction", "canonical", "targeted_vision", "normalization", "embedding"}


class PrefillRequest(BaseModel):
    """Request to prefill AI-suggested fields for a document."""

    document_id: str | None = None
    storage_path: str
    file_format: str = "pdf"

    @field_validator("storage_path")
    @classmethod
    def validate_storage_path(cls, v: str) -> str:
        if not _STORAGE_PATH_RE.match(v):
            raise ValueError("Invalid storage path format")
        return v


class PrefillResponse(BaseModel):
    """AI-suggested fields for document prefill."""

    title: str | None = None
    document_date: str | None = None  # YYYY-MM-DD
    hospital_name: str | None = None
    doctor_name: str | None = None
    tags: list[str] = Field(default_factory=list)
    notes: str | None = None
    document_type: str | None = None
    ai_assisted: bool = True


class ProcessRequest(BaseModel):
    """Request to start full extraction pipeline."""

    document_id: str
    start_from_layer: Literal[
        "ingestion", "ocr", "extraction", "canonical",
        "targeted_vision", "normalization", "embedding",
    ] | None = None


class ProcessResponse(BaseModel):
    """Response after creating a processing job."""

    job_id: str
    status: str = "pending"


class DocumentStatusResponse(BaseModel):
    """Status of a document processing job."""

    document_id: str
    status: str
    progress_percent: int = 0
    result: dict | None = None
    error: str | None = None
    layer_status: list[LayerStatus] | None = None


# ── Fix Lab Result (review system) ──────────────────────────────────────


class FixLabResultRequest(BaseModel):
    """Request to AI-fix a single flagged lab result."""

    lab_result_id: str
    document_id: str


class FixLabResultBatchRequest(BaseModel):
    """Request to AI-fix multiple flagged lab results."""

    document_id: str
    lab_result_ids: list[str]


class LabResultSuggestion(BaseModel):
    """AI suggestion for a lab result fix."""

    lab_result_id: str
    current_value: float | None = None
    suggested_value: float | None = None
    current_unit: str | None = None
    suggested_unit: str | None = None
    current_ref_min: float | None = None
    suggested_ref_min: float | None = None
    current_ref_max: float | None = None
    suggested_ref_max: float | None = None
    suggested_is_abnormal: bool | None = None
    confidence: float = 0.0
    reasoning: str = ""


class FixLabResultResponse(BaseModel):
    """Response with AI suggestions for lab result fixes."""

    suggestions: list[LabResultSuggestion] = Field(default_factory=list)


# ── Renormalize Lab Result (after manual edit) ────────────────────────


class RenormalizeLabResultRequest(BaseModel):
    """Request to re-normalize a single lab result after manual edit."""

    lab_result_id: str


class RenormalizeLabResultBatchRequest(BaseModel):
    """Request to re-normalize multiple lab results after manual edits."""

    lab_result_ids: list[str]


class RenormalizeResponse(BaseModel):
    """Response from re-normalization."""

    normalized_count: int


# ── Deep Analyze (on-demand full-doc vision verification) ─────────────


class DeepAnalyzeRequest(BaseModel):
    """Request to deep-analyze all lab results in a document."""

    document_id: str


class DeepAnalyzeResponse(BaseModel):
    """Response with AI suggestions from deep analysis."""

    suggestions: list[LabResultSuggestion] = Field(default_factory=list)
    total_labs_checked: int = 0
    corrections_found: int = 0
