"""One-time re-embedding script.

Run after changing the embedding model to regenerate all embeddings.

Usage:
    cd services/ai-v3
    python -m app.scripts.reembed_all

This script:
1. Fetches all documents with extracted_text
2. Deletes existing embeddings for each document
3. Re-runs the embedding layer (Layer 6) for each
4. Also generates standalone embeddings for all profiles
"""

import asyncio
import logging
import os

os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")

import structlog

from app.config import settings

logging.basicConfig(level=logging.INFO)
structlog.configure(
    processors=[
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.dev.ConsoleRenderer(),
    ],
    wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
)

logger = structlog.get_logger()


async def reembed_all() -> None:
    from app.services.supabase_client import get_supabase_client
    from app.services.embedding_service import (
        generate_standalone_embeddings,
        generate_voice_note_embeddings,
    )
    from app.pipeline.layers.embedding import run_embedding
    from app.pipeline.runner import _reconstruct_extraction_from_db

    db = get_supabase_client()

    # 1. Fetch all documents with extracted text
    logger.info("fetching_documents")
    resp = await db._client.get(
        "/documents",
        params={
            "select": "id,profile_id,title,document_date,extracted_text",
            "processing_status": "eq.completed",
            "order": "created_at.asc",
        },
    )
    documents = resp.json() if resp.status_code == 200 else []
    logger.info("found_documents", count=len(documents))

    # 2. Re-embed each document
    success = 0
    failed = 0
    for i, doc in enumerate(documents):
        doc_id = doc["id"]
        profile_id = doc["profile_id"]
        extracted_text = doc.get("extracted_text") or ""

        logger.info("reembedding_document", index=i + 1, total=len(documents), document_id=doc_id)

        try:
            # Delete existing embeddings for this document
            await db._client.delete(
                "/document_embeddings",
                params={"document_id": f"eq.{doc_id}"},
            )

            # Reconstruct extraction result from DB
            result = await _reconstruct_extraction_from_db(doc_id, db)
            if not result:
                logger.warning("no_extraction_result", document_id=doc_id)
                failed += 1
                continue

            count = await run_embedding(
                document_id=doc_id,
                profile_id=profile_id,
                extracted_text=extracted_text,
                result=result,
                db=db,
                document_title=doc.get("title"),
                document_date=doc.get("document_date"),
            )
            logger.info("reembedded_document", document_id=doc_id, count=count)
            success += 1
        except Exception as e:
            logger.error("reembed_failed", document_id=doc_id, error=str(e))
            failed += 1

    # 3. Re-embed voice note transcripts
    logger.info("reembedding_voice_notes")
    vn_resp = await db._client.get(
        "/voice_notes",
        params={
            "select": "id,profile_id,title,transcript,created_by_user_id",
            "transcription_status": "eq.completed",
            "transcript": "not.is.null",
        },
    )
    voice_notes = vn_resp.json() if vn_resp.status_code == 200 else []
    for vn in voice_notes:
        try:
            await generate_voice_note_embeddings(
                voice_note_id=vn["id"],
                profile_id=vn["profile_id"],
                transcript=vn["transcript"],
                db=db,
                voice_note_title=vn.get("title"),
                user_id=vn.get("created_by_user_id"),
            )
        except Exception as e:
            logger.error("voice_note_reembed_failed", voice_note_id=vn["id"], error=str(e))

    # 4. Re-embed standalone data for all profiles
    logger.info("reembedding_standalone_data")
    profile_resp = await db._client.get(
        "/profiles",
        params={"select": "id"},
    )
    profiles = profile_resp.json() if profile_resp.status_code == 200 else []
    for p in profiles:
        try:
            await generate_standalone_embeddings(profile_id=p["id"], db=db)
        except Exception as e:
            logger.error("standalone_reembed_failed", profile_id=p["id"], error=str(e))

    logger.info(
        "reembedding_complete",
        documents_success=success,
        documents_failed=failed,
        voice_notes=len(voice_notes),
        profiles=len(profiles),
    )


if __name__ == "__main__":
    asyncio.run(reembed_all())
