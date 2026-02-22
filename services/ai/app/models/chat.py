from pydantic import BaseModel, Field


class ChatSource(BaseModel):
    """A source citation from RAG chat."""

    document_id: str
    document_title: str = ""
    page: int | None = None
    relevance_score: float = 0.0
    excerpt: str = ""
    bbox: dict | None = None


class ContextReference(BaseModel):
    """A reference to a specific health record for explicit context."""

    type: str
    id: str
    title: str = ""


class ChatRequest(BaseModel):
    """Request to chat with health records."""

    conversation_id: str | None = None
    message: str = Field(min_length=1, max_length=4000)
    profile_id: str
    llm_provider: str | None = None
    context_references: list[ContextReference] = []
    attachment_paths: list[str] = []


class ChatResponse(BaseModel):
    """Response from RAG chat."""

    conversation_id: str
    response: str
    sources: list[ChatSource] = []
    credits_remaining: int | None = None


class ConversationSummary(BaseModel):
    """Summary of a conversation for list views."""

    id: str
    title: str
    created_at: str
    updated_at: str
    message_count: int = 0


class MessageResponse(BaseModel):
    """A single chat message."""

    id: str
    role: str
    content: str
    sources: list[ChatSource] = []
    created_at: str
