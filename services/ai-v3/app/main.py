import logging
import os
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# PaddleX env vars must be set before any paddle import
os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")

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


# Set stdlib logging level so third-party loggers (PaddleOCR, httpx, etc.) respect it
logging.basicConfig(level=_NAME_TO_LEVEL.get(settings.log_level.upper(), logging.INFO))

structlog.configure(
    processors=[
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        redact_phi,
        structlog.dev.ConsoleRenderer(),
    ],
    wrapper_class=structlog.make_filtering_bound_logger(
        _NAME_TO_LEVEL.get(settings.log_level.upper(), logging.INFO)
    ),
)

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("ai_service_v3_starting")
    # Warm up PaddleOCR so first request isn't slow
    if settings.ocr_engine in ("dual", "paddle_only"):
        try:
            from app.pipeline.layers.ocr import _get_paddle_ocr
            _get_paddle_ocr()
            logger.info("paddleocr_warmed_up")
        except Exception as e:
            logger.warning("paddleocr_warmup_failed", error=str(e))
    yield
    logger.info("ai_service_v3_stopping")


_is_dev = (
    settings.log_level.upper() == "DEBUG"
    or "127.0.0.1" in settings.supabase_url
    or "host.docker.internal" in settings.supabase_url
)

app = FastAPI(
    title="Halaty AI Service v3",
    version="3.0.0",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url="/openapi.json" if _is_dev else None,
)

_allow_all = "*" in settings.cors_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if _allow_all else settings.cors_origins,
    allow_credentials=not _allow_all,
    allow_methods=["*"],
    allow_headers=["*"],
)

from app.api.router import api_router  # noqa: E402

app.include_router(api_router)


if _is_dev:

    @app.get("/docs", include_in_schema=False)
    async def scalar_docs():
        from fastapi.responses import HTMLResponse

        return HTMLResponse(
            """
<!DOCTYPE html>
<html>
<head>
    <title>Halaty AI Service v3 — API Reference</title>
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
