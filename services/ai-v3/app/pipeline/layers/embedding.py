"""Layer 6: Three-level embeddings — document + row + transcript.

Delegates to services/embedding_service.py.
"""

import structlog

from app.models.extraction import ExtractionResult
from app.services.embedding_service import generate_document_embeddings
from app.services.supabase_client import SupabaseClient

logger = structlog.get_logger()


async def run_embedding(
    document_id: str,
    profile_id: str,
    extracted_text: str,
    result: ExtractionResult,
    db: SupabaseClient,
    document_title: str | None = None,
    document_date: str | None = None,
    user_id: str | None = None,
) -> int:
    """Layer 6: Generate three-level embeddings and store in DB."""
    try:
        count = await generate_document_embeddings(
            document_id=document_id,
            profile_id=profile_id,
            extracted_text=extracted_text,
            result=result,
            db=db,
            document_title=document_title,
            document_date=document_date,
            user_id=user_id,
        )
        logger.info("embedding_layer_complete", document_id=document_id, count=count)
        return count
    except Exception as e:
        logger.error("embedding_layer_failed", document_id=document_id, error=str(e))
        return 0
