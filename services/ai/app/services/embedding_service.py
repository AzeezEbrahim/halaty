"""Text chunking + embedding generation for RAG."""

import structlog

from app.models.health_data import HealthDataExtraction
from app.services.llm_client import get_llm_client
from app.services.supabase_client import SupabaseClient

logger = structlog.get_logger()

CHUNK_SIZE = 512  # tokens (~2048 chars)
CHUNK_OVERLAP = 64  # tokens (~256 chars)
CHARS_PER_TOKEN = 4  # rough estimate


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


def build_canonical_facts(extraction: HealthDataExtraction) -> list[tuple[str, dict]]:
    """Build structured fact sentences with metadata for canonical fact embeddings."""
    facts: list[tuple[str, dict]] = []

    for r in extraction.lab_results:
        name = r.canonical_name or r.test_name
        unit = r.canonical_unit or r.unit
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

    for v in extraction.vital_signs:
        secondary = f"/{v.value_secondary}" if v.value_secondary else ""
        text = f"{v.vital_type}: {v.value_primary}{secondary} {v.unit}"
        facts.append((text, {"entity_type": "vital_sign"}))

    for m in extraction.medications:
        dosage = f" {m.dosage_amount}{m.dosage_unit}" if m.dosage_amount else ""
        freq = f" {m.frequency}" if m.frequency else ""
        text = f"Medication: {m.name}{dosage}{freq}"
        facts.append((text, {"entity_type": "medication"}))

    for d in extraction.diagnoses:
        date = f" diagnosed {d.date}" if d.date else ""
        text = f"Diagnosis: {d.name}{date}"
        facts.append((text, {"entity_type": "diagnosis"}))

    # New entity types (Pipeline v2.1)
    if extraction.patient_info:
        pi = extraction.patient_info
        parts = []
        if pi.name:
            parts.append(f"name: {pi.name}")
        if pi.age:
            parts.append(f"age: {pi.age}")
        if pi.gender:
            parts.append(f"gender: {pi.gender}")
        if pi.date_of_birth:
            parts.append(f"DOB: {pi.date_of_birth}")
        if pi.mrn:
            parts.append(f"MRN: {pi.mrn}")
        if parts:
            text = f"Patient: {', '.join(parts)}"
            facts.append((text, {"entity_type": "patient_info"}))

    for a in extraction.allergies:
        reaction = f", reaction: {a.reaction}" if a.reaction else ""
        severity = f", severity: {a.severity}" if a.severity else ""
        text = f"Allergy: {a.substance}{reaction}{severity}"
        facts.append((text, {"entity_type": "allergy"}))

    for p in extraction.procedures:
        date = f" on {p.date}" if p.date else ""
        provider = f" by {p.provider}" if p.provider else ""
        text = f"Procedure: {p.name}{date}{provider}"
        facts.append((text, {"entity_type": "procedure"}))

    for n in extraction.clinical_notes:
        # Truncate long notes for embedding
        content = n.content[:500] if n.content else ""
        text = f"Clinical Note ({n.note_type}): {content}"
        facts.append((text, {"entity_type": "clinical_note", "note_type": n.note_type}))

    return facts


async def generate_document_embeddings(
    document_id: str,
    profile_id: str,
    extraction: HealthDataExtraction,
    db: SupabaseClient,
    document_title: str | None = None,
    document_date: str | None = None,
) -> None:
    """Generate and store embeddings for a document."""
    llm = get_llm_client()
    embeddings_to_insert = []
    chunk_idx = 0

    # 1. Raw text chunk embeddings
    if extraction.extracted_text:
        chunks = chunk_text(extraction.extracted_text)
        for chunk in chunks:
            try:
                embedding = await llm.get_embedding(chunk)
                embeddings_to_insert.append({
                    "document_id": document_id,
                    "profile_id": profile_id,
                    "chunk_index": chunk_idx,
                    "chunk_text": chunk[:2000],  # Truncate for storage
                    "embedding": embedding,
                    "metadata": {
                        "chunk_type": "raw_text",
                        "document_type": extraction.document_type,
                        "document_title": document_title,
                        "document_date": document_date,
                    },
                })
                chunk_idx += 1
            except Exception as e:
                logger.warning("embedding_failed", chunk_idx=chunk_idx, error=str(e))

    # 2. Canonical fact embeddings
    facts = build_canonical_facts(extraction)
    for fact_text, fact_meta in facts:
        try:
            embedding = await llm.get_embedding(fact_text)
            embeddings_to_insert.append({
                "document_id": document_id,
                "profile_id": profile_id,
                "chunk_index": chunk_idx,
                "chunk_text": fact_text,
                "embedding": embedding,
                "metadata": {
                    "chunk_type": "canonical_fact",
                    "document_type": extraction.document_type,
                    "document_title": document_title,
                    "document_date": document_date,
                    **fact_meta,
                },
            })
            chunk_idx += 1
        except Exception as e:
            logger.warning("fact_embedding_failed", chunk_idx=chunk_idx, error=str(e))

    # Store in batch
    if embeddings_to_insert:
        await db.insert_embeddings(embeddings_to_insert)
        logger.info(
            "embeddings_generated",
            document_id=document_id,
            count=len(embeddings_to_insert),
        )
