"""RAG chat service — embed query -> vector search -> LLM response with citations."""

import structlog

from app.config import settings
from app.models.chat import ChatResponse, ChatSource
from app.prompts.chat import build_chat_messages
from app.services.llm_client import get_llm_client
from app.services.supabase_client import SupabaseClient

logger = structlog.get_logger()


async def chat_with_records(
    user_id: str,
    profile_id: str,
    message: str,
    conversation_id: str | None,
    db: SupabaseClient,
    llm_provider: str | None = None,
    context_references: list[dict] | None = None,
) -> ChatResponse:
    """Process a chat message with RAG over health records."""
    llm = get_llm_client()

    # 1. Get or create conversation
    if conversation_id:
        conv = await db.get_conversation(conversation_id)
        if not conv:
            raise ValueError("Conversation not found")
        if conv["user_id"] != user_id:
            raise PermissionError("Conversation does not belong to user")
    else:
        conv = await db.create_conversation(
            user_id=user_id,
            profile_id=profile_id,
            title=message[:100],
        )
        conversation_id = conv["id"]

    # 2. Save user message
    await db.insert_message({
        "conversation_id": conversation_id,
        "role": "user",
        "content": message,
    })

    # 3. Embed query and search
    query_embedding = await llm.get_embedding(message, user=user_id)
    matches = await db.match_embeddings(
        query_embedding=query_embedding,
        profile_id=profile_id,
        threshold=0.5,
        count=10,
    )

    # 4. Build context chunks
    context_chunks = []
    sources = []
    for match in matches:
        context_chunks.append({
            "chunk_text": match.get("chunk_text", ""),
            "metadata": match.get("metadata", {}),
        })
        sources.append(
            ChatSource(
                document_id=match.get("document_id", ""),
                document_title=match.get("metadata", {}).get("document_title", ""),
                page=match.get("metadata", {}).get("page"),
                relevance_score=match.get("similarity", 0.0),
                excerpt=match.get("chunk_text", "")[:200],
            )
        )

    # 4b. Prepend explicit context references (from @ mentions)
    if context_references:
        for ref in context_references:
            try:
                record_text = await db.fetch_record_text(ref["type"], ref["id"], profile_id)
                if record_text:
                    context_chunks.insert(0, {
                        "chunk_text": f"[Referenced {ref['type']}: {ref.get('title', '')}]\n{record_text}",
                        "metadata": {"source": "explicit_reference", "type": ref["type"], "id": ref["id"]},
                    })
            except Exception as e:
                logger.warning("context_reference_fetch_failed", ref_type=ref["type"], ref_id=ref["id"], error=str(e))

    # 5. Get conversation history
    history = await db.get_messages(conversation_id, limit=20)

    # 6. Deduct credits BEFORE calling LLM (prevents free usage on transient failures)
    credits_remaining = None
    await db.deduct_credits(
        user_id=user_id,
        credits=settings.ai_credits_per_chat,
        operation="chat",
        reference_type="conversation",
        reference_id=conversation_id,
    )

    # 7. Build prompt and call LLM
    messages = build_chat_messages(
        user_message=message,
        context_chunks=context_chunks,
        conversation_history=history,
    )

    try:
        response_text = await llm.chat_completion(
            messages=messages,
            provider=llm_provider,
            max_tokens=2000,
            temperature=0.3,
            user=user_id,
        )
    except Exception:
        # Refund credits on LLM failure
        try:
            await db.refund_credits(
                user_id=user_id,
                credits=settings.ai_credits_per_chat,
                operation="chat",
                reference_type="conversation",
                reference_id=conversation_id,
            )
        except Exception as refund_err:
            logger.error("chat_credit_refund_failed", user_id=user_id, error=str(refund_err))
        raise

    # 8. Save assistant message
    await db.insert_message({
        "conversation_id": conversation_id,
        "role": "assistant",
        "content": response_text,
        "sources": [s.model_dump() for s in sources],
        "llm_provider": llm_provider or "default",
    })

    # 9. Update conversation
    await db.update_conversation(conversation_id, {
        "updated_at": "now()",
    })

    return ChatResponse(
        conversation_id=conversation_id,
        response=response_text,
        sources=sources,
        credits_remaining=credits_remaining,
    )
