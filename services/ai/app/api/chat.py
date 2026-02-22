"""Chat API endpoints."""

import structlog
from fastapi import APIRouter, Depends, HTTPException

from app.dependencies import AuthenticatedUser, verify_user_jwt
from app.models.chat import ChatRequest, ChatResponse, ConversationSummary, MessageResponse
from app.services.chat_service import chat_with_records
from app.services.supabase_client import SupabaseClient, get_supabase_client

logger = structlog.get_logger()

router = APIRouter()


@router.post("", response_model=ChatResponse)
async def send_chat_message(
    request: ChatRequest,
    user: AuthenticatedUser = Depends(verify_user_jwt),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Send a chat message and get RAG response.

    Auth: User's Supabase JWT (forwarded from Next.js client).
    """
    # Verify the authenticated user owns the requested profile
    if not await db.verify_profile_ownership(user.user_id, request.profile_id):
        raise HTTPException(status_code=403, detail="Access denied: profile does not belong to user")

    try:
        response = await chat_with_records(
            user_id=user.user_id,
            profile_id=request.profile_id,
            message=request.message,
            conversation_id=request.conversation_id,
            db=db,
            llm_provider=request.llm_provider,
            context_references=[r.model_dump() for r in request.context_references] if request.context_references else None,
            attachment_paths=request.attachment_paths if request.attachment_paths else None,
        )
        return response
    except PermissionError:
        raise HTTPException(status_code=403, detail="Access denied")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/conversations", response_model=list[ConversationSummary])
async def list_conversations(
    profile_id: str,
    user: AuthenticatedUser = Depends(verify_user_jwt),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """List conversations for a profile."""
    if not await db.verify_profile_ownership(user.user_id, profile_id):
        raise HTTPException(status_code=403, detail="Access denied: profile does not belong to user")

    conversations = await db.get_conversations(profile_id, user.user_id)
    return [
        ConversationSummary(
            id=c["id"],
            title=c.get("title", ""),
            created_at=c["created_at"],
            updated_at=c.get("updated_at", c["created_at"]),
        )
        for c in conversations
    ]


@router.get("/conversations/{conversation_id}/messages", response_model=list[MessageResponse])
async def get_conversation_messages(
    conversation_id: str,
    user: AuthenticatedUser = Depends(verify_user_jwt),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Get messages for a conversation."""
    conv = await db.get_conversation(conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if conv["user_id"] != user.user_id:
        raise HTTPException(status_code=403, detail="Access denied")

    messages = await db.get_messages(conversation_id)
    return [
        MessageResponse(
            id=m["id"],
            role=m["role"],
            content=m["content"],
            sources=m.get("sources") or [],
            created_at=m["created_at"],
        )
        for m in messages
    ]
