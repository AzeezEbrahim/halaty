from fastapi import APIRouter

from app.api.chat import router as chat_router
from app.api.documents import router as documents_router
from app.api.health import router as health_router
from app.api.search import router as search_router
from app.api.voice_notes import router as voice_notes_router

api_router = APIRouter()

api_router.include_router(health_router, tags=["health"])
api_router.include_router(documents_router, prefix="/documents", tags=["documents"])
api_router.include_router(chat_router, prefix="/chat", tags=["chat"])
api_router.include_router(search_router, prefix="/chat", tags=["chat"])
api_router.include_router(voice_notes_router, prefix="/voice-notes", tags=["voice-notes"])
