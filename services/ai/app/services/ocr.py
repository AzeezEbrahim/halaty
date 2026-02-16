import base64

import httpx
import structlog
from pydantic import BaseModel

from app.config import settings
from app.models.common import BoundingBox

logger = structlog.get_logger()

OCR_TIMEOUT = 180.0

# MIME types that vLLM can handle directly (images only, not PDFs)
_VLLM_IMAGE_MIME = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/tiff",
    "image/gif",
    "image/bmp",
}

# Gemini MIME types supported for vision
_GEMINI_SUPPORTED_MIME = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
    "image/tiff",
    "image/gif",
    "image/bmp",
}


class LayoutElement(BaseModel):
    """Single element from GLM-OCR layout_details."""

    index: int = 0
    label: str = "text"
    bbox_2d: list[float] = []
    content: str = ""
    height: float = 0
    width: float = 0


class PageInfo(BaseModel):
    width: float = 0
    height: float = 0


class OCRResult(BaseModel):
    """Parsed GLM-OCR response."""

    md_results: str = ""
    layout_details: list[list[LayoutElement]] = []
    page_info: list[PageInfo] = []
    num_pages: int = 1


def _pdf_to_png_pages(file_bytes: bytes) -> list[bytes]:
    """Convert a PDF to a list of PNG images (one per page) using PyMuPDF."""
    import fitz  # pymupdf

    doc = fitz.open(stream=file_bytes, filetype="pdf")
    pages: list[bytes] = []
    for page in doc:
        # Render at 200 DPI for good OCR quality
        pix = page.get_pixmap(dpi=200)
        pages.append(pix.tobytes("png"))
    doc.close()
    return pages


async def _glm_ocr_single_image(
    client: httpx.AsyncClient, image_bytes: bytes, mime_type: str = "image/png"
) -> str:
    """Send a single image to self-hosted GLM-OCR and return extracted text."""
    b64 = base64.b64encode(image_bytes).decode("utf-8")
    data_url = f"data:{mime_type};base64,{b64}"

    resp = await client.post(
        f"{settings.glm_ocr_base_url}/chat/completions",
        json={
            "model": "zai-org/GLM-OCR",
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
        raise RuntimeError(f"GLM-OCR error: {resp.status_code} - {resp.text}")

    data = resp.json()

    if "md_results" in data:
        return data["md_results"]

    if "choices" in data and data["choices"]:
        return data["choices"][0].get("message", {}).get("content", "")

    return ""


async def run_glm_ocr(file_bytes: bytes, mime_type: str) -> OCRResult:
    """Call self-hosted GLM-OCR via vLLM OpenAI-compatible API.

    vLLM only accepts images (not PDFs), so PDFs are converted to
    PNG images page-by-page using PyMuPDF before sending.
    """
    async with httpx.AsyncClient(timeout=OCR_TIMEOUT) as client:
        if mime_type == "application/pdf":
            # Convert PDF pages to PNG images
            png_pages = _pdf_to_png_pages(file_bytes)
            logger.info("glm_ocr_pdf_converted", num_pages=len(png_pages))

            page_texts: list[str] = []
            for i, png_bytes in enumerate(png_pages):
                text = await _glm_ocr_single_image(client, png_bytes)
                page_texts.append(text)
                logger.info("glm_ocr_page_done", page=i + 1, total=len(png_pages))

            combined = "\n\n---\n\n".join(page_texts)
            return OCRResult(md_results=combined, num_pages=len(png_pages))

        elif mime_type in _VLLM_IMAGE_MIME:
            text = await _glm_ocr_single_image(client, file_bytes, mime_type)
            return OCRResult(md_results=text, num_pages=1)

        else:
            raise RuntimeError(f"Self-hosted GLM-OCR does not support MIME type: {mime_type}")


async def run_glm_ocr_zai(file_bytes: bytes, mime_type: str, api_key: str) -> OCRResult:
    """Call GLM-OCR via Z.AI hosted API (fallback when self-hosted unavailable)."""
    b64 = base64.b64encode(file_bytes).decode("utf-8")
    data_url = f"data:{mime_type};base64,{b64}"

    async with httpx.AsyncClient(timeout=OCR_TIMEOUT) as client:
        resp = await client.post(
            "https://api.z.ai/api/paas/v4/layout_parsing",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
            json={"model": "glm-ocr", "file": data_url},
        )

    if resp.status_code != 200:
        raise RuntimeError(f"GLM-OCR Z.AI error: {resp.status_code} - {resp.text}")

    data = resp.json()

    if data.get("error"):
        err = data["error"]
        raise RuntimeError(
            f"GLM-OCR error: {err.get('code')} - {err.get('message')}"
        )

    return _parse_native_response(data)


async def run_gemini_ocr(file_bytes: bytes, mime_type: str) -> OCRResult:
    """Fallback OCR using Gemini Vision API.

    Gemini 2.0 Flash handles document/image OCR well and is very cheap.
    No bounding box data — returns text-only OCRResult.
    """
    from google import genai

    if not settings.gemini_api_key:
        raise RuntimeError("Gemini API key not configured")

    if mime_type not in _GEMINI_SUPPORTED_MIME:
        raise RuntimeError(f"Gemini OCR does not support MIME type: {mime_type}")

    client = genai.Client(api_key=settings.gemini_api_key)

    # Upload inline data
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
    # Estimate page count from text length (rough heuristic)
    num_pages = max(1, len(text) // 3000)

    logger.info("gemini_ocr_complete", text_length=len(text), num_pages=num_pages)

    return OCRResult(md_results=text, num_pages=num_pages)


def _parse_native_response(data: dict) -> OCRResult:
    """Parse the native GLM-OCR response format with layout_details."""
    md_results = data.get("md_results", "")

    layout_details: list[list[LayoutElement]] = []
    raw_layout = data.get("layout_details", [])
    for page_elements in raw_layout:
        page = []
        for elem in page_elements:
            page.append(
                LayoutElement(
                    index=elem.get("index", 0),
                    label=elem.get("label", "text"),
                    bbox_2d=elem.get("bbox_2d", []),
                    content=elem.get("content", ""),
                    height=elem.get("height", 0),
                    width=elem.get("width", 0),
                )
            )
        layout_details.append(page)

    page_info: list[PageInfo] = []
    raw_info = data.get("data_info", {})
    for p in raw_info.get("pages", []):
        page_info.append(PageInfo(width=p.get("width", 0), height=p.get("height", 0)))

    num_pages = raw_info.get("num_pages", max(1, len(layout_details)))

    # If md_results is empty, reconstruct from layout_details
    if not md_results and layout_details:
        parts = []
        for page in layout_details:
            for elem in page:
                if elem.content:
                    parts.append(elem.content)
        md_results = "\n\n".join(parts)

    return OCRResult(
        md_results=md_results,
        layout_details=layout_details,
        page_info=page_info,
        num_pages=num_pages,
    )


def get_bounding_boxes(ocr_result: OCRResult) -> list[tuple[int, BoundingBox, str]]:
    """Extract all bounding boxes from OCR result.

    Returns list of (page_idx, BoundingBox, content) tuples.
    """
    boxes = []
    for page_idx, page in enumerate(ocr_result.layout_details):
        has_info = page_idx < len(ocr_result.page_info)
        page_w = (
            ocr_result.page_info[page_idx].width
            if has_info
            else 1.0
        )
        page_h = (
            ocr_result.page_info[page_idx].height
            if has_info
            else 1.0
        )
        for elem in page:
            if len(elem.bbox_2d) >= 4:
                bbox = BoundingBox(
                    page=page_idx,
                    x1=elem.bbox_2d[0],
                    y1=elem.bbox_2d[1],
                    x2=elem.bbox_2d[2],
                    y2=elem.bbox_2d[3],
                    page_width=page_w,
                    page_height=page_h,
                )
                boxes.append((page_idx, bbox, elem.content))
    return boxes
