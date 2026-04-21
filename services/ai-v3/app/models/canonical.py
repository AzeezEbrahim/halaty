"""Canonical mapping models."""

from pydantic import BaseModel


class CanonicalConcept(BaseModel):
    """A canonical concept from the database."""

    id: str
    concept_type: str  # "lab_test", "medication", "diagnosis", "vital_sign"
    canonical_name: str
    canonical_code: str | None = None
    code_system: str | None = None
    aliases: list[str] = []
    category: str | None = None
    canonical_unit: str | None = None
    metadata: dict = {}


class CanonicalMatch(BaseModel):
    """Result of canonical matching for an entity."""

    concept: CanonicalConcept | None = None
    similarity: float = 0.0
    method: str = "unmapped"  # "alias", "embedding", "llm", "unmapped"
    needs_review: bool = False


class NormalizedLabResult(BaseModel):
    """Lab result after unit normalization."""

    original_value: float | None = None
    normalized_value: float | None = None
    original_unit: str | None = None
    canonical_unit: str | None = None
    is_abnormal: bool = False
    is_critical: bool = False
    conversion_factor: float | None = None
