"""Three-level embedding generation for RAG.

Level 1: Raw text chunks (document-level)
Level 2: Canonical fact sentences (row-level)
Level 3: Full document transcript (transcript-level)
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
        secondary = f"/{v.value_secondary}" if v.value_secondary else ""
        unit = v.unit or ""
        text = f"{v.vital_type}: {v.value_primary}{secondary} {unit}"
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
) -> int:
    """Generate and store three-level embeddings for a document."""
    llm = get_llm_client()
    embeddings_to_insert = []
    chunk_idx = 0

    # Level 1: Raw text chunk embeddings (document-level)
    if extracted_text:
        chunks = chunk_text(extracted_text)
        for chunk in chunks:
            try:
                embedding = await llm.get_embedding(chunk)
                embeddings_to_insert.append({
                    "document_id": document_id,
                    "profile_id": profile_id,
                    "chunk_index": chunk_idx,
                    "chunk_text": chunk[:2000],
                    "embedding": embedding,
                    "metadata": {
                        "chunk_type": "raw_text",
                        "document_type": result.metadata.document_type,
                        "document_title": document_title,
                        "document_date": document_date,
                    },
                })
                chunk_idx += 1
            except Exception as e:
                logger.warning("embedding_failed", chunk_idx=chunk_idx, error=str(e))

    # Level 2: Canonical fact embeddings (row-level)
    facts = build_canonical_facts(result)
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
                    "document_type": result.metadata.document_type,
                    "document_title": document_title,
                    "document_date": document_date,
                    **fact_meta,
                },
            })
            chunk_idx += 1
        except Exception as e:
            logger.warning("fact_embedding_failed", chunk_idx=chunk_idx, error=str(e))

    # Level 3: Transcript embedding (whole-document summary)
    transcript = build_transcript(extracted_text, result)
    if transcript:
        try:
            embedding = await llm.get_embedding(transcript)
            embeddings_to_insert.append({
                "document_id": document_id,
                "profile_id": profile_id,
                "chunk_index": chunk_idx,
                "chunk_text": transcript[:2000],
                "embedding": embedding,
                "metadata": {
                    "chunk_type": "transcript",
                    "document_type": result.metadata.document_type,
                    "document_title": document_title,
                    "document_date": document_date,
                },
            })
            chunk_idx += 1
        except Exception as e:
            logger.warning("transcript_embedding_failed", error=str(e))

    if embeddings_to_insert:
        await db.insert_embeddings(embeddings_to_insert)
        logger.info(
            "embeddings_generated",
            document_id=document_id,
            count=len(embeddings_to_insert),
        )

    return len(embeddings_to_insert)
