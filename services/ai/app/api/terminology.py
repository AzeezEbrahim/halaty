"""Terminology normalization API endpoints."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.dependencies import verify_service_api_key
from app.services.normalization import mapper
from app.services.normalization.llm_verifier import verify_or_classify

router = APIRouter()


class NormalizeRequest(BaseModel):
    term: str
    category: str = "lab_result"
    context: str = ""


class NormalizeResponse(BaseModel):
    original_term: str
    canonical_name: str | None = None
    code: str | None = None
    code_system: str | None = None
    category: str | None = None
    canonical_unit: str | None = None
    mapping_method: str | None = None
    confidence: float = 0.0


@router.post("/normalize", response_model=NormalizeResponse)
async def normalize_term(
    request: NormalizeRequest,
    _api_key: str = Depends(verify_service_api_key),
):
    """Normalize a medical term to its canonical form."""
    # Try static lookup first
    entry = mapper.lookup(request.term)
    if entry:
        return NormalizeResponse(
            original_term=request.term,
            canonical_name=entry["canonical_name"],
            code=entry.get("loinc_code"),
            code_system="LOINC",
            category=entry.get("category"),
            canonical_unit=entry.get("canonical_unit"),
            mapping_method="static_map",
            confidence=0.95,
        )

    # LLM fallback
    result = await verify_or_classify(request.term, request.context)
    if result and result.get("canonical_name"):
        return NormalizeResponse(
            original_term=request.term,
            canonical_name=result["canonical_name"],
            code=result.get("loinc_code"),
            code_system="LOINC" if result.get("loinc_code") else None,
            mapping_method="llm_verified",
            confidence=result.get("confidence", 0.5),
        )

    return NormalizeResponse(
        original_term=request.term,
        mapping_method="unresolved",
        confidence=0.0,
    )
