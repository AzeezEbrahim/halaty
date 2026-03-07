# Halaty AI Pipeline v3

Medical document extraction pipeline with dual OCR, two-stage extraction, deterministic normalization, and embedding-based canonical mapping.

## Architecture

```
Upload
  |
  +---> FAST PATH (prefill.py) --- regex-first, Gemini Flash fallback --- <3s
  |
  +---> BACKGROUND (orchestrator.py — Prefect flow, dashboard at :4200):
        Layer 1: Ingestion        (5-10%)   -- file routing, text extraction, OCR flagging
        Layer 2: Dual OCR         (10-30%)  -- PaddleOCR (bbox) + GLM-OCR (semantic), merge
        Layer 3: Extraction       (30-55%)  -- LangExtract -> grounding -> Instructor
        Layer 4: Canonical Map    (55-70%)  -- alias -> embedding similarity -> LLM arbitration
        Layer 4b: Targeted Vision (70-78%)  -- per-page vision for Tier 3/unmapped labs only
        Layer 5: Normalization    (78-85%)  -- deterministic unit conversion
        Layer 6: Embedding        (85-95%)  -- document + row + transcript level
        Save + Complete           (95-100%) -- save_extraction_results() + notify user
```

## Entity Types

5 types: `lab_results`, `medications`, `vital_signs`, `diagnoses`, `metadata`

## Key Components

- **Dual OCR**: PaddleOCR provides bounding box ground truth; GLM-OCR provides semantic text. Merged result has GLM text with PaddleOCR boxes for source grounding.
- **Two-Stage Extraction**: LangExtract (Stage A) does entity extraction with char_interval grounding. Instructor (Stage B) structures output into Pydantic models with validation.
- **Deterministic Normalization**: ~60 lab test conversion tables (no LLM). Handles unit conversion, normal range lookup, abnormal/critical detection.
- **3-Tier Canonical Mapping**: (1) Exact alias match (instant), (2) Embedding similarity >= 0.85 auto-accept, (3) LLM arbitration for 0.65-0.85, (4) Create new concept < 0.65.
- **Three-Level Embeddings**: Raw text chunks (document), canonical facts (row), transcript summary (document-level).

## Setup

```bash
# 1. Copy env and configure
cp .env.example .env

# 2. Install dependencies
pip install -e .

# 3. Start AI infrastructure (Ollama + LiteLLM + Redis + Prefect)
cd ../litellm && docker compose up -d

# 4. Seed canonical concepts (run once)
python -m app.seed.run_seed

# 5. Start the service
uvicorn app.main:app --host 0.0.0.0 --port 8000

# 6. Start the background worker
python -m app.worker
```

## Environment Variables

See `.env.example` for all configuration options.

### Required
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`
- `AI_SERVICE_API_KEY`
- `LITELLM_URL`, `LITELLM_API_KEY` (LiteLLM proxy must be running)
- `GEMINI_API_KEY` (read by LiteLLM via `env_file`, not by ai-v3 directly)

### Optional
- Ollama for local GLM-OCR (included in `services/infra/docker-compose.yml`, starts automatically)
- GLM/Zhipu (`GLM_API_KEY` for cloud GLM-OCR fallback)
- PaddleOCR GPU (`PADDLEOCR_USE_GPU=true`)

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/documents/process` | Trigger full pipeline processing |
| GET | `/api/v1/documents/{id}/status` | Get processing status + layer progress |
| POST | `/api/v1/documents/prefill` | Fast regex+LLM prefill (<3s) |
| POST | `/api/v1/documents/fix-lab-result` | AI re-verify single lab result |
| POST | `/api/v1/documents/fix-lab-results-batch` | AI re-verify multiple lab results |
| POST | `/api/v1/documents/deep-analyze` | Full-doc vision verification (on-demand) |
| POST | `/api/v1/documents/renormalize-lab-result` | Re-normalize after manual edit |
| POST | `/api/v1/documents/renormalize-lab-results-batch` | Batch re-normalization |
| POST | `/api/v1/chat` | AI chat assistant |
| GET | `/api/v1/health` | Service health check |

## Database

v3 adds one new table: `canonical_concepts` (in `supabase/schemas/core/22_canonical_concepts.sql`).

All other tables are reused as-is from the existing schema. The `save_extraction_results()` function is called with the same signature as v1/v2.

## OCR Fallback Chain

All OCR LLM calls route through LiteLLM proxy, which handles fallbacks automatically:

1. **PaddleOCR** (always runs for bbox, local Python — not through LiteLLM)
2. **GLM-OCR** via LiteLLM → `glm-ocr-local` (Ollama) → `glm-ocr-cloud` (Zhipu) → `gemini-flash`
3. If all fail: pipeline continues with PaddleOCR text only (no semantic OCR)

## Extraction Fallback

1. **LangExtract** (Stage A) -> **Instructor** (Stage B) -- full pipeline with grounding
2. If LangExtract fails: **Instructor only** -- structured extraction without grounding
3. If Instructor fails after 2 retries: mark document as failed
