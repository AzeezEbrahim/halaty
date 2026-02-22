"""Request/Response models for document endpoints."""

from pydantic import BaseModel, Field


class PrefillRequest(BaseModel):
    """Request to prefill AI-suggested fields for a document."""

    document_id: str | None = None  # Optional — omit when calling before document creation
    storage_path: str
    file_format: str = "pdf"  # pdf, docx, txt, image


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
