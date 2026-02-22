"""Embedder — generate embeddings for RAG.

Generates two types of embeddings:
1. Text chunk embeddings: ~512 token overlapping chunks of raw text
2. Canonical fact embeddings: structured sentences from validated entities
"""

import structlog

from app.models.pipeline import PipelineResult
from app.services.embedding_service import generate_document_embeddings
from app.services.supabase_client import SupabaseClient

logger = structlog.get_logger()


async def generate_embeddings(
    document_id: str,
    profile_id: str,
    result: PipelineResult,
    db: SupabaseClient,
    document_title: str | None = None,
    document_date: str | None = None,
) -> None:
    """Generate and store document embeddings for RAG search."""
    await generate_document_embeddings(
        document_id=document_id,
        profile_id=profile_id,
        result=result,
        db=db,
        document_title=document_title,
        document_date=document_date,
    )
