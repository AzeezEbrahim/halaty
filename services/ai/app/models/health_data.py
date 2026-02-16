from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.models.common import CodeMapping, SourceReference

# Must match packages/types/src/records.ts VITAL_TYPES
VITAL_TYPES = [
    "blood_pressure",
    "heart_rate",
    "temperature",
    "respiratory_rate",
    "oxygen_saturation",
    "weight",
    "height",
    "bmi",
]
VitalType = Literal[
    "blood_pressure",
    "heart_rate",
    "temperature",
    "respiratory_rate",
    "oxygen_saturation",
    "weight",
    "height",
    "bmi",
]

# Must match medications_dosage_unit_valid constraint
DOSAGE_UNITS = ["mg", "g", "mcg", "ml", "IU", "tablet", "capsule", "drop", "puff", "patch", "unit"]
DosageUnit = Literal[
    "mg", "g", "mcg", "ml", "IU", "tablet", "capsule", "drop", "puff", "patch", "unit"
]

# Must match medications_frequency_valid constraint
FREQUENCIES = [
    "once_daily",
    "twice_daily",
    "three_times_daily",
    "four_times_daily",
    "every_4_hours",
    "every_6_hours",
    "every_8_hours",
    "every_12_hours",
    "once_weekly",
    "as_needed",
]
Frequency = Literal[
    "once_daily",
    "twice_daily",
    "three_times_daily",
    "four_times_daily",
    "every_4_hours",
    "every_6_hours",
    "every_8_hours",
    "every_12_hours",
    "once_weekly",
    "as_needed",
]


class ExtractedLabResult(BaseModel):
    """A lab test result extracted from a document."""

    test_name: str = Field(min_length=1, max_length=255)
    test_code: CodeMapping | None = None
    value: float
    unit: str = Field(min_length=1)
    reference_min: float | None = None
    reference_max: float | None = None
    is_abnormal: bool = False
    is_critical: bool = False
    extraction_confidence: float = Field(ge=0.0, le=1.0, default=0.85)
    source_text: str = ""
    source: SourceReference | None = None
    # Normalization fields (filled by normalizer)
    canonical_name: str | None = None
    canonical_unit: str | None = None
    normalized_value: float | None = None
    raw_value_text: str | None = None
    mapping_method: str | None = None
    category: str | None = None


class ExtractedVitalSign(BaseModel):
    """A vital sign measurement extracted from a document."""

    vital_type: VitalType
    value_primary: float
    value_secondary: float | None = None
    unit: str = Field(min_length=1)
    source_text: str = ""
    source: SourceReference | None = None


class ExtractedMedication(BaseModel):
    """A medication extracted from a document."""

    name: str = Field(min_length=1, max_length=255)
    medication_code: CodeMapping | None = None
    dosage_amount: float | None = Field(default=None, gt=0)
    dosage_unit: DosageUnit | None = None
    frequency: Frequency | None = None
    source_text: str = ""
    source: SourceReference | None = None

    @model_validator(mode="after")
    def dosage_both_or_neither(self):
        has_amount = self.dosage_amount is not None
        has_unit = self.dosage_unit is not None
        if has_amount != has_unit:
            # If only one is present, clear both to match DB constraint
            self.dosage_amount = None
            self.dosage_unit = None
        return self


class ExtractedDiagnosis(BaseModel):
    """A diagnosis extracted from a document."""

    name: str = Field(min_length=1, max_length=255)
    diagnosis_code: CodeMapping | None = None
    date: str | None = None
    source_text: str = ""
    source: SourceReference | None = None


class HealthDataExtraction(BaseModel):
    """Complete extraction result from a document."""

    lab_results: list[ExtractedLabResult] = []
    vital_signs: list[ExtractedVitalSign] = []
    medications: list[ExtractedMedication] = []
    diagnoses: list[ExtractedDiagnosis] = []
    summary: str = ""
    extracted_text: str = ""
    document_type: str = "Unknown"
    page_count: int = 1
    visualization_html: str | None = None
