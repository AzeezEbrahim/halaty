# Halaty AI Pipeline v3

Medical document extraction pipeline with dual OCR, two-stage extraction, deterministic normalization, and embedding-based canonical mapping.

## Architecture

```
Upload
  |
  +---> FAST PATH (prefill.py) --- regex-first, Gemini Flash fallback --- <3s
  |
  +---> BACKGROUND (runner.py):
        Layer 1: Ingestion      (5-10%)   -- file routing, text extraction, OCR flagging
        Layer 2: Dual OCR       (10-30%)  -- PaddleOCR (bbox) + GLM-OCR (semantic), merge
        Layer 3: Extraction     (30-60%)  -- LangExtract -> grounding -> Instructor
        Layer 4: Normalization  (60-70%)  -- deterministic unit conversion
        Layer 5: Canonical Map  (70-85%)  -- alias -> embedding similarity -> LLM arbitration
        Layer 6: Embedding      (85-95%)  -- document + row + transcript level
        Save + Complete         (95-100%) -- save_extraction_results() + notify user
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

# 3. Seed canonical concepts (run once)
python -m app.seed.run_seed

# 4. Start the service
uvicorn app.main:app --host 0.0.0.0 --port 8000

# 5. Or start the background worker
python -m app.worker
```

## Environment Variables

See `.env.example` for all configuration options.

### Required
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`
- `AI_SERVICE_API_KEY`
- `GEMINI_API_KEY`

### Optional
- Ollama (`OLLAMA_ENABLED=true` for local GLM-OCR)
- GLM/Zhipu (`GLM_API_KEY` for cloud GLM-OCR fallback)
- PaddleOCR GPU (`PADDLEOCR_USE_GPU=true`)

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/documents/process` | Trigger full pipeline processing |
| GET | `/api/v1/documents/{id}/status` | Get processing status + layer progress |
| POST | `/api/v1/documents/prefill` | Fast regex+LLM prefill (<3s) |
| POST | `/api/v1/chat` | AI chat assistant |
| GET | `/api/v1/health` | Service health check |

## Database

v3 adds one new table: `canonical_concepts` (in `supabase/schemas/core/22_canonical_concepts.sql`).

All other tables are reused as-is from the existing schema. The `save_extraction_results()` function is called with the same signature as v1/v2.

## OCR Fallback Chain

1. **PaddleOCR** (always runs for bbox) + **GLM-OCR via Ollama** (if OLLAMA_ENABLED)
2. If Ollama unavailable: **GLM-OCR via Zhipu API** (if GLM_API_KEY set)
3. If both unavailable: **Gemini Flash** as OCR fallback
4. If all fail: pipeline continues with text-only extraction (no bounding boxes)

## Extraction Fallback

1. **LangExtract** (Stage A) -> **Instructor** (Stage B) -- full pipeline with grounding
2. If LangExtract fails: **Instructor only** -- structured extraction without grounding
3. If Instructor fails after 2 retries: mark document as failed
