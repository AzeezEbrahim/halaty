from pydantic import BaseModel, Field


class ExtractionRequest(BaseModel):
    """Request to extract health data from a document."""

    document_id: str
    extraction_flow: str | None = Field(
        default=None, description="'flow_a' (LLM) or 'flow_b' (langextract). Default: flow_a"
    )
    llm_provider: str | None = Field(
        default=None, description="'glm', 'openai', or 'kimi'. Default: glm"
    )


class ExtractionJobResponse(BaseModel):
    """Response after creating an extraction job."""

    job_id: str
    status: str = "pending"


class ExtractionStatusResponse(BaseModel):
    """Status of an extraction job."""

    job_id: str
    status: str
    progress_percent: int = 0
    result: dict | None = None
    error: str | None = None
