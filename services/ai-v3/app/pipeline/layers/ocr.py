"""Layer 2: OCR — configurable engine.

Engines:
  - "dual" (default): PaddleOCR v5 (bbox) + GLM-OCR (semantic text), merged.
  - "paddleocr-vl": PaddleOCR-VL (VLM document parser) — provides both text + bboxes.
"""

import base64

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
_paddle_ocr_vl = None


def _get_paddle_ocr():
    """Lazy-load PaddleOCR v5 (2.x API) to avoid import cost at startup."""
    global _paddle_ocr
    if _paddle_ocr is None:
        from paddleocr import PaddleOCR
        _paddle_ocr = PaddleOCR(
            use_angle_cls=True,
            lang=settings.paddleocr_lang,
            use_gpu=settings.paddleocr_use_gpu,
            show_log=False,
        )
    return _paddle_ocr


def _get_paddle_ocr_vl():
    """Lazy-load PaddleOCR-VL (requires paddlepaddle-gpu >= 3.2.1 + paddleocr >= 3.0)."""
    global _paddle_ocr_vl
    if _paddle_ocr_vl is None:
        from paddleocr import PaddleOCRVL
        device = "gpu:0" if settings.paddleocr_use_gpu else "cpu"
        _paddle_ocr_vl = PaddleOCRVL(
            pipeline_version=settings.paddleocr_vl_version,
            use_layout_detection=settings.paddleocr_vl_use_layout,
            device=device,
        )
    return _paddle_ocr_vl


def _pdf_to_png_pages(file_bytes: bytes) -> list[tuple[bytes, float, float]]:
    """Convert PDF to PNG images per page. Returns (png_bytes, width, height)."""
    import fitz

    doc = fitz.open(stream=file_bytes, filetype="pdf")
    pages: list[tuple[bytes, float, float]] = []
    for page in doc:
        pix = page.get_pixmap(dpi=200)
        pages.append((pix.tobytes("png"), float(pix.width), float(pix.height)))
    doc.close()
    return pages


# -- PaddleOCR ---------------------------------------------------------

def run_paddle_ocr_on_bytes(image_bytes: bytes, page_index: int = 0) -> PaddleOCRPage:
    """Run PaddleOCR on a single image and return structured boxes."""
    import io
    import numpy as np
    from PIL import Image

    ocr = _get_paddle_ocr()
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img_array = np.array(img)
    width, height = img.size

    result = ocr.ocr(img_array, cls=True)

    boxes: list[PaddleOCRBox] = []
    if result and result[0]:
        for line in result[0]:
            polygon = line[0]  # [[x1,y1],[x2,y2],[x3,y3],[x4,y4]]
            text = line[1][0]
            confidence = float(line[1][1])

            # Convert polygon to axis-aligned bbox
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
                confidence=confidence,
                bbox=bbox,
                polygon=polygon,
            ))

    return PaddleOCRPage(
        page_index=page_index,
        boxes=boxes,
        page_width=float(width),
        page_height=float(height),
    )


def run_paddle_ocr(file_bytes: bytes, mime_type: str) -> list[PaddleOCRPage]:
    """Run PaddleOCR on file (PDF or image). Returns list of pages with boxes."""
    if mime_type == "application/pdf":
        png_pages = _pdf_to_png_pages(file_bytes)
        logger.info("paddle_ocr_pdf", num_pages=len(png_pages))
        pages = []
        for i, (png_bytes, _w, _h) in enumerate(png_pages):
            page = run_paddle_ocr_on_bytes(png_bytes, page_index=i)
            pages.append(page)
        return pages
    else:
        return [run_paddle_ocr_on_bytes(file_bytes, page_index=0)]


# -- PaddleOCR-VL (VLM document parser) --------------------------------

def _parse_vl_block_bbox(block_bbox: list, page_index: int, page_width: float, page_height: float) -> BoundingBox:
    """Convert PaddleOCR-VL block_bbox [x1, y1, x2, y2] to BoundingBox."""
    return BoundingBox(
        page=page_index,
        x1=float(block_bbox[0]),
        y1=float(block_bbox[1]),
        x2=float(block_bbox[2]),
        y2=float(block_bbox[3]),
        page_width=page_width,
        page_height=page_height,
    )


def _run_paddle_ocr_vl_on_file(file_path: str) -> tuple[list[PaddleOCRPage], str]:
    """Run PaddleOCR-VL on a file path. Returns (paddle_pages, markdown_text)."""
    pipeline = _get_paddle_ocr_vl()
    output = pipeline.predict(file_path)

    all_pages: list[PaddleOCRPage] = []
    all_text_parts: list[str] = []

    for page_idx, res in enumerate(output):
        parsing = res.get("parsing_res_list", []) if isinstance(res, dict) else []
        # Try to get page dimensions from the first block or use defaults
        page_width = 0.0
        page_height = 0.0

        boxes: list[PaddleOCRBox] = []
        page_text_parts: list[str] = []

        for block in parsing:
            block_bbox = block.get("block_bbox", [0, 0, 0, 0])
            block_content = block.get("block_content", "")
            block_label = block.get("block_label", "text")

            if not block_content.strip():
                continue

            # Track max extents for page dimensions
            if len(block_bbox) >= 4:
                page_width = max(page_width, float(block_bbox[2]))
                page_height = max(page_height, float(block_bbox[3]))

            bbox = _parse_vl_block_bbox(block_bbox, page_idx, 1.0, 1.0)  # dimensions patched below
            boxes.append(PaddleOCRBox(
                text=block_content,
                confidence=1.0,  # VL doesn't give per-block confidence
                bbox=bbox,
                polygon=[],
            ))
            page_text_parts.append(block_content)

        # Patch page dimensions now that we know them
        page_width = page_width if page_width > 0 else 1.0
        page_height = page_height if page_height > 0 else 1.0
        for box in boxes:
            box.bbox.page_width = page_width
            box.bbox.page_height = page_height

        all_pages.append(PaddleOCRPage(
            page_index=page_idx,
            boxes=boxes,
            page_width=page_width,
            page_height=page_height,
        ))
        all_text_parts.append("\n".join(page_text_parts))

    markdown_text = "\n\n---\n\n".join(all_text_parts)
    return all_pages, markdown_text


def run_paddle_ocr_vl(file_bytes: bytes, mime_type: str) -> MergedOCRResult:
    """Run PaddleOCR-VL on file bytes. Returns MergedOCRResult with both text and bboxes."""
    import tempfile
    import os

    # PaddleOCR-VL needs a file path, not bytes
    ext = ".pdf" if mime_type == "application/pdf" else ".png"
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
        tmp.write(file_bytes)
        tmp_path = tmp.name

    try:
        paddle_pages, markdown_text = _run_paddle_ocr_vl_on_file(tmp_path)
        logger.info(
            "paddleocr_vl_complete",
            num_pages=len(paddle_pages),
            total_boxes=sum(len(p.boxes) for p in paddle_pages),
            text_length=len(markdown_text),
        )
        return MergedOCRResult(
            text=markdown_text,
            num_pages=len(paddle_pages),
            paddle_pages=paddle_pages,
            glm_text="",
            method="paddleocr_vl",
        )
    except Exception as e:
        logger.error("paddleocr_vl_failed", error=str(e))
        raise
    finally:
        os.unlink(tmp_path)


# -- GLM-OCR -----------------------------------------------------------

async def _glm_ocr_ollama(
    client: httpx.AsyncClient,
    image_bytes: bytes,
    base_url: str,
    model: str,
) -> str:
    """Send a single image to GLM-OCR via Ollama native /api/chat endpoint."""
    b64 = base64.b64encode(image_bytes).decode("utf-8")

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
            png_pages = _pdf_to_png_pages(file_bytes)
            logger.info("glm_ocr_pdf", num_pages=len(png_pages), provider="ollama" if use_ollama else "cloud")
            page_texts: list[str] = []
            for i, (png_bytes, _w, _h) in enumerate(png_pages):
                text = await _ocr_single(client, png_bytes, "image/png")
                page_texts.append(text)
                logger.info("glm_ocr_page_done", page=i + 1, total=len(png_pages))
            combined = "\n\n---\n\n".join(page_texts)
            return GLMOCRResult(md_results=combined, num_pages=len(png_pages))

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
      - "paddleocr-vl": PaddleOCR-VL only (VLM — text + bboxes in one pass).
    """
    engine = settings.ocr_engine

    # ── PaddleOCR-VL ─────────────────────────────────────────────────
    if engine == "paddleocr-vl":
        try:
            return run_paddle_ocr_vl(file_bytes, mime_type)
        except Exception as e:
            logger.warning("paddleocr_vl_failed_falling_back_to_dual", error=str(e))
            engine = "dual"  # Fall through to dual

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
            paddle_pages = run_paddle_ocr(file_bytes, mime_type)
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

    # Run PaddleOCR (sync, CPU/GPU)
    try:
        paddle_pages = run_paddle_ocr(file_bytes, mime_type)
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
