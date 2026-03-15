"""Load canonical_seed.json into canonical_concepts table.

Usage:
    python -m app.seed.load_seed          # Upsert seed concepts (skip existing)
    python -m app.seed.load_seed --reset  # Delete all global concepts first, then insert
"""

import asyncio
import json
import sys
from pathlib import Path

from app.services.supabase_client import get_supabase_client

SEED_FILE = Path(__file__).parent / "canonical_seed.json"
EMBED_BATCH_SIZE = 50   # Max texts per embedding API call
EMBED_CONCURRENCY = 5   # Parallel embedding requests
INSERT_BATCH_SIZE = 200  # Rows per bulk insert


async def _embed_batch(texts: list[str]) -> list[list[float]]:
    """Generate embeddings for a batch of texts via LiteLLM proxy."""
    from app.services.llm_client import get_llm_client

    return await get_llm_client().get_embeddings_batch(texts)


async def main(reset: bool = False) -> None:
    db = get_supabase_client()

    # Load seed data
    with open(SEED_FILE) as f:
        concepts = json.load(f)

    print(f"Loaded {len(concepts)} concepts from {SEED_FILE.name}")

    if reset:
        print("Deleting ALL canonical concepts (global + per-user)...")
        # Delete per-user concepts first, then global
        resp_user = await db._client.delete(
            "/canonical_concepts",
            params={"user_id": "not.is.null"},
        )
        print(f"  Delete per-user response: {resp_user.status_code}")
        resp_global = await db._client.delete(
            "/canonical_concepts",
            params={"user_id": "is.null"},
        )
        print(f"  Delete global response: {resp_global.status_code}")

    # Generate embeddings — concurrent batches
    names = [c["canonical_name"] for c in concepts]
    all_embeddings: list[list[float]] = [[] for _ in names]
    semaphore = asyncio.Semaphore(EMBED_CONCURRENCY)

    async def _embed_with_index(batch_idx: int, batch: list[str], start: int) -> None:
        async with semaphore:
            print(f"  Embedding batch {batch_idx + 1} ({len(batch)} concepts)...")
            embeddings = await _embed_batch(batch)
            for j, emb in enumerate(embeddings):
                all_embeddings[start + j] = emb

    tasks = []
    for i in range(0, len(names), EMBED_BATCH_SIZE):
        batch = names[i : i + EMBED_BATCH_SIZE]
        tasks.append(_embed_with_index(i // EMBED_BATCH_SIZE, batch, i))

    await asyncio.gather(*tasks)
    print(f"Generated {len(all_embeddings)} embeddings")

    # Bulk insert via PostgREST
    rows = []
    for concept, embedding in zip(concepts, all_embeddings):
        emb_str = "[" + ",".join(str(v) for v in embedding) + "]"
        rows.append({
            "user_id": None,
            "concept_type": concept["concept_type"],
            "canonical_name": concept["canonical_name"],
            "canonical_code": concept.get("canonical_code"),
            "code_system": concept.get("code_system"),
            "aliases": concept.get("aliases", []),
            "category": concept.get("category"),
            "canonical_unit": concept.get("canonical_unit"),
            "metadata": concept.get("metadata"),
            "embedding": emb_str,
        })

    inserted = 0
    for i in range(0, len(rows), INSERT_BATCH_SIZE):
        batch = rows[i : i + INSERT_BATCH_SIZE]
        resp = await db._client.post(
            "/canonical_concepts",
            json=batch,
            headers={**db._headers, "Prefer": "return=representation,resolution=ignore-duplicates"},
        )
        if resp.status_code in (200, 201):
            result = resp.json()
            inserted += len(result)
        else:
            print(f"  Insert batch failed: {resp.status_code} {resp.text[:300]}")

    skipped = len(concepts) - inserted
    print(f"Done: {inserted} inserted, {skipped} skipped (already exist)")
    await db.close()


if __name__ == "__main__":
    do_reset = "--reset" in sys.argv
    asyncio.run(main(reset=do_reset))
