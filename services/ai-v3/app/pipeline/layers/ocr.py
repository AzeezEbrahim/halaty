"""Layer 2: OCR — configurable engine.

Engines:
  - "dual" (default): PaddleOCR v5 (bbox) + GLM-OCR (semantic text), merged.
  - "glm_only": GLM-OCR only (Ollama/Zhipu/Gemini fallback). No bboxes.
  - "paddle_only": PaddleOCR v5 only. Bboxes but less accurate text.
"""

import base64
import threading

import httpx
import structlog

from app.config import settings
from app.models.common import BoundingBox
from app.models.ocr import GLMOCRResult, MergedOCRResult, PaddleOCRBox, PaddleOCRPage

logger = structlog.get_logger()

OCR_TIMEOUT = 180.0

_VLLM_IMAGE_MIME = {
    "image/jpeg", "image/png", "image/webp",
    "image/tiff", "image/gif", "image/bmp",
}

_GEMINI_SUPPORTED_MIME = {
    "application/pdf", "image/jpeg", "image/png", "image/webp",
    "image/heic", "image/heif", "image/tiff", "image/gif", "image/bmp",
}

# Lazy-loaded PaddleOCR instances
_paddle_ocr = None
_paddle_ocr_mobile = None
# PaddleOCR is not thread-safe — serialize GPU access when called from thread pool
_paddle_lock = threading.Lock()


def _get_paddle_ocr():
    """Lazy-load PaddleOCR v3 (PP-OCRv5) with configured det model."""
    global _paddle_ocr
    if _paddle_ocr is None:
        from paddleocr import PaddleOCR
        device = "gpu:0" if settings.paddleocr_use_gpu else "cpu"
        _paddle_ocr = PaddleOCR(
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            use_textline_orientation=False,
            text_detection_model_name=settings.paddleocr_det_model,
            lang=settings.paddleocr_lang,
            device=device,
            # PaddlePaddle 3.3+ PIR compiler breaks OneDNN CPU kernels.
            enable_mkldnn=False if device == "cpu" else True,
        )
    return _paddle_ocr


def _get_paddle_ocr_mobile():
    """Lazy-load lightweight PaddleOCR with mobile det model (faster, for prefill)."""
    global _paddle_ocr_mobile
    if _paddle_ocr_mobile is None:
        from paddleocr import PaddleOCR
        device = "gpu:0" if settings.paddleocr_use_gpu else "cpu"
        _paddle_ocr_mobile = PaddleOCR(
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            use_textline_orientation=False,
            text_detection_model_name="PP-OCRv5_mobile_det",
            lang=settings.paddleocr_lang,
            device=device,
            enable_mkldnn=False if device == "cpu" else True,
        )
    return _paddle_ocr_mobile


def _pdf_page_count(file_bytes: bytes) -> int:
    """Return the number of pages in a PDF without rendering."""
    import fitz

    doc = fitz.open(stream=file_bytes, filetype="pdf")
    count = len(doc)
    doc.close()
    return count


def _pdf_page_to_png(file_bytes: bytes, page_index: int, dpi: int = 150) -> tuple[bytes, float, float]:
    """Render a single PDF page to PNG. Returns (png_bytes, width, height).

    Opens and closes the document per call to avoid holding all pages in memory.
    """
    import fitz

    doc = fitz.open(stream=file_bytes, filetype="pdf")
    page = doc.load_page(page_index)
    pix = page.get_pixmap(dpi=dpi)
    png_bytes = pix.tobytes("png")
    w, h = float(pix.width), float(pix.height)
    doc.close()
    return png_bytes, w, h


# -- PaddleOCR ---------------------------------------------------------

def run_paddle_ocr_on_bytes(image_bytes: bytes, page_index: int = 0) -> PaddleOCRPage:
    """Run PaddleOCR v3 on a single image and return structured boxes.

    Thread-safe: acquires _paddle_lock to serialize GPU access when called
    concurrently from asyncio.to_thread().
    """
    import gc
    import io
    import numpy as np
    from PIL import Image

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img_array = np.array(img)
    width, height = img.size
    # Free the PIL image early — we only need the numpy array now
    del img

    # Serialize PaddleOCR GPU access — not thread-safe
    boxes: list[PaddleOCRBox] = []
    with _paddle_lock:
        ocr = _get_paddle_ocr()
        # v3 API: .predict() returns iterator of dict-like OCRResult objects
        for res in ocr.predict(input=img_array):
            for text, score, poly in zip(res["rec_texts"], res["rec_scores"], res["rec_polys"]):
                polygon = poly.tolist()
                xs = [p[0] for p in polygon]
                ys = [p[1] for p in polygon]
                bbox = BoundingBox(
                    page=page_index,
                    x1=min(xs), y1=min(ys),
                    x2=max(xs), y2=max(ys),
                    page_width=float(width),
                    page_height=float(height),
                )
                boxes.append(PaddleOCRBox(
                    text=text,
                    confidence=float(score),
                    bbox=bbox,
                    polygon=polygon,
                ))

    # Free numpy array immediately
    del img_array
    gc.collect()

    return PaddleOCRPage(
        page_index=page_index,
        boxes=boxes,
        page_width=float(width),
        page_height=float(height),
    )


def run_paddle_ocr_mobile(image_bytes: bytes, page_index: int = 0) -> PaddleOCRPage:
    """Run PaddleOCR with mobile det model (faster, for prefill).

    Thread-safe: acquires _paddle_lock to serialize GPU access.
    """
    import io
    import numpy as np
    from PIL import Image

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img_array = np.array(img)
    width, height = img.size
    del img

    # Serialize PaddleOCR GPU access — not thread-safe
    boxes: list[PaddleOCRBox] = []
    with _paddle_lock:
        ocr = _get_paddle_ocr_mobile()
        for res in ocr.predict(input=img_array):
            for text, score, poly in zip(res["rec_texts"], res["rec_scores"], res["rec_polys"]):
                polygon = poly.tolist()
                xs = [p[0] for p in polygon]
                ys = [p[1] for p in polygon]
                bbox = BoundingBox(
                    page=page_index,
                    x1=min(xs), y1=min(ys),
                    x2=max(xs), y2=max(ys),
                    page_width=float(width),
                    page_height=float(height),
                )
                boxes.append(PaddleOCRBox(
                    text=text,
                    confidence=float(score),
                    bbox=bbox,
                    polygon=polygon,
                ))

    del img_array

    return PaddleOCRPage(
        page_index=page_index,
        boxes=boxes,
        page_width=float(width),
        page_height=float(height),
    )


def run_paddle_ocr(file_bytes: bytes, mime_type: str) -> list[PaddleOCRPage]:
    """Run PaddleOCR on file (PDF or image). Returns list of pages with boxes.

    Processes one page at a time to avoid OOM on multi-page PDFs.
    """
    if mime_type == "application/pdf":
        num_pages = _pdf_page_count(file_bytes)
        logger.info("paddle_ocr_pdf", num_pages=num_pages)
        pages = []
        for i in range(num_pages):
            png_bytes, _w, _h = _pdf_page_to_png(file_bytes, i)
            page = run_paddle_ocr_on_bytes(png_bytes, page_index=i)
            del png_bytes  # free PNG bytes immediately
            pages.append(page)
        return pages
    else:
        return [run_paddle_ocr_on_bytes(file_bytes, page_index=0)]


# -- GLM-OCR -----------------------------------------------------------

def _normalize_image_to_png(image_bytes: bytes) -> bytes:
    """Normalize any image to RGB PNG via PIL (handles format edge cases)."""
    import io
    from PIL import Image

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


async def _glm_ocr_ollama(
    client: httpx.AsyncClient,
    image_bytes: bytes,
    base_url: str,
    model: str,
) -> str:
    """Send a single image to GLM-OCR via Ollama native /api/chat endpoint."""
    png_bytes = _normalize_image_to_png(image_bytes)
    b64 = base64.b64encode(png_bytes).decode("utf-8")

    resp = await client.post(
        f"{base_url}/api/chat",
        json={
            "model": model,
            "messages": [
                {
                    "role": "user",
                    "content": "Extract all text from this document.",
                    "images": [b64],
                }
            ],
            "stream": False,
        },
    )

    if resp.status_code != 200:
        raise RuntimeError(f"GLM-OCR Ollama error: {resp.status_code} - {resp.text[:200]}")

    data = resp.json()
    return data.get("message", {}).get("content", "")


async def _glm_ocr_openai_compat(
    client: httpx.AsyncClient,
    image_bytes: bytes,
    mime_type: str,
    base_url: str,
    model: str,
    api_key: str | None = None,
) -> str:
    """Send a single image to GLM-OCR via OpenAI-compatible API (Zhipu cloud)."""
    b64 = base64.b64encode(image_bytes).decode("utf-8")
    data_url = f"data:{mime_type};base64,{b64}"

    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    resp = await client.post(
        f"{base_url}/chat/completions",
        headers=headers,
        json={
            "model": model,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "image_url", "image_url": {"url": data_url}},
                        {"type": "text", "text": "Extract all text from this document."},
                    ],
                }
            ],
            "max_tokens": 4096,
        },
    )

    if resp.status_code != 200:
        raise RuntimeError(f"GLM-OCR cloud error: {resp.status_code} - {resp.text[:200]}")

    data = resp.json()

    if "md_results" in data:
        return data["md_results"]
    if "choices" in data and data["choices"]:
        return data["choices"][0].get("message", {}).get("content", "")
    return ""


async def run_glm_ocr(file_bytes: bytes, mime_type: str) -> GLMOCRResult:
    """Run GLM-OCR via Ollama (local native API) or Zhipu (cloud OpenAI-compatible)."""
    use_ollama = settings.ollama_enabled

    if use_ollama:
        base_url = settings.ollama_base_url
        model = settings.ollama_model
    elif settings.glm_api_key:
        base_url = settings.glm_base_url
        model = settings.glm_ocr_model
    else:
        raise RuntimeError("No GLM-OCR provider configured (set OLLAMA_ENABLED or GLM_API_KEY)")

    api_key = settings.glm_api_key if not use_ollama else None

    async def _ocr_single(client: httpx.AsyncClient, img_bytes: bytes, img_mime: str) -> str:
        if use_ollama:
            return await _glm_ocr_ollama(client, img_bytes, base_url, model)
        return await _glm_ocr_openai_compat(client, img_bytes, img_mime, base_url, model, api_key)

    async with httpx.AsyncClient(timeout=OCR_TIMEOUT) as client:
        if mime_type == "application/pdf":
            num_pages = _pdf_page_count(file_bytes)
            logger.info("glm_ocr_pdf", num_pages=num_pages, provider="ollama" if use_ollama else "cloud")
            page_texts: list[str] = []
            for i in range(num_pages):
                png_bytes, _w, _h = _pdf_page_to_png(file_bytes, i)
                text = await _ocr_single(client, png_bytes, "image/png")
                del png_bytes
                page_texts.append(text)
                logger.info("glm_ocr_page_done", page=i + 1, total=num_pages)
            combined = "\n\n---\n\n".join(page_texts)
            return GLMOCRResult(md_results=combined, num_pages=num_pages)

        elif mime_type in _VLLM_IMAGE_MIME:
            text = await _ocr_single(client, file_bytes, mime_type)
            return GLMOCRResult(md_results=text, num_pages=1)

        else:
            raise RuntimeError(f"GLM-OCR does not support MIME type: {mime_type}")


async def run_gemini_ocr(file_bytes: bytes, mime_type: str) -> GLMOCRResult:
    """Fallback OCR using Gemini Vision API."""
    from google import genai

    if not settings.gemini_api_key:
        raise RuntimeError("Gemini API key not configured")
    if mime_type not in _GEMINI_SUPPORTED_MIME:
        raise RuntimeError(f"Gemini OCR does not support MIME type: {mime_type}")

    client = genai.Client(api_key=settings.gemini_api_key)
    part = genai.types.Part.from_bytes(data=file_bytes, mime_type=mime_type)

    response = await client.aio.models.generate_content(
        model="gemini-2.0-flash",
        contents=[
            genai.types.Content(
                parts=[
                    part,
                    genai.types.Part.from_text(
                        text="Extract ALL text from this medical document. "
                        "Preserve the original structure, tables, and formatting as markdown. "
                        "Include all numbers, units, reference ranges, dates, and names exactly as shown. "
                        "Do not summarize or interpret — output the raw text content only."
                    ),
                ]
            )
        ],
    )

    text = response.text or ""
    num_pages = max(1, len(text) // 3000)
    logger.info("gemini_ocr_complete", text_length=len(text), num_pages=num_pages)

    return GLMOCRResult(md_results=text, num_pages=num_pages)


# -- Merge -------------------------------------------------------------

async def run_dual_ocr(file_bytes: bytes, mime_type: str) -> MergedOCRResult:
    """Run OCR using the configured engine.

    Engines:
      - "dual" (default): PaddleOCR v5 (bbox) + GLM-OCR (semantic text), merged.
      - "glm_only": GLM-OCR only (Ollama/Zhipu/Gemini fallback). No bboxes.
      - "paddle_only": PaddleOCR v5 only. Bboxes but less accurate text.

    PaddleOCR (synchronous) runs in thread pool to avoid blocking the event loop.
    """
    import asyncio

    engine = settings.ocr_engine

    # ── GLM-only ─────────────────────────────────────────────────────
    if engine == "glm_only":
        ocr_model = ""
        try:
            glm_result = await run_glm_ocr(file_bytes, mime_type)
            ocr_model = settings.ollama_model if settings.ollama_enabled else settings.glm_ocr_model
            logger.info("glm_ocr_complete", text_length=len(glm_result.md_results), model=ocr_model)
        except Exception as e:
            logger.warning("glm_ocr_failed", error=str(e))
            try:
                glm_result = await run_gemini_ocr(file_bytes, mime_type)
                ocr_model = "gemini-2.0-flash"
            except Exception as e2:
                logger.warning("gemini_ocr_fallback_failed", error=str(e2))
                return MergedOCRResult(text="", num_pages=0, method="failed")
        return MergedOCRResult(
            text=glm_result.md_results,
            num_pages=glm_result.num_pages,
            glm_text=glm_result.md_results,
            method="glm_only",
            model=ocr_model,
        )

    # ── Paddle-only ──────────────────────────────────────────────────
    if engine == "paddle_only":
        try:
            paddle_pages = await asyncio.to_thread(run_paddle_ocr, file_bytes, mime_type)
            logger.info("paddle_ocr_complete", num_pages=len(paddle_pages), total_boxes=sum(len(p.boxes) for p in paddle_pages))
        except Exception as e:
            logger.error("paddle_ocr_failed", error=str(e))
            return MergedOCRResult(text="", num_pages=0, method="failed")
        page_texts = []
        for page in paddle_pages:
            page_text = "\n".join(box.text for box in page.boxes)
            page_texts.append(page_text)
        combined = "\n\n---\n\n".join(page_texts)
        return MergedOCRResult(
            text=combined,
            num_pages=len(paddle_pages),
            paddle_pages=paddle_pages,
            method="paddle_only",
        )

    # ── Dual (default) ───────────────────────────────────────────────
    paddle_pages: list[PaddleOCRPage] = []
    glm_result: GLMOCRResult | None = None

    # Run PaddleOCR (sync, CPU/GPU) in thread pool to avoid blocking event loop
    try:
        paddle_pages = await asyncio.to_thread(run_paddle_ocr, file_bytes, mime_type)
        logger.info("paddle_ocr_complete", num_pages=len(paddle_pages), total_boxes=sum(len(p.boxes) for p in paddle_pages))
    except Exception as e:
        logger.warning("paddle_ocr_failed", error=str(e))

    # Run GLM-OCR (async, GPU/API)
    ocr_model = ""
    try:
        glm_result = await run_glm_ocr(file_bytes, mime_type)
        ocr_model = settings.ollama_model if settings.ollama_enabled else settings.glm_ocr_model
        logger.info("glm_ocr_complete", text_length=len(glm_result.md_results), model=ocr_model)
    except Exception as e:
        logger.warning("glm_ocr_failed", error=str(e))
        # Fallback to Gemini
        try:
            glm_result = await run_gemini_ocr(file_bytes, mime_type)
            ocr_model = "gemini-2.0-flash"
        except Exception as e2:
            logger.warning("gemini_ocr_fallback_failed", error=str(e2))

    # Merge strategy
    if glm_result and paddle_pages:
        return MergedOCRResult(
            text=glm_result.md_results,
            num_pages=glm_result.num_pages,
            paddle_pages=paddle_pages,
            glm_text=glm_result.md_results,
            method="merged",
            model=ocr_model,
        )
    elif glm_result:
        return MergedOCRResult(
            text=glm_result.md_results,
            num_pages=glm_result.num_pages,
            glm_text=glm_result.md_results,
            method="glm_only",
            model=ocr_model,
        )
    elif paddle_pages:
        page_texts = []
        for page in paddle_pages:
            page_text = "\n".join(box.text for box in page.boxes)
            page_texts.append(page_text)
        combined = "\n\n---\n\n".join(page_texts)
        return MergedOCRResult(
            text=combined,
            num_pages=len(paddle_pages),
            paddle_pages=paddle_pages,
            method="paddle_only",
        )
    else:
        return MergedOCRResult(text="", num_pages=0, method="failed")
