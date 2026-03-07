"""Worker process — polls processing_jobs via PG LISTEN/NOTIFY.

Run as: python -m app.worker

Full pipeline runs are orchestrated by Prefect (flow + tasks with retries).
Single-layer reruns (sandbox/debug) bypass Prefect and run directly.
"""

import asyncio
import logging
import os
import signal

import asyncpg
import structlog

# PaddleX env vars must be set before any paddle import
os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")

from app.config import settings

# Configure Prefect to point at the self-hosted server
# Must be set before importing prefect
os.environ.setdefault("PREFECT_API_URL", settings.prefect_api_url)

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

_shutdown = False

# Semaphore bounds concurrent pipeline runs (initialized in run_worker).
# Prevents GPU OOM and API rate limit exhaustion.
_job_semaphore: asyncio.Semaphore | None = None


async def _run_with_semaphore(job_id: str) -> None:
    """Gate a job through the concurrency semaphore."""
    assert _job_semaphore is not None
    async with _job_semaphore:
        await process_job(job_id)


async def process_job(job_id: str) -> None:
    """Process a single extraction job.

    Full pipeline runs go through the Prefect-orchestrated flow (retries,
    observability, per-layer task tracking). Single-layer reruns bypass
    Prefect and run directly for simplicity.
    """
    from app.pipeline.orchestrator import extraction_pipeline_flow
    from app.pipeline.runner import run_single_layer
    from app.services.supabase_client import get_supabase_client

    db = get_supabase_client()

    # Atomically claim job (prevents race conditions with other workers)
    job = await db.claim_processing_job(job_id)
    if not job:
        logger.info("job_already_claimed", job_id=job_id)
        return

    document_id = job.get("document_id")
    if not document_id:
        logger.warning("job_missing_document_id", job_id=job_id)
        return

    # Check for rerun-from-layer hint stored in the job result
    start_from_layer = None
    job_result = job.get("result")
    if isinstance(job_result, dict):
        start_from_layer = job_result.get("start_from_layer")

    logger.info("job_processing_start", job_id=job_id, document_id=document_id,
                **({"start_from": start_from_layer} if start_from_layer else {}))

    try:
        if start_from_layer:
            # Single-layer rerun (debug/sandbox) — bypass Prefect
            await run_single_layer(
                document_id=document_id,
                layer_name=start_from_layer,
                db=db,
                job_id=job_id,
            )
        else:
            # Full pipeline — orchestrated by Prefect
            await extraction_pipeline_flow(
                document_id=document_id,
                db=db,
                job_id=job_id,
            )
        logger.info("job_processing_complete", job_id=job_id)
    except Exception as e:
        logger.error("job_processing_failed", job_id=job_id, error=str(e))


async def poll_pending_jobs(conn: asyncpg.Connection) -> None:
    """Poll for pending jobs as fallback (in case NOTIFY was missed).

    Runs up to worker_max_concurrent_jobs in parallel via semaphore.
    """
    rows = await conn.fetch(
        "SELECT id FROM processing_jobs WHERE status = 'pending' AND job_type = 'ocr' ORDER BY created_at ASC LIMIT 5",
    )

    if not rows:
        return

    tasks = []
    for row in rows:
        job_id = str(row["id"])
        logger.info("poll_found_pending_job", job_id=job_id)
        tasks.append(_run_with_semaphore(job_id))

    await asyncio.gather(*tasks)


async def run_worker() -> None:
    """Main worker loop with auto-reconnection."""
    global _shutdown, _job_semaphore

    _job_semaphore = asyncio.Semaphore(settings.worker_max_concurrent_jobs)
    logger.info("worker_starting", max_concurrent_jobs=settings.worker_max_concurrent_jobs)

    # Warm up PaddleOCR so first job isn't slow
    if settings.ocr_engine in ("dual", "paddle_only"):
        try:
            from app.pipeline.layers.ocr import _get_paddle_ocr
            _get_paddle_ocr()
            logger.info("paddleocr_warmed_up")
        except Exception as e:
            logger.warning("paddleocr_warmup_failed", error=str(e))

    backoff = 1
    while not _shutdown:
        try:
            conn = await asyncpg.connect(settings.pg_dsn)
            backoff = 1  # Reset on successful connection
            await conn.add_listener("new_extraction_job", _on_notification)
            logger.info("worker_listening", channel="new_extraction_job")

            try:
                while not _shutdown:
                    try:
                        await poll_pending_jobs(conn)
                    except (
                        asyncpg.InterfaceError,
                        asyncpg.ConnectionDoesNotExistError,
                        OSError,
                    ):
                        logger.warning("poll_connection_broken")
                        break  # Break to outer loop for reconnection
                    except Exception as e:
                        logger.error("poll_error", error=str(e))
                    await asyncio.sleep(settings.worker_poll_interval_seconds)
            finally:
                try:
                    await conn.remove_listener("new_extraction_job", _on_notification)
                    await conn.close()
                except Exception:
                    pass  # Connection already closed
        except (asyncpg.ConnectionDoesNotExistError, OSError, Exception) as e:
            if _shutdown:
                break
            logger.warning("worker_connection_lost", error=str(e), retry_in=backoff)
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 60)

    logger.info("worker_stopped")


def _on_notification(conn, pid, channel, payload):
    """Handle PG NOTIFY callback — gated through semaphore."""
    logger.info("notification_received", channel=channel, job_id=payload)
    asyncio.ensure_future(_run_with_semaphore(payload))


def _handle_signal(sig, frame):
    global _shutdown
    logger.info("shutdown_signal_received", signal=sig)
    _shutdown = True


if __name__ == "__main__":
    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)
    asyncio.run(run_worker())
