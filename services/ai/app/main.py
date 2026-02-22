import logging
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings

_NAME_TO_LEVEL = {
    "DEBUG": logging.DEBUG,
    "INFO": logging.INFO,
    "WARNING": logging.WARNING,
    "ERROR": logging.ERROR,
    "CRITICAL": logging.CRITICAL,
}

_PHI_KEYS = frozenset({
    "fact", "chunk_text", "extracted_text", "message", "content",
    "source_text", "raw_value_text", "summary",
})


def redact_phi(logger, method_name, event_dict):
    """Structlog processor that redacts PHI-sensitive fields."""
    for key in _PHI_KEYS:
        if key in event_dict:
            event_dict[key] = "[REDACTED]"
    return event_dict


structlog.configure(
    processors=[
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        redact_phi,
        structlog.dev.ConsoleRenderer()
        if settings.log_level == "DEBUG"
        else structlog.processors.JSONRenderer(),
    ],
    wrapper_class=structlog.make_filtering_bound_logger(
        _NAME_TO_LEVEL.get(settings.log_level.upper(), logging.INFO)
    ),
)

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("ai_service_starting")
    yield
    logger.info("ai_service_stopping")


_is_dev = (
    settings.log_level.upper() == "DEBUG"
    or "127.0.0.1" in settings.supabase_url
    or "host.docker.internal" in settings.supabase_url
)

app = FastAPI(
    title="Halaty AI Service",
    version="0.1.0",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url="/openapi.json" if _is_dev else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from pathlib import Path  # noqa: E402

from fastapi.staticfiles import StaticFiles  # noqa: E402

from app.api.router import api_router  # noqa: E402

app.include_router(api_router)

# Serve sandbox static files (CSS, JS)
_static_dir = Path(__file__).resolve().parent / "static"
if _static_dir.is_dir():
    app.mount("/sandbox/static", StaticFiles(directory=str(_static_dir)), name="sandbox-static")


if _is_dev:

    @app.get("/docs", include_in_schema=False)
    async def scalar_docs():
        from fastapi.responses import HTMLResponse

        return HTMLResponse(
            """
<!DOCTYPE html>
<html>
<head>
    <title>Halaty AI Service — API Reference</title>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
</head>
<body>
    <script id="api-reference" data-url="/openapi.json"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
</body>
</html>
"""
        )
