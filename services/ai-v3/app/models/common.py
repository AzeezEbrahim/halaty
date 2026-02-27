from pydantic import BaseModel, Field


class BoundingBox(BaseModel):
    """Bounding box on a document page."""

    page: int = Field(ge=0, description="0-indexed page number")
    x1: float = Field(ge=0)
    y1: float = Field(ge=0)
    x2: float = Field(ge=0)
    y2: float = Field(ge=0)
    page_width: float = Field(gt=0)
    page_height: float = Field(gt=0)


class CharInterval(BaseModel):
    """Character interval in extracted text."""

    start: int = Field(ge=0)
    end: int = Field(gt=0)
    text: str = ""


class SourceReference(BaseModel):
    """Source location for an extracted entity."""

    source_type: str = Field(description="'bounding_box' or 'char_interval'")
    bounding_box: BoundingBox | None = None
    char_interval: CharInterval | None = None


class CodeMapping(BaseModel):
    """Standard code mapping for a medical term."""

    code: str
    code_system: str = Field(description="LOINC, ATC, or ICD-10")
    display_name: str
    confidence: float = Field(ge=0.0, le=1.0)
