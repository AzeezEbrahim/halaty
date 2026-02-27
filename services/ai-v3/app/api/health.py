import httpx
import structlog
from fastapi import APIRouter

from app.config import settings

logger = structlog.get_logger()

router = APIRouter()


@router.get("/health")
async def health_check():
    status = {"status": "ok", "service": "halaty-ai-v3"}
    checks = {}

    # Check Ollama (if enabled)
    if settings.ollama_enabled:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{settings.ollama_base_url.replace('/v1', '')}/api/tags")
                checks["ollama"] = "ok" if resp.status_code == 200 else "error"
        except Exception:
            checks["ollama"] = "unavailable"

    # Check Supabase
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                f"{settings.supabase_url}/rest/v1/",
                headers={
                    "apikey": settings.supabase_service_role_key,
                    "Authorization": f"Bearer {settings.supabase_service_role_key}",
                },
            )
            checks["supabase"] = "ok" if resp.status_code == 200 else "error"
    except Exception:
        checks["supabase"] = "unavailable"

    # Check Gemini
    if settings.gemini_api_key:
        checks["gemini"] = "configured"
    else:
        checks["gemini"] = "not_configured"

    status["checks"] = checks
    if any(v in ("error", "unavailable") for v in checks.values()):
        status["status"] = "degraded"

    return status
