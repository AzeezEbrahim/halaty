"""Models for vision verification layer (Layer 3b)."""

from pydantic import BaseModel


class VisionLabResult(BaseModel):
    """Lab result extracted by vision model from document image."""

    test_name: str
    value: float | None = None
    unit: str | None = None
    ref_min: float | None = None
    ref_max: float | None = None
    is_abnormal: bool = False


class VisionMedication(BaseModel):
    """Medication extracted by vision model."""

    name: str
    dosage: str | None = None
    frequency: str | None = None


class VisionVital(BaseModel):
    """Vital sign extracted by vision model."""

    type: str
    value: float | None = None
    unit: str | None = None


class VisionVerification(BaseModel):
    """Complete vision verification result."""

    is_medical: bool = True
    document_type: str | None = None
    quality_score: int = 5  # 1 (unreadable) to 5 (perfect)
    quality_notes: str | None = None
    dates_found: list[str] = []
    multi_date_warning: bool = False
    lab_results: list[VisionLabResult] = []
    medications: list[VisionMedication] = []
    vital_signs: list[VisionVital] = []
