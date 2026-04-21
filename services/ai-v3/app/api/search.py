"""Search API endpoint — vector similarity search (no LLM generation)."""

import structlog
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.dependencies import verify_service_api_key
from app.services.llm_client import get_llm_client
from app.services.supabase_client import SupabaseClient, get_supabase_client

logger = structlog.get_logger()

router = APIRouter()


# -- Request / Response models ------------------------------------------------


class SearchRequest(BaseModel):
    """Vector search request."""

    query: str = Field(min_length=1, max_length=2000)
    profile_id: str
    threshold: float = Field(default=0.5, ge=0.0, le=1.0)
    count: int = Field(default=10, ge=1, le=50)


class SearchResult(BaseModel):
    """A single search result with document metadata."""

    document_id: str
    document_title: str = ""
    page: int | None = None
    similarity: float
    chunk_text: str
    chunk_type: str = ""
    metadata: dict = {}


# -- Endpoint -----------------------------------------------------------------


@router.post("/search", response_model=list[SearchResult])
async def search_embeddings(
    request: SearchRequest,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Embed query and search document embeddings by vector similarity."""
    llm = get_llm_client()
    try:
        query_embedding = await llm.get_embedding(request.query)
    except Exception as e:
        logger.error("search_embedding_failed", error=str(e))
        raise HTTPException(status_code=502, detail="Failed to generate query embedding")

    matches = await db.match_embeddings(
        query_embedding=query_embedding,
        profile_id=request.profile_id,
        threshold=request.threshold,
        count=request.count,
    )

    if not matches:
        return []

    # Enrich with document metadata — batch-fetch unique documents
    doc_ids = list({m["document_id"] for m in matches})
    doc_map: dict[str, dict] = {}
    for doc_id in doc_ids:
        doc = await db.get_document(doc_id)
        if doc:
            doc_map[doc_id] = doc

    results: list[SearchResult] = []
    for m in matches:
        doc = doc_map.get(m["document_id"], {})
        meta = m.get("metadata") or {}
        results.append(
            SearchResult(
                document_id=m["document_id"],
                document_title=doc.get("title", ""),
                page=meta.get("page"),
                similarity=m["similarity"],
                chunk_text=m.get("chunk_text", ""),
                chunk_type=meta.get("chunk_type", ""),
                metadata=meta,
            )
        )

    return results
