# Halaty AI Service v2

Deterministic-first medical document extraction pipeline with RAG chat.

## Architecture

```
Upload → Prefill (sync, <3s) → User confirms → Full Pipeline (async worker)
```

**Philosophy**: Regex/rules handle known patterns, canonical catalog handles known entities, LLM only resolves unknowns. LLM never writes final data — only suggests candidates.

### Pipeline Flow

```mermaid
flowchart LR
    A[Download] --> B[Text Extract / OCR]
    B --> C[Preprocess]
    C --> D[Segment]
    D --> E[Extract: Regex + LLM]
    E --> F[Canonical Map]
    F --> G[Normalize]
    G --> H[Validate]
    H --> I[Save to DB]
    I --> J[Embeddings]
```

### Extraction Strategy (Hybrid)

Regex and LLM run **in parallel** on the full text:

| Source | Base Confidence | When Used |
|--------|----------------|-----------|
| Regex only | 0.50 | Known table/colon/flag patterns |
| LLM only | 0.35 | Unusual formats, edge cases |
| Both agree | 0.65 | Cross-validated — highest trust |

### Canonical Mapping (Tiered)

1. **Exact synonym** — O(1) dict lookup from `canonical_catalog.json` (87 labs, 104 meds, 150 diagnoses)
2. **Fuzzy match** — Levenshtein distance ≤ 2, term length > 4
3. **LLM fallback** — Strict JSON response, cached in `terminology_cache`
4. **Unmapped** — Flagged for review (`needs_review = true`)

### Confidence Scoring

```
base = 0.50 (regex) | 0.35 (llm) | 0.65 (both)
+ 0.20 exact mapping
+ 0.10 fuzzy mapping
+ 0.05 has reference range
+ 0.05 has source text
+ 0.05 numeric value
- 0.15 missing unit (lab results)
- 0.20 placeholder value (0.0 with raw text)
- 0.10 unmapped

Tiers: ≥0.85 HIGH | 0.60–0.84 MEDIUM | <0.60 LOW (needs review)
```

## Directory Structure

```
services/ai-v2/
├── app/
│   ├── main.py                     # FastAPI app
│   ├── worker.py                   # LISTEN/NOTIFY background worker
│   ├── config.py                   # Pydantic Settings
│   ├── dependencies.py             # Auth (API key + JWT)
│   ├── api/
│   │   ├── router.py               # Central router
│   │   ├── health.py               # GET /health
│   │   ├── documents.py            # POST /documents/prefill, /process, GET /status
│   │   └── chat.py                 # POST /chat, conversations CRUD
│   ├── models/
│   │   ├── common.py               # BBox, CharInterval, SourceReference
│   │   ├── entities.py             # RawEntity → MappedEntity → NormalizedEntity → ValidatedEntity
│   │   ├── pipeline.py             # PreprocessResult, Segment, ValidationResult, PipelineResult
│   │   ├── documents.py            # Request/Response models
│   │   └── chat.py                 # Chat models
│   ├── pipeline/
│   │   ├── orchestrator.py         # Sequences all stages, reports progress
│   │   ├── preprocessor.py         # Text cleaning, quick LLM prefill, regex metadata
│   │   ├── segmenter.py            # Section detection (table/header/list/paragraph)
│   │   ├── extractor.py            # Regex + LLM hybrid extraction
│   │   ├── canonical_mapper.py     # exact → fuzzy → LLM → unmapped
│   │   ├── normalizer.py           # Unit conversion, abnormal/critical detection
│   │   ├── validator.py            # Confidence scoring, review flags
│   │   └── embedder.py             # RAG embedding generation
│   ├── services/
│   │   ├── readers.py              # Text extraction (PyMuPDF, python-docx, txt)
│   │   ├── ocr.py                  # OCR (GLM self-hosted → Z.AI → Gemini)
│   │   ├── text_extract.py         # Text extraction wrapper
│   │   ├── word_positions.py       # Word-level bbox for document viewer
│   │   ├── supabase_client.py      # Supabase REST client (PostgREST)
│   │   ├── llm_client.py           # Multi-provider LLM (GLM/OpenAI/Kimi)
│   │   ├── chat_service.py         # RAG chat service
│   │   └── embedding_service.py    # Gemini embeddings (768d)
│   ├── data/
│   │   ├── canonical_catalog.json  # 87 lab tests with LOINC, synonyms, ranges
│   │   ├── atc_mappings.json       # 104 medications with ATC codes
│   │   └── icd_mappings.json       # 150 diagnoses with ICD-10 codes
│   └── prompts/
│       ├── extraction.py           # LLM extraction + prefill prompts
│       ├── mapping.py              # Canonical mapping prompt
│       └── chat.py                 # RAG system prompt
├── tests/
├── Dockerfile                      # API container
├── Dockerfile.worker               # Worker container
├── Dockerfile.ocr                  # GLM-OCR vLLM (self-hosted 0.9B GPU)
├── docker-compose.yml              # 3 containers
├── pyproject.toml
├── .env.example
└── .dockerignore
```

## API Endpoints

| Endpoint | Auth | Sync/Async | Purpose |
|----------|------|------------|---------|
| `GET /health` | None | Sync | Health check (GLM-OCR + Supabase) |
| `POST /documents/prefill` | API key | Sync | AI field suggestions (<3s) |
| `POST /documents/process` | API key | Async | Start full extraction (returns job_id) |
| `GET /documents/{id}/status` | API key | Sync | Poll job progress |
| `POST /chat` | JWT | Sync | RAG chat message |
| `GET /chat/conversations` | JWT | Sync | List conversations |
| `GET /chat/conversations/{id}/messages` | JWT | Sync | Message history |

## File Routing

| Format | Method | Tool |
|--------|--------|------|
| PDF | Text extract (PyMuPDF) → fallback OCR | `readers.py` → `ocr.py` |
| DOCX | Text extract (python-docx) | `readers.py` |
| TXT/CSV/HTML | Direct read | `readers.py` |
| JPG/PNG/WEBP/etc. | OCR only | `ocr.py` |

### OCR Fallback Chain

1. **GLM-OCR self-hosted** — vLLM serving `zai-org/GLM-OCR` (0.9B) on GPU
2. **GLM-OCR via Z.AI** — API fallback if self-hosted unavailable
3. **Gemini Vision** — Final fallback via Google API

## Regex Patterns

Lab results (4 patterns):
- `P1`: Spaced columns: `TestName    12.5    K/uL    (4.5-11.0)`
- `P2`: Colon-separated: `TestName : 12.5 K/uL`
- `P3`: H/L flag: `TestName    12.5    H    4.5-11.0`
- `P_AR`: Arabic: right-to-left lab patterns

Vital signs: BP (`120/80 mmHg`), HR, Temp, SpO2, RR
Medications: Name + dosage + frequency patterns

## Canonical Catalog Structure

Each entry in `canonical_catalog.json`:
```json
{
  "canonical_name": "WBC",
  "type": "lab",
  "loinc_code": "6690-2",
  "canonical_unit": "K/uL",
  "unit_type": "numeric",
  "category": "CBC",
  "synonyms": ["WBC", "White Blood Cells", "Leukocytes", ...],
  "unit_conversions": {"x10^9/L": 1.0},
  "normal_ranges": {"default": [4.0, 11.0]}
}
```

- 87 lab tests (81 numeric, 6 qualitative)
- 80 with default reference ranges
- Multi-language synonyms (English, Arabic, French)

## Docker Setup

3 containers:

```bash
# Build and start all services
docker compose up --build

# Start with GPU for GLM-OCR
docker compose up --build  # requires nvidia-container-toolkit
```

| Container | Port | Purpose |
|-----------|------|---------|
| `ai-api` | 8000 | FastAPI REST API |
| `ai-worker` | — | Background job processor |
| `glm-ocr` | 8080 | Self-hosted OCR (GPU) |

## Environment Variables

See `.env.example` for all variables. Key ones:

```bash
# Required
SUPABASE_URL=http://host.docker.internal:54321
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_JWT_SECRET=...
AI_SERVICE_API_KEY=...

# LLM providers (at least one required)
GLM_API_KEY=...
OPENAI_API_KEY=...

# Embeddings
GEMINI_API_KEY=...

# OCR (self-hosted)
GLM_OCR_BASE_URL=http://glm-ocr:8000/v1
```

## Database Schema

Migration: `supabase/schemas/supabase/10_ai_service_schema.sql`

### New columns (v2 additions)
- `documents.ai_suggestions` — jsonb with AI-suggested prefill fields
- `documents.ai_metadata` — Pipeline telemetry
- `medications.source_document_id` — Which document extracted this
- `medications.ai_suggested` / `user_confirmed` — Suggestion flow
- `extraction_sources.entity_id/entity_table/page_number/raw_text/confidence` — Enhanced provenance

### Tables
- `document_embeddings` — pgvector 768d HNSW
- `extraction_sources` — Entity provenance
- `diagnoses` — Extracted diagnosis entities with ICD-10 codes
- `conversations` / `chat_messages` — RAG chat
- `terminology_cache` — LLM result cache

## Running Locally

```bash
# Install dependencies
pip install -e ".[dev]"

# Run API
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Run worker (separate terminal)
python -m app.worker

# Run tests
pytest tests/ -v
```

## Medication Suggestion Flow

```
Pipeline extracts medications →
  Insert with ai_suggested=true, user_confirmed=false →
  Frontend shows with AI icon →
  User confirms/edits/removes →
  Only user_confirmed=true count for insights
```
