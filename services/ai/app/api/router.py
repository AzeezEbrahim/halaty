from fastapi import APIRouter

from app.api.chat import router as chat_router
from app.api.extract import router as extract_router
from app.api.health import router as health_router
from app.api.test_dashboard import router as test_dashboard_router
from app.api.terminology import router as terminology_router

api_router = APIRouter()

api_router.include_router(health_router, tags=["health"])
api_router.include_router(extract_router, prefix="/extract", tags=["extraction"])
api_router.include_router(chat_router, prefix="/chat", tags=["chat"])
api_router.include_router(terminology_router, prefix="/terminology", tags=["terminology"])
api_router.include_router(test_dashboard_router, prefix="/sandbox", tags=["sandbox"])
