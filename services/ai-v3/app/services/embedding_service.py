"""Three-level embedding generation for RAG.

Level 1: Raw text chunks (document-level)
Level 2: Canonical fact sentences (row-level)
Level 3: Full document transcript (transcript-level)

Optimized: single batch embedding API call for all texts.
"""

import structlog

from app.models.extraction import ExtractionResult
from app.services.llm_client import get_llm_client
from app.services.supabase_client import SupabaseClient

logger = structlog.get_logger()

CHUNK_SIZE = 512  # tokens (~2048 chars)
CHUNK_OVERLAP = 64  # tokens (~256 chars)
CHARS_PER_TOKEN = 4


def chunk_text(text: str, chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Split text into overlapping chunks."""
    char_size = chunk_size * CHARS_PER_TOKEN
    char_overlap = overlap * CHARS_PER_TOKEN

    if len(text) <= char_size:
        return [text] if text.strip() else []

    chunks = []
    start = 0
    while start < len(text):
        end = start + char_size
        chunk = text[start:end]
        if chunk.strip():
            chunks.append(chunk)
        start = end - char_overlap

    return chunks


def build_canonical_facts(result: ExtractionResult) -> list[tuple[str, dict]]:
    """Build structured fact sentences with metadata for row-level embeddings."""
    facts: list[tuple[str, dict]] = []

    for r in result.lab_results:
        name = r.canonical_name or r.test_name
        unit = r.canonical_unit or r.unit or ""
        value = r.normalized_value if r.normalized_value is not None else r.value
        status = "abnormal" if r.is_abnormal else "normal"
        ref = ""
        if r.reference_min is not None and r.reference_max is not None:
            ref = f" (normal range {r.reference_min}-{r.reference_max})"
        category_str = f", category: {r.category}" if r.category else ""
        text = f"{name}: {value} {unit}{ref}, status: {status}{category_str}"
        meta = {"entity_type": "lab_result"}
        if r.category:
            meta["category"] = r.category
        facts.append((text, meta))

    for v in result.vital_signs:
        unit = v.unit or ""
        text = f"{v.vital_type}: {v.value_primary} {unit}"
        facts.append((text, {"entity_type": "vital_sign"}))

    for m in result.medications:
        dosage = f" {m.dosage_amount}{m.dosage_unit}" if m.dosage_amount else ""
        freq = ""
        if m.frequency_count and m.frequency_unit:
            freq = f" {m.frequency_count}x/{m.frequency_unit}"
        text = f"Medication: {m.name}{dosage}{freq}"
        facts.append((text, {"entity_type": "medication"}))

    for d in result.diagnoses:
        date = f" diagnosed {d.diagnosis_date}" if d.diagnosis_date else ""
        text = f"Diagnosis: {d.name}{date}"
        facts.append((text, {"entity_type": "diagnosis"}))

    return facts


def build_transcript(text: str, result: ExtractionResult) -> str:
    """Build a transcript-level summary combining metadata + entity list."""
    parts = []

    if result.metadata.title:
        parts.append(f"Document: {result.metadata.title}")
    if result.metadata.document_type:
        parts.append(f"Type: {result.metadata.document_type}")
    if result.metadata.document_date:
        parts.append(f"Date: {result.metadata.document_date}")
    if result.metadata.hospital_name:
        parts.append(f"Hospital: {result.metadata.hospital_name}")

    if result.lab_results:
        lab_names = [r.canonical_name or r.test_name for r in result.lab_results]
        parts.append(f"Lab tests: {', '.join(lab_names)}")

    if result.medications:
        med_names = [m.name for m in result.medications]
        parts.append(f"Medications: {', '.join(med_names)}")

    if result.diagnoses:
        diag_names = [d.name for d in result.diagnoses]
        parts.append(f"Diagnoses: {', '.join(diag_names)}")

    if result.vital_signs:
        vital_types = [v.vital_type for v in result.vital_signs]
        parts.append(f"Vitals: {', '.join(vital_types)}")

    return "\n".join(parts)


async def generate_document_embeddings(
    document_id: str,
    profile_id: str,
    extracted_text: str,
    result: ExtractionResult,
    db: SupabaseClient,
    document_title: str | None = None,
    document_date: str | None = None,
    user_id: str | None = None,
) -> int:
    """Generate and store three-level embeddings for a document (batched)."""
    llm = get_llm_client()

    # ── Collect all texts upfront ────────────────────────────────────────
    chunks: list[str] = []
    if extracted_text:
        chunks = chunk_text(extracted_text)

    facts = build_canonical_facts(result)
    fact_texts = [text for text, _ in facts]

    transcript = build_transcript(extracted_text, result)

    all_texts = chunks + fact_texts
    if transcript:
        all_texts.append(transcript)

    if not all_texts:
        return 0

    # ── Single batch embedding call ──────────────────────────────────────
    try:
        all_embeddings = await llm.get_embeddings_batch(all_texts, user=user_id)
    except Exception as e:
        logger.error("batch_embedding_failed", error=str(e), count=len(all_texts))
        return 0

    if len(all_embeddings) != len(all_texts):
        logger.error(
            "embedding_count_mismatch",
            expected=len(all_texts),
            got=len(all_embeddings),
        )
        return 0

    # ── Assign embeddings back by index ──────────────────────────────────
    embeddings_to_insert = []
    idx = 0
    chunk_idx = 0

    # Level 1: Raw text chunks
    for chunk in chunks:
        embeddings_to_insert.append({
            "document_id": document_id,
            "profile_id": profile_id,
            "chunk_index": chunk_idx,
            "chunk_text": chunk[:2000],
            "embedding": all_embeddings[idx],
            "metadata": {
                "chunk_type": "raw_text",
                "document_type": result.metadata.document_type,
                "document_title": document_title,
                "document_date": document_date,
            },
        })
        idx += 1
        chunk_idx += 1

    # Level 2: Canonical facts
    for (fact_text, fact_meta) in facts:
        embeddings_to_insert.append({
            "document_id": document_id,
            "profile_id": profile_id,
            "chunk_index": chunk_idx,
            "chunk_text": fact_text,
            "embedding": all_embeddings[idx],
            "metadata": {
                "chunk_type": "canonical_fact",
                "document_type": result.metadata.document_type,
                "document_title": document_title,
                "document_date": document_date,
                **fact_meta,
            },
        })
        idx += 1
        chunk_idx += 1

    # Level 3: Transcript
    if transcript:
        embeddings_to_insert.append({
            "document_id": document_id,
            "profile_id": profile_id,
            "chunk_index": chunk_idx,
            "chunk_text": transcript[:2000],
            "embedding": all_embeddings[idx],
            "metadata": {
                "chunk_type": "transcript",
                "document_type": result.metadata.document_type,
                "document_title": document_title,
                "document_date": document_date,
            },
        })

    if embeddings_to_insert:
        await db.insert_embeddings(embeddings_to_insert)
        logger.info(
            "embeddings_generated",
            document_id=document_id,
            count=len(embeddings_to_insert),
        )

    return len(embeddings_to_insert)


# ── Voice Note Embeddings ────────────────────────────────────────────


async def generate_voice_note_embeddings(
    voice_note_id: str,
    profile_id: str,
    transcript: str,
    db: SupabaseClient,
    voice_note_title: str | None = None,
    user_id: str | None = None,
) -> int:
    """Generate and store embeddings for a voice note transcript."""
    if not transcript or not transcript.strip():
        return 0

    llm = get_llm_client()

    # Delete any existing embeddings for this voice note
    await db.delete_embeddings_by_metadata(profile_id, "voice_transcript", voice_note_id)

    # Chunk the transcript
    chunks = chunk_text(transcript)
    if not chunks:
        return 0

    # Batch embed
    try:
        all_embeddings = await llm.get_embeddings_batch(chunks, user=user_id)
    except Exception as e:
        logger.error("voice_note_embedding_failed", voice_note_id=voice_note_id, error=str(e))
        return 0

    if len(all_embeddings) != len(chunks):
        logger.error("voice_note_embedding_count_mismatch", expected=len(chunks), got=len(all_embeddings))
        return 0

    embeddings_to_insert = []
    for idx, (chunk, emb) in enumerate(zip(chunks, all_embeddings)):
        embeddings_to_insert.append({
            "document_id": None,
            "profile_id": profile_id,
            "chunk_index": idx,
            "chunk_text": chunk[:2000],
            "embedding": emb,
            "metadata": {
                "chunk_type": "voice_transcript",
                "source_id": voice_note_id,
                "voice_note_title": voice_note_title,
            },
        })

    if embeddings_to_insert:
        await db.insert_embeddings(embeddings_to_insert)
        logger.info("voice_note_embeddings_generated", voice_note_id=voice_note_id, count=len(embeddings_to_insert))

    return len(embeddings_to_insert)


# ── Standalone Health Data Embeddings ────────────────────────────────


async def generate_standalone_embeddings(
    profile_id: str,
    db: SupabaseClient,
    user_id: str | None = None,
) -> int:
    """Generate embeddings for standalone medications and profile health metadata.

    These are records not extracted from documents (user-added medications,
    profile allergies/conditions, etc.) that should be searchable via RAG.
    """
    llm = get_llm_client()

    # Delete existing standalone embeddings for this profile
    await db.delete_embeddings_by_metadata(profile_id, "standalone_medication")
    await db.delete_embeddings_by_metadata(profile_id, "profile_health")

    texts_and_meta: list[tuple[str, dict]] = []

    # ── Standalone medications (user-added, not from documents) ────────
    meds = await db.get_standalone_medications(profile_id)
    for med in meds:
        dosage = f" {med['dosage_amount']}{med['dosage_unit']}" if med.get("dosage_amount") else ""
        freq = ""
        if med.get("frequency_count") and med.get("frequency_unit"):
            freq = f" {med['frequency_count']}x/{med['frequency_unit']}"
        active = "active" if med.get("is_active") else "inactive"
        text = f"Medication: {med['name']}{dosage}{freq}, status: {active}"
        if med.get("prescribed_by"):
            text += f", prescribed by: {med['prescribed_by']}"
        if med.get("instructions"):
            text += f", instructions: {med['instructions']}"

        texts_and_meta.append((text, {
            "chunk_type": "standalone_medication",
            "source_id": med["id"],
            "entity_type": "medication",
        }))

    # ── Profile health metadata ───────────────────────────────────────
    profile = await db.get_profile_health_data(profile_id)
    if profile:
        parts = []
        name = profile.get("first_name", "")
        if profile.get("blood_type"):
            parts.append(f"Blood type: {profile['blood_type']}")
        if profile.get("allergies"):
            allergies = profile["allergies"]
            if isinstance(allergies, list) and allergies:
                parts.append(f"Allergies: {', '.join(allergies)}")
        if profile.get("chronic_conditions"):
            conditions = profile["chronic_conditions"]
            if isinstance(conditions, list) and conditions:
                parts.append(f"Chronic conditions: {', '.join(conditions)}")
        if profile.get("family_chronic_diseases"):
            family = profile["family_chronic_diseases"]
            if isinstance(family, list) and family:
                parts.append(f"Family medical history: {', '.join(family)}")
        if profile.get("is_smoker"):
            parts.append("Smoker: yes")
        if profile.get("is_nicotine_user"):
            parts.append("Nicotine user: yes")
        if profile.get("height_cm"):
            parts.append(f"Height: {profile['height_cm']} cm")
        if profile.get("weight_kg"):
            parts.append(f"Weight: {profile['weight_kg']} kg")
        if profile.get("important_notes"):
            parts.append(f"Important notes: {profile['important_notes']}")

        if parts:
            text = f"Health profile for {name}:\n" + "\n".join(parts)
            texts_and_meta.append((text, {
                "chunk_type": "profile_health",
                "entity_type": "profile",
            }))

    if not texts_and_meta:
        return 0

    # Batch embed
    all_texts = [t for t, _ in texts_and_meta]
    try:
        all_embeddings = await llm.get_embeddings_batch(all_texts, user=user_id)
    except Exception as e:
        logger.error("standalone_embedding_failed", profile_id=profile_id, error=str(e))
        return 0

    if len(all_embeddings) != len(all_texts):
        return 0

    embeddings_to_insert = []
    for idx, ((text, meta), emb) in enumerate(zip(texts_and_meta, all_embeddings)):
        embeddings_to_insert.append({
            "document_id": None,
            "profile_id": profile_id,
            "chunk_index": idx,
            "chunk_text": text[:2000],
            "embedding": emb,
            "metadata": meta,
        })

    if embeddings_to_insert:
        await db.insert_embeddings(embeddings_to_insert)
        logger.info("standalone_embeddings_generated", profile_id=profile_id, count=len(embeddings_to_insert))

    return len(embeddings_to_insert)
