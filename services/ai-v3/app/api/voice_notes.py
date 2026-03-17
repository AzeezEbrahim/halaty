"""Voice notes API — transcription and embedding endpoints."""

import structlog
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.dependencies import verify_service_api_key
from app.services.embedding_service import generate_voice_note_embeddings, generate_standalone_embeddings
from app.services.llm_client import get_llm_client
from app.services.supabase_client import SupabaseClient, get_supabase_client

logger = structlog.get_logger()

router = APIRouter()


# -- Request / Response models ------------------------------------------------


class TranscribeRequest(BaseModel):
    voice_note_id: str


class TranscribeResponse(BaseModel):
    voice_note_id: str
    transcript: str
    duration_seconds: int | None = None
    embedding_count: int = 0


class EmbedStandaloneRequest(BaseModel):
    profile_id: str


class EmbedStandaloneResponse(BaseModel):
    profile_id: str
    embedding_count: int = 0


# -- Endpoints ----------------------------------------------------------------


@router.post("/transcribe", response_model=TranscribeResponse)
async def transcribe_voice_note(
    request: TranscribeRequest,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Transcribe a voice note and generate embeddings for the transcript."""
    llm = get_llm_client()

    # Fetch voice note metadata
    note = await db.get_voice_note(request.voice_note_id)
    if not note:
        raise HTTPException(status_code=404, detail="Voice note not found")

    # Check if already transcribed
    if note.get("transcript") and note.get("transcription_status") == "completed":
        return TranscribeResponse(
            voice_note_id=request.voice_note_id,
            transcript=note["transcript"],
            duration_seconds=note.get("duration_seconds"),
            embedding_count=0,
        )

    # Mark as processing
    await db.update_voice_note(request.voice_note_id, {"transcription_status": "processing"})

    try:
        # Download audio from storage
        storage_path = note["file_path"]
        audio_bytes = await db.download_file("voice-notes", storage_path)
        mime_type = note.get("mime_type", "audio/webm")

        logger.info(
            "transcribing_voice_note",
            voice_note_id=request.voice_note_id,
            size=len(audio_bytes),
            mime_type=mime_type,
        )

        # Transcribe via Gemini audio understanding
        transcript = await llm.transcribe_audio(
            audio_bytes=audio_bytes,
            mime_type=mime_type,
        )

        if not transcript or not transcript.strip():
            await db.update_voice_note(request.voice_note_id, {
                "transcription_status": "failed",
            })
            raise HTTPException(status_code=422, detail="Transcription produced no text")

        # Save transcript
        await db.update_voice_note(request.voice_note_id, {
            "transcript": transcript.strip(),
            "transcription_status": "completed",
        })

        # Generate embeddings for the transcript
        profile_id = note["profile_id"]
        user_id = note.get("created_by_user_id")
        embed_count = await generate_voice_note_embeddings(
            voice_note_id=request.voice_note_id,
            profile_id=profile_id,
            transcript=transcript.strip(),
            db=db,
            voice_note_title=note.get("title"),
            user_id=user_id,
        )

        logger.info(
            "voice_note_transcribed",
            voice_note_id=request.voice_note_id,
            transcript_length=len(transcript),
            embedding_count=embed_count,
        )

        return TranscribeResponse(
            voice_note_id=request.voice_note_id,
            transcript=transcript.strip(),
            duration_seconds=note.get("duration_seconds"),
            embedding_count=embed_count,
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error("transcription_failed", voice_note_id=request.voice_note_id, error=str(e))
        await db.update_voice_note(request.voice_note_id, {
            "transcription_status": "failed",
        })
        raise HTTPException(status_code=500, detail=f"Transcription failed: {str(e)}")


@router.post("/embed-standalone", response_model=EmbedStandaloneResponse)
async def embed_standalone_data(
    request: EmbedStandaloneRequest,
    _api_key: str = Depends(verify_service_api_key),
    db: SupabaseClient = Depends(get_supabase_client),
):
    """Generate embeddings for standalone health data (user-added medications, profile metadata)."""
    try:
        count = await generate_standalone_embeddings(
            profile_id=request.profile_id,
            db=db,
        )
        return EmbedStandaloneResponse(
            profile_id=request.profile_id,
            embedding_count=count,
        )
    except Exception as e:
        logger.error("standalone_embedding_failed", profile_id=request.profile_id, error=str(e))
        raise HTTPException(status_code=500, detail=f"Embedding failed: {str(e)}")
