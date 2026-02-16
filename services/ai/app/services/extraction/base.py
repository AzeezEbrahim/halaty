from abc import ABC, abstractmethod

from app.models.health_data import HealthDataExtraction
from app.services.ocr import OCRResult


class ExtractionPipeline(ABC):
    """Abstract base class for extraction flows."""

    @abstractmethod
    async def extract(
        self,
        file_bytes: bytes,
        mime_type: str,
        ocr_result: OCRResult | None = None,
        llm_provider: str | None = None,
    ) -> HealthDataExtraction:
        """Extract health data from a document.

        Args:
            file_bytes: Raw file content.
            mime_type: MIME type of the file.
            ocr_result: Pre-computed OCR result (optional, avoids re-running OCR).
            llm_provider: Which LLM provider to use.

        Returns:
            HealthDataExtraction with all extracted entities.
        """
        ...
