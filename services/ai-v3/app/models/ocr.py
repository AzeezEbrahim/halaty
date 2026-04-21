"""OCR models — PaddleOCR boxes, GLM-OCR results, merged output."""

from pydantic import BaseModel

from app.models.common import BoundingBox


class PaddleOCRBox(BaseModel):
    """Single text box detected by PaddleOCR."""

    text: str
    confidence: float
    bbox: BoundingBox
    # Polygon points from PaddleOCR (4 corners)
    polygon: list[list[float]] = []


class PaddleOCRPage(BaseModel):
    """PaddleOCR result for a single page."""

    page_index: int = 0
    boxes: list[PaddleOCRBox] = []
    page_width: float = 0
    page_height: float = 0


class GLMOCRResult(BaseModel):
    """Parsed GLM-OCR response (semantic text)."""

    md_results: str = ""
    num_pages: int = 1


class MergedOCRResult(BaseModel):
    """Merged output from PaddleOCR (bbox) + GLM-OCR (semantic text)."""

    text: str = ""
    num_pages: int = 1
    paddle_pages: list[PaddleOCRPage] = []
    glm_text: str = ""
    method: str = "merged"  # "paddle_only", "glm_only", "merged", "reader"
    model: str = ""  # Which LLM model was used for OCR (e.g. "glm-ocr", "gemini-2.0-flash")
