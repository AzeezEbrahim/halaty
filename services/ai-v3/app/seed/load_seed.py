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
BATCH_SIZE = 50  # Embedding batch limit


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

    # Generate embeddings in batches
    names = [c["canonical_name"] for c in concepts]
    all_embeddings: list[list[float]] = []

    for i in range(0, len(names), BATCH_SIZE):
        batch = names[i : i + BATCH_SIZE]
        print(f"  Embedding batch {i // BATCH_SIZE + 1} ({len(batch)} concepts)...")
        embeddings = await _embed_batch(batch)
        all_embeddings.extend(embeddings)

    print(f"Generated {len(all_embeddings)} embeddings")

    # Upsert concepts
    inserted = 0
    skipped = 0

    for concept, embedding in zip(concepts, all_embeddings):
        row = {
            "user_id": None,  # Global concept
            "concept_type": concept["concept_type"],
            "canonical_name": concept["canonical_name"],
            "canonical_code": concept.get("canonical_code"),
            "code_system": concept.get("code_system"),
            "aliases": concept.get("aliases", []),
            "category": concept.get("category"),
            "canonical_unit": concept.get("canonical_unit"),
            "metadata": concept.get("metadata"),
            "embedding": embedding,
        }

        result = await db.insert_canonical_concept(row)
        if result:
            inserted += 1
        else:
            skipped += 1

    print(f"Done: {inserted} inserted, {skipped} skipped (already exist)")
    await db.close()


if __name__ == "__main__":
    do_reset = "--reset" in sys.argv
    asyncio.run(main(reset=do_reset))
