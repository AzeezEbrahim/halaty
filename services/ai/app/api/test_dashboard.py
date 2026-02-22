"""Pipeline v2.1 sandbox dashboard.

Serves static HTML/CSS/JS from app/static/ and exposes endpoints that let you
test each extraction layer independently — without auth, storage, or worker
overhead.

Sessions are stored in memory and auto-cleaned after 30 minutes.

v2.1 changes:
  - Document viewer with word-level bbox overlay (SVG)
  - Dual extraction flow selector (langextract / LLM / both)
  - 8 entity types (added patient_info, allergies, procedures, clinical_notes)
  - Full insights page with structured panels
  - Removed langextract visualization
"""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path

import structlog
from fastapi import APIRouter, File, Form, Query, UploadFile
from fastapi.responses import HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from app.models.health_data import HealthDataExtraction
from app.services.ocr import OCRResult

logger = structlog.get_logger()

router = APIRouter()

_STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

# ---------------------------------------------------------------------------
# Session storage
# ---------------------------------------------------------------------------

SESSION_TTL = 30 * 60  # 30 minutes


@dataclass
class TestSession:
    file_bytes: bytes
    filename: str
    mime_type: str
    created_at: float
    # Pipeline state
    reader_result: OCRResult | None = None
    ocr_result: OCRResult | None = None
    input_method: str | None = None  # "reader" or "ocr"
    ocr_provider: str | None = None
    extraction: HealthDataExtraction | None = None
    extraction_llm: HealthDataExtraction | None = None  # For "both" mode
    timings: dict[str, float] = field(default_factory=dict)
    errors: dict[str, str] = field(default_factory=dict)


_sessions: dict[str, TestSession] = {}


def _cleanup() -> None:
    now = time.time()
    expired = [k for k, v in _sessions.items() if now - v.created_at > SESSION_TTL]
    for k in expired:
        del _sessions[k]


def _get_session(session_id: str) -> TestSession | None:
    _cleanup()
    return _sessions.get(session_id)


def _session_status(sid: str, s: TestSession) -> dict:
    ext = s.extraction
    text_result = s.reader_result or s.ocr_result
    return {
        "session_id": sid,
        "filename": s.filename,
        "mime_type": s.mime_type,
        "file_size": len(s.file_bytes),
        "input_method": s.input_method,
        "ocr_provider": s.ocr_provider,
        "layers": {
            "input": {
                "done": s.input_method is not None,
                "method": s.input_method,
                "error": s.errors.get("input"),
                "time": s.timings.get("input"),
                "chars": len(text_result.md_results) if text_result else None,
                "pages": text_result.num_pages if text_result else None,
            },
            "extract": {
                "done": ext is not None,
                "error": s.errors.get("extract"),
                "time": s.timings.get("extract"),
                "lab_results": len(ext.lab_results) if ext else None,
                "vital_signs": len(ext.vital_signs) if ext else None,
                "medications": len(ext.medications) if ext else None,
                "diagnoses": len(ext.diagnoses) if ext else None,
                "allergies": len(ext.allergies) if ext else None,
                "procedures": len(ext.procedures) if ext else None,
                "clinical_notes": len(ext.clinical_notes) if ext else None,
                "has_patient_info": ext.patient_info is not None if ext else None,
                "extraction_flow": ext.extraction_flow if ext else None,
            },
            "normalize": {
                "done": s.timings.get("normalize") is not None,
                "error": s.errors.get("normalize"),
                "time": s.timings.get("normalize"),
            },
            "confidence": {
                "done": s.timings.get("confidence") is not None,
                "error": s.errors.get("confidence"),
                "time": s.timings.get("confidence"),
            },
            "embed": {
                "done": s.timings.get("embed") is not None,
                "error": s.errors.get("embed"),
                "time": s.timings.get("embed"),
            },
        },
        "timings": s.timings,
        "errors": s.errors,
    }


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@router.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    """Accept a file, store in memory, return session_id."""
    _cleanup()
    file_bytes = await file.read()
    sid = str(uuid.uuid4())
    _sessions[sid] = TestSession(
        file_bytes=file_bytes,
        filename=file.filename or "unknown",
        mime_type=file.content_type or "application/octet-stream",
        created_at=time.time(),
    )
    logger.info("sandbox_upload", session_id=sid, filename=file.filename, size=len(file_bytes))
    return {"session_id": sid, "filename": file.filename, "size": len(file_bytes), "mime_type": file.content_type}


@router.post("/{session_id}/input")
async def run_input(session_id: str, ocr_provider: str = Query("auto")):
    """Run smart input routing: Reader for text files, OCR for images."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 404)

    from app.services.readers import MIN_TEXT_LENGTH, is_image, read_file

    t0 = time.time()
    try:
        if is_image(s.mime_type):
            s.input_method = "ocr"
            result, provider = await _ocr_chain(s, ocr_provider)
            s.ocr_result = result
            s.ocr_provider = provider
        else:
            reader_result = read_file(s.file_bytes, s.mime_type)
            if reader_result and len(reader_result.md_results.strip()) >= MIN_TEXT_LENGTH:
                s.reader_result = reader_result
                s.input_method = "reader"
            else:
                s.input_method = "ocr"
                result, provider = await _ocr_chain(s, ocr_provider)
                s.ocr_result = result
                s.ocr_provider = provider

        s.timings["input"] = round(time.time() - t0, 3)
        s.errors.pop("input", None)

        text_result = s.reader_result or s.ocr_result
        if text_result:
            return {
                "status": "ok",
                "input_method": s.input_method,
                "ocr_provider": s.ocr_provider,
                "text": text_result.md_results[:50_000],
                "num_pages": text_result.num_pages,
                "chars": len(text_result.md_results),
                "has_layout": len(text_result.layout_details) > 0,
                "time": s.timings["input"],
            }
        return JSONResponse({"error": "All text extraction methods failed", "time": s.timings["input"]}, 500)

    except Exception as e:
        s.timings["input"] = round(time.time() - t0, 3)
        s.errors["input"] = str(e)
        logger.warning("sandbox_input_failed", error=str(e))
        return JSONResponse({"error": str(e), "time": s.timings["input"]}, 500)


async def _ocr_chain(s: TestSession, ocr_provider: str) -> tuple[OCRResult | None, str | None]:
    """Run OCR chain with selected provider."""
    from app.config import settings
    from app.services.ocr import run_gemini_ocr, run_glm_ocr, run_glm_ocr_zai

    if ocr_provider == "glm":
        return await run_glm_ocr(s.file_bytes, s.mime_type), "glm"
    elif ocr_provider == "zai":
        return await run_glm_ocr_zai(s.file_bytes, s.mime_type, settings.glm_api_key), "zai"
    elif ocr_provider == "gemini":
        return await run_gemini_ocr(s.file_bytes, s.mime_type), "gemini"
    else:  # auto
        for p, fn in [
            ("glm", lambda: run_glm_ocr(s.file_bytes, s.mime_type)),
            ("zai", lambda: run_glm_ocr_zai(s.file_bytes, s.mime_type, settings.glm_api_key)),
            ("gemini", lambda: run_gemini_ocr(s.file_bytes, s.mime_type)),
        ]:
            try:
                result = await fn()
                return result, p
            except Exception as inner:
                logger.info("sandbox_ocr_fallback", provider=p, error=str(inner))
        return None, None


@router.post("/{session_id}/extract")
async def run_extraction(session_id: str, flow: str = Query("langextract")):
    """Run extraction with the selected flow."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 404)

    text_result = s.reader_result or s.ocr_result
    if text_result is None:
        return JSONResponse({"error": "No text available -- run input routing first"}, 400)

    t0 = time.time()
    try:
        if flow == "llm":
            from app.services.extraction.flow_a import run_llm_extraction
            extraction = await run_llm_extraction(text=text_result.md_results)
        elif flow == "both":
            from app.services.extraction.flow_a import run_llm_extraction
            from app.services.extraction.flow_b import run_langextract
            extraction = await run_langextract(
                text=text_result.md_results,
                ocr_result=s.ocr_result,
            )
            extraction.page_count = text_result.num_pages
            extraction.input_method = s.input_method
            extraction.ocr_provider = s.ocr_provider
            extraction_llm = await run_llm_extraction(text=text_result.md_results)
            extraction_llm.page_count = text_result.num_pages
            s.extraction_llm = extraction_llm
        else:
            from app.services.extraction.flow_b import run_langextract
            extraction = await run_langextract(
                text=text_result.md_results,
                ocr_result=s.ocr_result,
            )

        extraction.page_count = text_result.num_pages
        extraction.input_method = s.input_method
        extraction.ocr_provider = s.ocr_provider

        s.extraction = extraction
        s.timings["extract"] = round(time.time() - t0, 3)
        s.errors.pop("extract", None)

        result = _extraction_to_dict(extraction)
        result["time"] = s.timings["extract"]
        result["status"] = "ok"
        result["extraction_flow"] = flow

        if flow == "both" and s.extraction_llm:
            result["comparison"] = _extraction_to_dict(s.extraction_llm)
            result["comparison"]["extraction_flow"] = "llm"

        return result
    except Exception as e:
        s.timings["extract"] = round(time.time() - t0, 3)
        s.errors["extract"] = str(e)
        logger.warning("sandbox_extract_failed", error=str(e))
        return JSONResponse({"error": str(e), "time": s.timings["extract"]}, 500)


def _extraction_to_dict(ext: HealthDataExtraction) -> dict:
    """Convert extraction to response dict."""
    return {
        "page_count": ext.page_count,
        "summary": ext.summary,
        "document_type": ext.document_type,
        "lab_results": [r.model_dump(mode="json") for r in ext.lab_results],
        "vital_signs": [v.model_dump(mode="json") for v in ext.vital_signs],
        "medications": [m.model_dump(mode="json") for m in ext.medications],
        "diagnoses": [d.model_dump(mode="json") for d in ext.diagnoses],
        "patient_info": ext.patient_info.model_dump(mode="json") if ext.patient_info else None,
        "allergies": [a.model_dump(mode="json") for a in ext.allergies],
        "procedures": [p.model_dump(mode="json") for p in ext.procedures],
        "clinical_notes": [n.model_dump(mode="json") for n in ext.clinical_notes],
        "extracted_text_chars": len(ext.extracted_text) if ext.extracted_text else 0,
        "entity_counts": {
            "lab_results": len(ext.lab_results),
            "vital_signs": len(ext.vital_signs),
            "medications": len(ext.medications),
            "diagnoses": len(ext.diagnoses),
            "allergies": len(ext.allergies),
            "procedures": len(ext.procedures),
            "clinical_notes": len(ext.clinical_notes),
            "patient_info": 1 if ext.patient_info else 0,
        },
    }


@router.post("/{session_id}/normalize")
async def run_normalize(session_id: str):
    """Run normalization + confidence on extraction results."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 404)
    if not s.extraction:
        return JSONResponse({"error": "No extraction results -- run extraction first"}, 400)

    from app.services.extraction.confidence import apply_confidence_policy
    from app.services.normalization.normalizer import normalize_extraction

    before = [
        {"test_name": r.test_name, "value": r.value, "unit": r.unit}
        for r in s.extraction.lab_results
    ]

    t0 = time.time()
    try:
        await normalize_extraction(s.extraction)
        s.timings["normalize"] = round(time.time() - t0, 3)
        s.errors.pop("normalize", None)
    except Exception as e:
        s.timings["normalize"] = round(time.time() - t0, 3)
        s.errors["normalize"] = str(e)
        logger.warning("sandbox_normalize_failed", error=str(e))
        return JSONResponse({"error": str(e), "time": s.timings["normalize"]}, 500)

    t1 = time.time()
    try:
        review = apply_confidence_policy(s.extraction)
        s.timings["confidence"] = round(time.time() - t1, 3)
        s.errors.pop("confidence", None)
    except Exception as e:
        s.timings["confidence"] = round(time.time() - t1, 3)
        s.errors["confidence"] = str(e)
        review = {}

    after = []
    for i, r in enumerate(s.extraction.lab_results):
        row = {
            "test_name": before[i]["test_name"] if i < len(before) else r.test_name,
            "canonical_name": r.canonical_name,
            "raw_unit": before[i]["unit"] if i < len(before) else r.unit,
            "canonical_unit": r.canonical_unit,
            "raw_value": before[i]["value"] if i < len(before) else r.value,
            "normalized_value": r.normalized_value,
            "mapping_method": r.mapping_method,
            "category": r.category,
            "confidence": r.extraction_confidence,
            "alignment_status": r.alignment_status,
            "test_code": r.test_code.model_dump(mode="json") if r.test_code else None,
        }
        after.append(row)

    med_codes = [
        {"name": m.name, "code": m.medication_code.model_dump(mode="json") if m.medication_code else None}
        for m in s.extraction.medications
    ]
    diag_codes = [
        {"name": d.name, "code": d.diagnosis_code.model_dump(mode="json") if d.diagnosis_code else None}
        for d in s.extraction.diagnoses
    ]

    return {
        "status": "ok",
        "time_normalize": s.timings["normalize"],
        "time_confidence": s.timings.get("confidence"),
        "lab_results": after,
        "medications": med_codes,
        "diagnoses": diag_codes,
        "needs_review": review,
    }


@router.post("/{session_id}/embed")
async def run_embed(session_id: str):
    """Generate embeddings (preview only -- does NOT save to DB)."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 404)
    if not s.extraction:
        return JSONResponse({"error": "No extraction results -- run extraction first"}, 400)

    from app.services.embedding_service import build_canonical_facts, chunk_text
    from app.services.llm_client import get_llm_client

    t0 = time.time()
    try:
        llm = get_llm_client()
        chunks = chunk_text(s.extraction.extracted_text) if s.extraction.extracted_text else []
        facts = build_canonical_facts(s.extraction)

        sample_embedding: list[float] = []
        if chunks:
            sample_embedding = await llm.get_embedding(chunks[0])
        elif facts:
            sample_embedding = await llm.get_embedding(facts[0][0])

        s.timings["embed"] = round(time.time() - t0, 3)
        s.errors.pop("embed", None)

        return {
            "status": "ok",
            "time": s.timings["embed"],
            "raw_chunks": len(chunks),
            "canonical_facts": len(facts),
            "total_vectors": len(chunks) + len(facts),
            "embedding_dimensions": len(sample_embedding),
            "sample_chunk": chunks[0][:500] if chunks else None,
            "sample_facts": [f[0] for f in facts[:10]],
            "sample_embedding_preview": sample_embedding[:10] if sample_embedding else [],
        }
    except Exception as e:
        s.timings["embed"] = round(time.time() - t0, 3)
        s.errors["embed"] = str(e)
        logger.warning("sandbox_embed_failed", error=str(e))
        return JSONResponse({"error": str(e), "time": s.timings["embed"]}, 500)


@router.get("/{session_id}/status")
async def session_status(session_id: str):
    """Return current session state."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 404)
    return _session_status(session_id, s)


@router.post("/{session_id}/run-all")
async def run_all(session_id: str, ocr_provider: str = Query("auto"), flow: str = Query("langextract")):
    """Run the full pipeline v2.1: input -> extract -> normalize -> embed."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 404)

    results: dict[str, dict] = {}

    # 1. Smart input routing
    from app.services.readers import MIN_TEXT_LENGTH, is_image, read_file

    t0 = time.time()
    try:
        if is_image(s.mime_type):
            s.input_method = "ocr"
            result, provider = await _ocr_chain(s, ocr_provider)
            s.ocr_result = result
            s.ocr_provider = provider
        else:
            reader_result = read_file(s.file_bytes, s.mime_type)
            if reader_result and len(reader_result.md_results.strip()) >= MIN_TEXT_LENGTH:
                s.reader_result = reader_result
                s.input_method = "reader"
            else:
                s.input_method = "ocr"
                result, provider = await _ocr_chain(s, ocr_provider)
                s.ocr_result = result
                s.ocr_provider = provider

        s.timings["input"] = round(time.time() - t0, 3)
        s.errors.pop("input", None)
        results["input"] = {"status": "ok", "method": s.input_method, "time": s.timings["input"]}
    except Exception as e:
        s.timings["input"] = round(time.time() - t0, 3)
        s.errors["input"] = str(e)
        results["input"] = {"status": "error", "error": str(e)}

    # 2. Extraction (dispatched by flow)
    text_result = s.reader_result or s.ocr_result
    if text_result:
        t0 = time.time()
        try:
            if flow == "llm":
                from app.services.extraction.flow_a import run_llm_extraction
                s.extraction = await run_llm_extraction(text=text_result.md_results)
            elif flow == "both":
                from app.services.extraction.flow_a import run_llm_extraction
                from app.services.extraction.flow_b import run_langextract
                s.extraction = await run_langextract(text=text_result.md_results, ocr_result=s.ocr_result)
                s.extraction_llm = await run_llm_extraction(text=text_result.md_results)
                s.extraction_llm.page_count = text_result.num_pages
            else:
                from app.services.extraction.flow_b import run_langextract
                s.extraction = await run_langextract(text=text_result.md_results, ocr_result=s.ocr_result)

            s.extraction.page_count = text_result.num_pages
            s.extraction.input_method = s.input_method
            s.extraction.ocr_provider = s.ocr_provider
            s.timings["extract"] = round(time.time() - t0, 3)
            s.errors.pop("extract", None)
            results["extract"] = {"status": "ok", "time": s.timings["extract"], "flow": flow}
        except Exception as e:
            s.timings["extract"] = round(time.time() - t0, 3)
            s.errors["extract"] = str(e)
            results["extract"] = {"status": "error", "error": str(e)}
    else:
        results["extract"] = {"status": "skipped", "reason": "no text available"}

    # 3. Normalize + confidence
    if s.extraction:
        from app.services.extraction.confidence import apply_confidence_policy
        from app.services.normalization.normalizer import normalize_extraction

        t0 = time.time()
        try:
            await normalize_extraction(s.extraction)
            s.timings["normalize"] = round(time.time() - t0, 3)
            s.errors.pop("normalize", None)
            results["normalize"] = {"status": "ok", "time": s.timings["normalize"]}
        except Exception as e:
            s.timings["normalize"] = round(time.time() - t0, 3)
            s.errors["normalize"] = str(e)
            results["normalize"] = {"status": "error", "error": str(e)}

        t0 = time.time()
        try:
            apply_confidence_policy(s.extraction)
            s.timings["confidence"] = round(time.time() - t0, 3)
            results["confidence"] = {"status": "ok", "time": s.timings["confidence"]}
        except Exception as e:
            s.timings["confidence"] = round(time.time() - t0, 3)
            results["confidence"] = {"status": "error", "error": str(e)}

    # 4. Embed (preview)
    if s.extraction:
        from app.services.embedding_service import build_canonical_facts, chunk_text
        from app.services.llm_client import get_llm_client

        t0 = time.time()
        try:
            llm = get_llm_client()
            chunks = chunk_text(s.extraction.extracted_text) if s.extraction.extracted_text else []
            facts = build_canonical_facts(s.extraction)
            sample = []
            if chunks:
                sample = await llm.get_embedding(chunks[0])
            elif facts:
                sample = await llm.get_embedding(facts[0][0])
            s.timings["embed"] = round(time.time() - t0, 3)
            s.errors.pop("embed", None)
            results["embed"] = {
                "status": "ok",
                "time": s.timings["embed"],
                "chunks": len(chunks),
                "facts": len(facts),
                "dimensions": len(sample),
            }
        except Exception as e:
            s.timings["embed"] = round(time.time() - t0, 3)
            s.errors["embed"] = str(e)
            results["embed"] = {"status": "error", "error": str(e)}

    return {
        "session_id": session_id,
        "results": results,
        "total_time": round(sum(s.timings.values()), 3),
        **_session_status(session_id, s),
    }


# ---------------------------------------------------------------------------
# Page image + document viewer endpoints
# ---------------------------------------------------------------------------


@router.get("/{session_id}/page/{page_num}")
async def get_page_image(session_id: str, page_num: int):
    """Render a PDF page as a PNG image."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 404)

    if s.mime_type == "application/pdf":
        from app.services.ocr import _pdf_to_png_pages
        pages = _pdf_to_png_pages(s.file_bytes)
        if page_num < 0 or page_num >= len(pages):
            return JSONResponse({"error": f"Page {page_num} out of range (0-{len(pages)-1})"}, 400)
        return Response(content=pages[page_num], media_type="image/png")
    else:
        if page_num != 0:
            return JSONResponse({"error": "Only page 0 for image files"}, 400)
        return Response(content=s.file_bytes, media_type=s.mime_type)


@router.get("/{session_id}/words/{page_num}")
async def get_word_positions(session_id: str, page_num: int):
    """Return word-level positions for document viewer overlay."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 404)

    from app.services.word_positions import (
        ENTITY_COLORS,
        annotate_words,
        get_image_word_positions,
        get_pdf_word_positions,
    )

    try:
        if s.mime_type == "application/pdf":
            words = get_pdf_word_positions(s.file_bytes, page_num)
        else:
            words = get_image_word_positions(s.ocr_result, page_num) if s.ocr_result else []

        if s.extraction:
            words = annotate_words(words, s.extraction)

        return {
            "words": [
                {
                    "text": w.text,
                    "bbox": [w.x0, w.y0, w.x1, w.y1],
                    "page_width": w.page_width,
                    "page_height": w.page_height,
                    "entities": [
                        {"category": e.category, "name": e.name, "details": e.details}
                        for e in w.entities
                    ],
                }
                for w in words
            ],
            "entity_colors": ENTITY_COLORS,
            "word_count": len(words),
            "annotated_count": sum(1 for w in words if w.entities),
        }
    except Exception as e:
        logger.warning("word_positions_failed", error=str(e))
        return JSONResponse({"error": str(e)}, 500)


@router.get("/{session_id}/evidence")
async def get_evidence(session_id: str):
    """Return entity evidence + OCR layout bboxes for document overlay."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 404)

    evidence = []
    idx = 0

    if s.extraction:
        categories = [
            ("lab_results", s.extraction.lab_results, lambda e: e.test_name),
            ("vital_signs", s.extraction.vital_signs, lambda e: e.vital_type),
            ("medications", s.extraction.medications, lambda e: e.name),
            ("diagnoses", s.extraction.diagnoses, lambda e: e.name),
            ("allergies", s.extraction.allergies, lambda e: e.substance),
            ("procedures", s.extraction.procedures, lambda e: e.name),
            ("clinical_notes", s.extraction.clinical_notes, lambda e: e.note_type),
        ]
        if s.extraction.patient_info:
            categories.append(("patient_info", [s.extraction.patient_info], lambda e: e.name or "Patient"))

        for category, entities, name_fn in categories:
            for entity in entities:
                item: dict = {
                    "id": idx,
                    "category": category,
                    "name": name_fn(entity),
                    "source_text": entity.source_text,
                    "alignment_status": getattr(entity, "alignment_status", None),
                    "bbox": None,
                    "char_interval": None,
                    "type": "entity",
                }
                if hasattr(entity, "source") and entity.source:
                    if entity.source.bounding_box:
                        bb = entity.source.bounding_box
                        item["bbox"] = {
                            "page": bb.page, "x1": bb.x1, "y1": bb.y1,
                            "x2": bb.x2, "y2": bb.y2,
                            "page_width": bb.page_width, "page_height": bb.page_height,
                        }
                    if entity.source.char_interval:
                        ci = entity.source.char_interval
                        item["char_interval"] = {"start": ci.start, "end": ci.end, "text": ci.text}
                evidence.append(item)
                idx += 1

    ocr_bboxes = []
    ocr_src = s.ocr_result
    if ocr_src and ocr_src.layout_details:
        from app.services.ocr import get_bounding_boxes
        raw_boxes = get_bounding_boxes(ocr_src)
        for page_idx, bbox, content in raw_boxes:
            ocr_bboxes.append({
                "id": idx,
                "category": "ocr_element",
                "name": content[:60] if content else "",
                "source_text": content,
                "type": "ocr",
                "bbox": {
                    "page": bbox.page, "x1": bbox.x1, "y1": bbox.y1,
                    "x2": bbox.x2, "y2": bbox.y2,
                    "page_width": bbox.page_width, "page_height": bbox.page_height,
                },
            })
            idx += 1

    page_dims = []
    if s.mime_type == "application/pdf":
        try:
            import fitz
            doc = fitz.open(stream=s.file_bytes, filetype="pdf")
            for page in doc:
                r = page.rect
                page_dims.append({"width": r.width, "height": r.height})
            doc.close()
        except Exception:
            pass

    return {
        "evidence": evidence,
        "ocr_bboxes": ocr_bboxes,
        "page_dims": page_dims,
        "count": len(evidence),
        "has_entity_bboxes": any(e.get("bbox") for e in evidence),
        "has_ocr_bboxes": len(ocr_bboxes) > 0,
    }


@router.get("/{session_id}/insights")
async def get_insights(session_id: str):
    """Return patient-facing health data + pipeline quality metrics."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 400)
    if not s.extraction:
        return JSONResponse({"error": "No extraction results"}, 400)

    ext = s.extraction

    lab_chart = []
    for r in ext.lab_results:
        lab_chart.append({
            "name": r.canonical_name or r.test_name,
            "value": r.normalized_value if r.normalized_value is not None else r.value,
            "unit": r.canonical_unit or r.unit,
            "ref_min": r.reference_min,
            "ref_max": r.reference_max,
            "is_abnormal": r.is_abnormal,
            "is_critical": r.is_critical,
            "category": r.category,
            "mapping_method": r.mapping_method,
            "confidence": r.extraction_confidence,
        })

    vitals = [
        {"type": v.vital_type.replace("_", " ").title(), "value": v.value_primary,
         "secondary": v.value_secondary, "unit": v.unit}
        for v in ext.vital_signs
    ]

    meds = [
        {"name": m.name, "dosage": f"{m.dosage_amount} {m.dosage_unit}" if m.dosage_amount else None,
         "frequency": m.frequency.replace("_", " ") if m.frequency else None,
         "atc_code": m.medication_code.code if m.medication_code else None}
        for m in ext.medications
    ]

    diags = [
        {"name": d.name, "date": d.date,
         "icd_code": d.diagnosis_code.code if d.diagnosis_code else None}
        for d in ext.diagnoses
    ]

    patient_info = None
    if ext.patient_info:
        pi = ext.patient_info
        patient_info = {
            "name": pi.name, "date_of_birth": pi.date_of_birth,
            "age": pi.age, "gender": pi.gender, "mrn": pi.mrn,
        }

    allergy_list = [
        {"substance": a.substance, "reaction": a.reaction, "severity": a.severity}
        for a in ext.allergies
    ]

    procedure_list = [
        {"name": p.name, "date": p.date, "provider": p.provider}
        for p in ext.procedures
    ]

    note_list = [
        {"note_type": n.note_type, "content": n.content[:500]}
        for n in ext.clinical_notes
    ]

    # Quality metrics
    high = sum(1 for r in ext.lab_results if r.extraction_confidence >= 0.85)
    medium = sum(1 for r in ext.lab_results if 0.6 <= r.extraction_confidence < 0.85)
    low = sum(1 for r in ext.lab_results if r.extraction_confidence < 0.6)

    norm_coverage = {"static_map": 0, "llm_verified": 0, "needs_review": 0, "not_attempted": 0}
    for r in ext.lab_results:
        method = r.mapping_method
        if method == "static_map":
            norm_coverage["static_map"] += 1
        elif method == "llm_verified":
            norm_coverage["llm_verified"] += 1
        elif method is not None:
            norm_coverage["needs_review"] += 1
        else:
            norm_coverage["not_attempted"] += 1

    entity_counts = {
        "lab_results": len(ext.lab_results),
        "vital_signs": len(ext.vital_signs),
        "medications": len(ext.medications),
        "diagnoses": len(ext.diagnoses),
        "allergies": len(ext.allergies),
        "procedures": len(ext.procedures),
        "clinical_notes": len(ext.clinical_notes),
        "patient_info": 1 if ext.patient_info else 0,
    }

    return {
        "lab_chart": lab_chart,
        "vitals": vitals,
        "medications": meds,
        "diagnoses": diags,
        "patient_info": patient_info,
        "allergies": allergy_list,
        "procedures": procedure_list,
        "clinical_notes": note_list,
        "confidence_distribution": {"high": high, "medium": medium, "low": low},
        "entity_counts": entity_counts,
        "normalization_coverage": norm_coverage,
        "extraction_flow": ext.extraction_flow,
        "timings": s.timings,
    }


@router.get("/{session_id}/json")
async def get_json(session_id: str):
    """Return full pipeline JSON output."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 404)
    if not s.extraction:
        return JSONResponse({"error": "No extraction results"}, 400)

    return {
        "extraction": s.extraction.model_dump(mode="json"),
        "input_method": s.input_method,
        "ocr_provider": s.ocr_provider,
        "timings": s.timings,
        "errors": s.errors,
    }


# ---------------------------------------------------------------------------
# DB integration endpoints
# ---------------------------------------------------------------------------


@router.get("/db/profiles")
async def list_profiles():
    """Fetch available profiles from Supabase."""
    from app.services.supabase_client import get_supabase_client

    try:
        db = get_supabase_client()
        resp = await db._client.get("/profiles", params={"select": "id,full_name,user_id", "limit": "50"})
        rows = resp.json() if resp.status_code == 200 else []
        return {"profiles": rows}
    except Exception as e:
        logger.warning("supabase_profiles_unreachable", error=str(e))
        return {"profiles": [], "supabase_reachable": False, "error": str(e)}


@router.post("/{session_id}/save")
async def save_to_db(session_id: str, profile_id: str = Form(...)):
    """Save extraction results to Supabase."""
    s = _get_session(session_id)
    if not s:
        return JSONResponse({"error": "Session not found"}, 404)
    if not s.extraction:
        return JSONResponse({"error": "No extraction results to save"}, 400)

    from app.services.supabase_client import get_supabase_client

    db = get_supabase_client()

    try:
        doc_id = str(uuid.uuid4())
        await db._client.post("/documents", json={
            "id": doc_id,
            "profile_id": profile_id,
            "title": f"[Sandbox] {s.filename}",
            "file_format": s.filename.rsplit(".", 1)[-1] if "." in s.filename else "unknown",
            "file_path": f"sandbox/{doc_id}/{s.filename}",
            "file_size": len(s.file_bytes),
            "processing_status": "completed",
            "upload_source": "sandbox",
        })

        from app.services.extraction.pipeline import _save_results
        await _save_results(db, doc_id, profile_id, s.extraction)

        embed_error = None
        embed_count = 0
        try:
            from app.services.embedding_service import generate_document_embeddings
            await generate_document_embeddings(
                document_id=doc_id,
                profile_id=profile_id,
                extraction=s.extraction,
                db=db,
                document_title=s.filename,
            )
            from app.services.embedding_service import build_canonical_facts, chunk_text
            chunks = chunk_text(s.extraction.extracted_text) if s.extraction.extracted_text else []
            facts = build_canonical_facts(s.extraction)
            embed_count = len(chunks) + len(facts)
        except Exception as e:
            embed_error = str(e)
            logger.warning("sandbox_save_embed_failed", error=str(e))

        return {
            "status": "ok",
            "document_id": doc_id,
            "profile_id": profile_id,
            "embeddings_saved": embed_count,
            "embeddings_error": embed_error,
        }
    except Exception as e:
        logger.warning("sandbox_save_failed", error=str(e))
        return JSONResponse({"error": str(e)}, 500)


@router.post("/db/chat")
async def test_chat(query: str = Form(...), profile_id: str = Form(...)):
    """Full RAG: embed query -> retrieve context -> LLM chat -> return answer + sources."""
    from app.prompts.chat import build_chat_messages
    from app.services.llm_client import get_llm_client
    from app.services.supabase_client import get_supabase_client

    try:
        llm = get_llm_client()
        db = get_supabase_client()

        embedding = await llm.get_embedding(query)
        matches = await db.match_embeddings(embedding, profile_id, threshold=0.5, count=10)

        if not matches:
            return {
                "query": query,
                "answer": None,
                "sources": [],
                "source_count": 0,
                "warning": "No embeddings found for this profile.",
            }

        messages = build_chat_messages(query, matches, [])
        answer = await llm.chat_completion(messages, temperature=0.3, max_tokens=2000)

        sources = []
        for m in matches[:5]:
            meta = m.get("metadata", {})
            chunk_text = m.get("chunk_text", "")
            sources.append({
                "document_title": meta.get("document_title", "Unknown"),
                "page": meta.get("page"),
                "chunk_text": (chunk_text[:200] + "...") if len(chunk_text) > 200 else chunk_text,
                "similarity": m.get("similarity", 0),
            })

        return {
            "query": query,
            "answer": answer,
            "sources": sources,
            "source_count": len(sources),
        }
    except Exception as e:
        return JSONResponse({"error": str(e)}, 500)


# ---------------------------------------------------------------------------
# HTML Dashboard — served from app/static/sandbox.html
# ---------------------------------------------------------------------------


@router.get("/", response_class=HTMLResponse)
async def dashboard():
    html_file = _STATIC_DIR / "sandbox.html"
    return HTMLResponse(html_file.read_text())
