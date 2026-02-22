# Halaty AI Service

Standalone Python AI service for the Halaty health records SaaS platform. Replaces the inline AI logic previously in the Next.js app (`apps/web/lib/ai/ocr.ts`) and adds medical terminology normalization, RAG chat with health records, and source referencing with bounding boxes.

## What This Service Does

1. **Text extraction** -- For PDFs, both direct text extraction (PyMuPDF, instant/free/100% accurate) and OCR (visual scan for images/charts) run in parallel. DOCX/TXT are extracted directly. Images go through OCR only.
2. **Entity extraction** -- Two pipelines extract structured health data (lab results, vital signs, medications, diagnoses): **Flow A** uses GLM-4.7 for structured JSON extraction, **Flow B** uses langextract with Gemini 2.5 Flash for character-level provenance.
3. **Medical terminology normalization** -- Maps extracted test names to canonical names with LOINC/ATC/ICD codes via static catalog lookup + LLM fallback.
4. **RAG chat** -- Users chat with their health records. Queries are embedded via Gemini text-embedding-004, matched against document embeddings via pgvector (768d HNSW cosine), and answered by an LLM with citations.
5. **Source referencing** -- Every extracted entity carries a bounding box (page coordinates) and character interval (text offset), enabling the frontend to highlight where data came from.

## Architecture

```
[Next.js on Vercel]  --HTTP-->  [Python AI Service]  --SQL-->  [Supabase PostgreSQL]
                                      |                           + pgvector (768d)
                                      |                           + Storage
                                      |
                                      +-- Text Extraction Layer
                                      |     PyMuPDF (embedded text) + OCR (visual scan)
                                      |     Both run in parallel for PDFs
                                      |
                                      +-- OCR Fallback Chain
                                      |     1. GLM-OCR self-hosted (vLLM on GPU)
                                      |     2. Z.AI hosted API
                                      |     3. Gemini 2.0 Flash
                                      |
                                      +-- Entity Extraction Layer
                                      |     Flow A: GLM-4.7 (structured JSON)
                                      |     Flow B: langextract (Gemini 2.5 Flash)
                                      |
                                      +-- Normalization Layer
                                      |     Static catalog → LLM fallback → unit conversion
                                      |
                                      +-- Embedding Layer
                                            Gemini text-embedding-004 (768d) → pgvector HNSW
```

Three processes run via Docker Compose:

| Container  | Role | Port |
|------------|------|------|
| `ai-api`   | FastAPI HTTP server (handles requests) | 8000 |
| `ai-worker`| Background job processor (runs extraction pipelines) | -- |
| `glm-ocr`  | Self-hosted [zai-org/GLM-OCR](https://huggingface.co/zai-org/GLM-OCR) (0.9B) via vLLM nightly (GPU required) | 8080 |

The API process receives extraction requests, creates a `processing_jobs` record, and sends a PostgreSQL `NOTIFY` (via parameterized `pg_notify()` to prevent SQL injection). The worker picks up the job via `LISTEN/NOTIFY` (with 30s polling fallback), auto-reconnects on connection loss with exponential backoff (1s -> 60s), and runs the full pipeline.

## Project Structure

```
services/ai/
+-- pyproject.toml              # Python 3.11+, all dependencies
+-- Dockerfile                  # API container
+-- Dockerfile.worker           # Worker container
+-- Dockerfile.ocr              # GLM-OCR container (vLLM nightly + transformers)
+-- docker-compose.yml          # All 3 containers
+-- .env.example                # All environment variables
+-- app/
|   +-- main.py                 # FastAPI app, CORS, structlog, lifespan
|   +-- worker.py               # Worker process (LISTEN/NOTIFY + polling)
|   +-- config.py               # Pydantic Settings (env vars)
|   +-- dependencies.py         # Auth: API key + JWT verification
|   +-- api/
|   |   +-- router.py           # Aggregates all route modules
|   |   +-- health.py           # GET /health
|   |   +-- extract.py          # POST /extract, GET /extract/{job_id}
|   |   +-- chat.py             # POST /chat, GET /chat/conversations
|   |   +-- terminology.py      # POST /terminology/normalize
|   +-- models/
|   |   +-- common.py           # BoundingBox, CharInterval, SourceReference
|   |   +-- health_data.py      # ExtractedLabResult, Medication, VitalSign, etc.
|   |   +-- extraction.py       # ExtractionRequest/Response
|   |   +-- chat.py             # ChatRequest/Response, Conversation, Message
|   +-- services/
|   |   +-- text_extract.py     # Direct text extraction (PDF via PyMuPDF, DOCX, TXT)
|   |   +-- ocr.py              # OCR chain (vLLM → Z.AI → Gemini)
|   |   +-- llm_client.py       # Multi-LLM client (GLM, OpenAI, Kimi)
|   |   +-- supabase_client.py  # Supabase REST client (service_role_key)
|   |   +-- chat_service.py     # RAG: embed query -> vector search -> LLM
|   |   +-- embedding_service.py# Text chunking + embedding generation
|   |   +-- extraction/
|   |   |   +-- base.py         # Abstract ExtractionPipeline
|   |   |   +-- flow_a.py       # Text -> LLM structured JSON extraction
|   |   |   +-- flow_b.py       # Text -> langextract (Gemini) + evidence fusion
|   |   |   +-- evidence_map.py # Text offset -> page bbox mapping
|   |   |   +-- confidence.py   # Confidence scoring + review policy
|   |   |   +-- pipeline.py     # Orchestrator (text+OCR -> extract -> normalize -> save)
|   |   +-- normalization/
|   |       +-- mapper.py       # Static canonical catalog lookup (O(1))
|   |       +-- unit_converter.py# Unit conversion (g/L->g/dL, mmol/L->mg/dL)
|   |       +-- llm_verifier.py # LLM fallback for unknown terms
|   |       +-- normalizer.py   # Hybrid pipeline: static -> LLM -> convert
|   +-- data/
|   |   +-- canonical_catalog.json  # 87 lab tests, LOINC codes, synonyms, units
|   |   +-- atc_mappings.json       # 104 medications, ATC codes
|   |   +-- icd_mappings.json       # 150 diagnoses, ICD-10 codes
|   +-- prompts/
|       +-- extraction.py       # LLM prompt for Flow A
|       +-- normalization.py    # LLM prompt for term verification
|       +-- chat.py             # System prompt for RAG assistant
+-- tests/
    +-- conftest.py             # Fixtures (sample OCR response, extraction result)
    +-- test_api/
    |   +-- test_health.py
    +-- test_services/
        +-- test_confidence.py
        +-- test_embedding.py
        +-- test_evidence_map.py
        +-- test_flow_a.py
        +-- test_normalization.py
```

## Text Extraction Strategy

For PDFs, **both** direct text extraction and OCR run in parallel. This ensures the LLM gets the richest possible input — accurate embedded text from PyMuPDF PLUS visual content (images, charts, scanned sections) from OCR.

```
PDF arrives
  |
  +-- PyMuPDF: extracts embedded/selectable text (instant, free, 100% accurate)
  +-- OCR chain: scans page images (GLM-OCR -> Z.AI -> Gemini)
  |
  v
Merge both -> combined text + bounding boxes -> LLM / langextract
```

### Why both?

A PDF can contain:
- **Selectable text** -- PyMuPDF extracts this perfectly. OCR might misread characters.
- **Embedded images** -- Charts, stamps, scanned sections within an otherwise digital PDF. PyMuPDF can't read these. OCR can.
- **Tables as images** -- Some hospital systems render lab tables as images. Only OCR catches these.

Running both is strictly better than either alone. The LLM naturally deduplicates any overlap.

### File type routing

| Format | Direct Text | OCR | Why |
|--------|:-----------:|:---:|-----|
| **PDF** | PyMuPDF | OCR chain | Both -- images in PDFs need OCR, text needs accuracy |
| **Image** (JPEG, PNG...) | -- | OCR chain | No embedded text to extract |
| **DOCX** | python-docx | -- | Binary format, OCR doesn't apply |
| **TXT, CSV** | UTF-8 decode | -- | Already plain text |

### Merge logic

When both direct text and OCR succeed (PDFs), they are merged into a single `OCRResult`:
- `md_results` = direct text + `--- OCR Visual Scan ---` + OCR text
- `layout_details` = from OCR (bounding boxes for source referencing)
- `page_info` = from OCR (page dimensions)

If OCR fails (all providers down), direct text alone is still used — strictly better than failing entirely.

## Extraction Pipelines

### Flow A: Text -> GLM-4.7 Structured Analysis

1. Download document from Supabase Storage
2. Extract text (direct + OCR in parallel for PDFs, OCR for images, direct for DOCX/TXT)
3. Merge results into combined text + bounding boxes
4. Build evidence map (character offsets -> page bboxes) when OCR provides layout data
5. Send text to GLM-4.7 with structured JSON prompt requesting all health entities
6. Parse JSON response into `HealthDataExtraction` model
7. Fuzzy-match each entity's `source_text` against OCR text to find char offset, resolve to page bbox via evidence map

**Model**: GLM-4.7 (configurable via `GLM_MODEL` env var). Falls back to OpenAI or Kimi if GLM is unavailable.

**Extracts:** lab results, vital signs, medications, diagnoses.

### Flow B: Text -> langextract (Gemini 2.5 Flash)

1. Same text extraction step as Flow A
2. Build evidence map (when OCR layout data is available)
3. Configure langextract with entity schemas and few-shot examples
4. langextract runs extraction using Gemini 2.5 Flash (configurable via `LANGEXTRACT_MODEL` env var)
5. langextract returns entities with character intervals
6. Evidence fusion: map char_interval -> page bbox via evidence map
7. Convert to `HealthDataExtraction` format

**Model**: Gemini 2.5 Flash by default (`model_id` passed to `lx.extract()`). Can be changed to `gemini-2.5-pro` for higher accuracy.

**Advantage:** Character-level provenance from langextract, fused with page-level bboxes from GLM-OCR.

### Evidence Map

The `EvidenceMap` bridges two coordinate systems:
- **langextract** returns `char_interval(start, end)` -- position in OCR text
- **GLM-OCR** returns `layout_details[page][element]{bbox_2d}` -- position on page

The map walks through `md_results` and `layout_details` in parallel, tracking character offsets, building a lookup from `(char_start, char_end) -> (page, bbox, page_width, page_height)`.

## Normalization

Extraction is unconstrained -- the LLM extracts ALL tests/values without limiting to known ones. Normalization runs AFTER extraction as a separate stage. Unknown tests are never discarded.

### Pipeline

```
Raw extracted term
  -> Static catalog lookup (canonical_catalog.json, O(1) synonym index)
  -> If miss: LLM fallback (verify_or_classify, cached in terminology_cache table)
  -> Unit conversion (g/L -> g/dL using catalog's unit_conversions map)
  -> Save with mapping_method: "static_map" | "llm_verified" | "unresolved"
```

### Data Files

| File | Entries | Content |
|------|---------|---------|
| `canonical_catalog.json` | 87 | Lab tests across 17 categories (CBC, Lipids, Liver, Thyroid, etc.) with LOINC codes, synonyms (including Arabic), unit conversions |
| `atc_mappings.json` | 104 | Medications across 16 categories with ATC codes and brand name synonyms |
| `icd_mappings.json` | 150 | Diagnoses across 17 categories with ICD-10 codes |

### Dual Raw/Normalized Storage

Lab results are saved with both raw and normalized values:

| Column | Purpose |
|--------|---------|
| `test_name` | Raw name as extracted from document |
| `value` | Numeric value in original units |
| `unit` | Original unit from document |
| `canonical_name` | Standardized name for chart grouping (NULL if unresolved) |
| `canonical_unit` | Standardized unit for chart axis |
| `normalized_value` | Value converted to canonical units |
| `raw_value_text` | Original text (handles ">200", "positive", etc.) |
| `mapping_method` | How it was mapped: `static_map`, `llm_verified`, `unresolved` |
| `category` | Test category for UI grouping (CBC, Lipids, etc.) |

Charts use: `canonical_name` for grouping, `COALESCE(normalized_value, value)` for Y-axis, `canonical_unit` for axis labels.

## Confidence Scoring

Every extracted entity gets an `extraction_confidence` score (0.00-1.00).

| Tier | Confidence | Action |
|------|-----------|--------|
| High | >= 0.85 | Auto-save, trusted |
| Medium | 0.60-0.84 | Save with `needs_review = true` |
| Low | < 0.60 | Manual review queue |
| Conflict | Two flows disagree | Flag for review |

Heuristic adjustments for lab results:
- +0.05 if reference range present
- +0.05 if source reference found
- -0.15 if no unit
- -0.20 if value is zero
- -0.30 if test name is single character
- Non-numeric values (e.g. "positive", "negative", ">200") start at 0.50 confidence. The numeric `value` is set to 0.0 and the original text is preserved in `raw_value_text`.

## Embeddings and RAG Chat

Two types of embeddings are generated per document:

1. **Text chunk embeddings** -- Split OCR text into ~512 token overlapping chunks
2. **Canonical fact embeddings** -- Structured sentences per entity, e.g. `"Hemoglobin: 14.2 g/dL (normal range 12.0-17.5, status: normal)"`

Both stored in `document_embeddings` table with HNSW vector index (cosine distance, 768 dimensions).

**Embedding model**: Gemini `text-embedding-004` (768 dimensions). Uses the same `GEMINI_API_KEY` as langextract and OCR fallback — no separate API key needed.

Embedding metadata includes: `chunk_type`, `document_type`, `document_title`, `document_date`. Canonical fact embeddings additionally include `entity_type` (lab_result, vital_sign, medication, diagnosis) and `category` (for lab results). This metadata enables chat citations to reference specific documents and entity types.

### Chat Flow

1. Embed user query using Gemini text-embedding-004
2. Call `match_document_embeddings()` RPC -- find top 10 relevant chunks for this profile
3. Assemble context: system prompt + retrieved chunks (with document titles/dates/pages) + conversation history + user message
4. LLM responds with citations in `[Document Title, Page X]` format
5. Save both messages to `chat_messages` with source references

## Authentication

Two auth mechanisms:

### 1. Service-to-Service (Extraction, Terminology)

Used when Next.js server actions call the Python service.

```
Authorization: Bearer <AI_SERVICE_API_KEY>
```

The API key is a shared secret between Next.js and Python. No user identity is passed in request bodies -- `user_id`/`profile_id` are derived from `document_id` via DB lookup.

### 2. User JWT (Chat)

Used when the frontend forwards the user's Supabase access token.

```
Authorization: Bearer <supabase_access_token>
```

The Python service decodes the JWT using `SUPABASE_JWT_SECRET` (HS256, audience="authenticated"), extracts the `sub` claim (auth UID), and resolves to internal `user_id` via DB lookup.

**Profile ownership**: Every chat and conversation endpoint calls `verify_profile_ownership(user_id, profile_id)` which queries `SELECT id FROM profiles WHERE id = ? AND user_id = ?`. If the profile doesn't belong to the authenticated user, the request is rejected with 403. This prevents users from querying another user's health records by passing a foreign `profile_id`.

## API Reference (Scalar)

Interactive API documentation is available at `/docs` in development (local Supabase or `LOG_LEVEL=DEBUG`). It uses [Scalar](https://scalar.com) instead of Swagger UI.

```
http://127.0.0.1:8000/docs
```

In production, `/docs` and `/openapi.json` are disabled -- the schema is not exposed publicly.

## API Endpoints

### `GET /health`

Health check. Returns status of GLM-OCR and Supabase connections.

```json
{"status": "ok", "service": "halaty-ai", "checks": {"glm_ocr": "ok", "supabase": "ok"}}
```

### `POST /extract` (API key auth)

Create an extraction job. Returns immediately with job ID (202 Accepted).

```json
// Request
{"document_id": "uuid", "extraction_flow": "flow_a", "llm_provider": "glm"}

// Response (202)
{"job_id": "uuid", "status": "pending"}
```

### `GET /extract/{job_id}` (API key auth)

Poll job status.

```json
{"job_id": "uuid", "status": "completed", "progress_percent": 100, "result": {...}, "error": null}
```

### `GET /extract/{job_id}/visualization` (API key auth)

Returns langextract interactive HTML visualization (Flow B only).

### `POST /chat` (User JWT auth)

Send a chat message, get RAG response with citations.

```json
// Request
{"profile_id": "uuid", "message": "What were my cholesterol levels?", "conversation_id": "uuid"}

// Response
{
  "conversation_id": "uuid",
  "response": "Your total cholesterol was 195 mg/dL [Blood Test, Page 2]...",
  "sources": [{"document_id": "...", "document_title": "Blood Test", "page": 2, ...}],
  "credits_remaining": 42
}
```

### `GET /chat/conversations?profile_id=uuid` (User JWT auth)

List conversations for a profile.

### `GET /chat/conversations/{id}/messages` (User JWT auth)

Get message history for a conversation.

### `POST /terminology/normalize` (API key auth)

Normalize a medical term.

```json
// Request
{"term": "Hgb", "category": "lab_result"}

// Response
{
  "original_term": "Hgb",
  "canonical_name": "Hemoglobin",
  "code": "718-7",
  "code_system": "LOINC",
  "category": "CBC",
  "canonical_unit": "g/dL",
  "mapping_method": "static_map",
  "confidence": 0.95
}
```

## Database Migration

The schema source is at `supabase/schemas/supabase/10_ai_service_schema.sql`. The generated migration is at `supabase/migrations/20260215000010_supa_ai_service_schema.sql`.

**Important:** Never edit files in `supabase/migrations/` directly — they are auto-generated by `pnpm db:build` from `supabase/schemas/`. See `supabase/migrations/README.md`.

It:

**Adds columns to existing tables:**
- `documents` + `extraction_flow`, `llm_provider`, `extraction_visualization`
- `lab_results` + `canonical_name`, `canonical_unit`, `normalized_value`, `raw_value_text`, `mapping_method`, `category`, `needs_review` + unique index `(document_id, test_name, test_date)`
- `vital_signs` + `needs_review` + unique index `(document_id, vital_type, measurement_date)`
- `medications` + `medication_code`

**Creates new tables:**
- `document_embeddings` -- vector(768) with HNSW index, chunk_text, metadata
- `conversations` -- user_id, profile_id, title
- `chat_messages` -- conversation_id, role, content, sources (jsonb)
- `extraction_sources` -- document_id, entity_type, bounding_box (jsonb), char_interval (jsonb)
- `terminology_cache` -- original_term, standard_name, code, source

**Creates RPC functions:**
- `match_document_embeddings(query_embedding, profile_id, threshold, count)` -- cosine similarity search
- `save_extraction_results(p_document_id, p_profile_id, p_extraction_data, p_extraction_flow, p_llm_provider)` -- atomic transactional save of all extraction results (document update + lab_results + vital_signs + medications + extraction_sources)

All tables have RLS enabled. Service role has full access. Users have scoped read access.

## Pydantic Model Constraints

These constraints match the existing Supabase DB CHECK constraints:

- `medications.frequency`: one of `once_daily`, `twice_daily`, `three_times_daily`, `four_times_daily`, `every_4_hours`, `every_6_hours`, `every_8_hours`, `every_12_hours`, `once_weekly`, `as_needed`, or NULL
- `medications.dosage_unit`: one of `mg`, `g`, `mcg`, `ml`, `IU`, `tablet`, `capsule`, `drop`, `puff`, `patch`, `unit`, or NULL
- `medications.dosage_amount`: must be > 0 or NULL (both amount+unit must be present together or both NULL)
- `medications.name`: 1-255 chars
- `lab_results.extraction_confidence`: 0.00-1.00
- `vital_signs.vital_type`: one of `blood_pressure`, `heart_rate`, `temperature`, `respiratory_rate`, `oxygen_saturation`, `weight`, `height`, `bmi`

## Setup

### Prerequisites

- Python 3.11+
- NVIDIA GPU with 12GB+ VRAM (for self-hosted GLM-OCR via vLLM) -- optional, digital PDFs and DOCX files work without a GPU
- Docker + NVIDIA Container Toolkit (if using GPU)
- Running Supabase instance (local or hosted)
- At least one LLM API key (GLM, OpenAI, or Kimi)
- Gemini API key (for langextract / Flow B / OCR fallback / embeddings)

Key Python dependencies: `pymupdf` (PDF text extraction + PDF-to-image conversion), `python-docx` (DOCX text extraction), `google-genai` (Gemini OCR + langextract + embeddings), `openai` (multi-LLM client for OpenAI-compatible APIs).

### NVIDIA Container Toolkit (required)

The `glm-ocr` container runs on GPU via vLLM. Docker needs the NVIDIA runtime to access the GPU.

```bash
# 1. Add the NVIDIA container toolkit repo
curl -fsSL https://nvidia.github.io/libnvidia-container/gpgkey \
  | sudo gpg --dearmor -o /usr/share/keyrings/nvidia-container-toolkit-keyring.gpg

curl -s -L https://nvidia.github.io/libnvidia-container/stable/deb/nvidia-container-toolkit.list \
  | sed 's#deb https://#deb [signed-by=/usr/share/keyrings/nvidia-container-toolkit-keyring.gpg] https://#g' \
  | sudo tee /etc/apt/sources.list.d/nvidia-container-toolkit.list

# 2. Install
sudo apt-get update && sudo apt-get install -y nvidia-container-toolkit

# 3. Configure Docker to use the NVIDIA runtime
sudo nvidia-ctk runtime configure --runtime=docker

# 4. Restart Docker
sudo systemctl restart docker
```

Verify GPU access:

```bash
docker run --rm --runtime=nvidia --gpus all nvidia/cuda:12.0.0-base-ubuntu22.04 nvidia-smi
```

If this prints your GPU info, you're ready.

### 1. Environment

```bash
cd services/ai
cp .env.example .env
# Edit .env with your actual values
```

Required env vars:
- `SUPABASE_URL` -- Supabase project URL. Use `http://host.docker.internal:54321` when running in Docker, `http://127.0.0.1:54321` when running locally.
- `SUPABASE_SERVICE_ROLE_KEY` -- Service role key (bypasses RLS)
- `SUPABASE_JWT_SECRET` -- JWT secret for verifying user tokens (from `supabase/config.toml` locally, or Supabase dashboard in production)
- `AI_SERVICE_API_KEY` -- Shared secret for service-to-service auth (you generate this)
- At least one LLM key: `GLM_API_KEY`, `OPENAI_API_KEY`, or `KIMI_API_KEY`
- `GEMINI_API_KEY` -- required for embeddings, langextract (Flow B), and OCR fallback

Optional env vars:
- `DATABASE_URL` -- Direct PostgreSQL connection string. Use `postgresql://postgres:postgres@host.docker.internal:54322/postgres` when running in Docker, `postgresql://postgres:postgres@127.0.0.1:54322/postgres` when running locally. If unset, derived from `SUPABASE_URL`.

### 2. Database Migration

```bash
# From the monorepo root, with Supabase running:
pnpm db:build   # Regenerate migrations from schema sources
pnpm db:reset   # Apply all migrations (resets local DB)
pnpm db:generate # Regenerate TypeScript types
```

### 3. Run with Docker Compose

```bash
docker compose up --build -d
```

This builds and starts all 3 containers:
- `ai-api` -- FastAPI server on port 8000
- `ai-worker` -- background job processor
- `glm-ocr` -- vLLM serving `zai-org/GLM-OCR` on GPU (port 8080)

The GLM-OCR container will download the model from HuggingFace on first run (~2GB). First startup takes a few minutes while the model loads into GPU memory.

**Docker networking note**: Inside Docker, containers cannot reach the host via `127.0.0.1`. The `.env` file uses `host.docker.internal` for `SUPABASE_URL` and `DATABASE_URL` when running with Docker Compose. The `docker-compose.yml` includes `extra_hosts: host.docker.internal:host-gateway` to enable this.

**Known issue -- CUDA compat conflict**: The vLLM nightly image ships CUDA compat libs for driver 575.x. If your host has a newer NVIDIA driver (e.g. 590.x), the container fails with `error 803: unsupported display driver / cuda driver combination`. The `Dockerfile.ocr` removes the conflicting compat libs. See [vllm-project/vllm#32373](https://github.com/vllm-project/vllm/issues/32373).

### 4. Run Locally (Development)

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

# Start API server
uvicorn app.main:app --reload --port 8000

# In another terminal, start the worker
python -m app.worker
```

Note: GLM-OCR must be running separately (either via Docker or the vLLM container) for extraction to work.

### 5. Next.js Integration

Add to `apps/web/.env.local`:

```
AI_SERVICE_URL=http://127.0.0.1:8000
AI_SERVICE_API_KEY=ai-service-api-key
```

The Next.js app uses `apps/web/lib/ai/client.ts` to call the Python service. When `AI_SERVICE_URL` and `AI_SERVICE_API_KEY` are set:

- `isAIServiceConfigured()` returns `true`
- `isAIAvailable()` returns `true` (even without legacy `GLM_API_KEY`/`OPENAI_API_KEY`)
- Document uploads route through `processDocumentViaPythonService()` instead of the legacy inline OCR pipeline
- Legacy `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` are **not needed** in `apps/web/.env.local` -- the Python service has its own LLM keys in `services/ai/.env`

## LLM Providers

The `MultiLLMClient` supports multiple providers via OpenAI-compatible APIs:

| Provider | Base URL | Config Keys |
|----------|----------|-------------|
| GLM (Z.AI) | `https://api.z.ai/api/coding/paas/v4` | `GLM_API_KEY`, `GLM_MODEL` |
| OpenAI | `https://api.openai.com/v1` | `OPENAI_API_KEY`, `OPENAI_MODEL` |
| Kimi (Moonshot) | `https://api.moonshot.cn/v1` | `KIMI_API_KEY`, `KIMI_MODEL` |

Priority order for auto-selection: GLM > OpenAI > Kimi. You can override per-request via `llm_provider` field.

### Gemini (google-genai SDK)

Gemini is handled separately via the `google-genai` SDK (not OpenAI-compatible). It powers three things:

| Use | Model | Config |
|-----|-------|--------|
| **langextract** (Flow B entity extraction) | Gemini 2.5 Flash | `LANGEXTRACT_MODEL` |
| **Embeddings** (RAG vector search) | text-embedding-004 | `EMBEDDING_MODEL` |
| **OCR fallback** (last resort) | Gemini 2.0 Flash | Hardcoded |

All three use the same `GEMINI_API_KEY`. No OpenAI API key is needed.

## Worker Process

The worker runs as a separate process (`python -m app.worker`) and processes extraction jobs:

1. Connects to PostgreSQL via asyncpg (using `DATABASE_URL` or derived from `SUPABASE_URL`)
2. Listens on `new_extraction_job` channel via `LISTEN`
3. On notification, atomically claims the job and runs the extraction pipeline
4. Polls every 30s as fallback for missed notifications
5. Detects broken connections (`InterfaceError`, `ConnectionDoesNotExistError`) and auto-reconnects with exponential backoff (1s -> 60s max)

### Idempotency

- **Atomic job claiming** via PostgREST conditional PATCH: `PATCH /processing_jobs?id=eq.{id}&status=eq.pending` with body `{"status":"processing"}`. If the response is empty (no rows updated), another worker already claimed it.
- Automatic reconnection with exponential backoff (1s → 60s) on connection loss
- `ON CONFLICT DO NOTHING` for lab results/vital signs/embeddings (via `Prefer: resolution=ignore-duplicates` header on Supabase REST API)
- Unique constraints: `(document_id, test_name, test_date)` on lab_results, `(document_id, vital_type, measurement_date)` on vital_signs
- **Transactional save** via `save_extraction_results` RPC -- all inserts (lab_results, vital_signs, medications, extraction_sources) happen in a single PostgreSQL transaction. If any insert fails, the entire save is rolled back.

## Text Extraction & OCR Strategy

The pipeline uses a tiered strategy to get text from documents as cheaply and accurately as possible:

### Direct Text Extraction (runs alongside OCR)

Handled by `text_extract.py`. Runs for all documents that have embedded text.

| Format | Library | Speed | Accuracy | Cost |
|--------|---------|-------|----------|------|
| PDF (digital) | PyMuPDF | ~10ms | 100% | Free |
| DOCX | python-docx | ~5ms | 100% | Free |
| TXT/CSV | stdlib | ~1ms | 100% | Free |

For PDFs, this runs **in parallel** with OCR — not instead of it. Both results are merged.

### OCR Chain (runs for PDFs and images)

Always runs for PDFs (to catch images/charts) and images (the only option).

| Priority | Provider | Endpoint | Cost | Bounding Boxes |
|----------|----------|----------|------|----------------|
| 1 | **Self-hosted GLM-OCR** | `glm-ocr:8000/v1` (vLLM on GPU) | ~$0.002/page (amortized GPU) | Yes |
| 2 | **Z.AI hosted API** | `api.z.ai` | Requires GLM_API_KEY credits | Yes |
| 3 | **Gemini 2.0 Flash** | Google AI API | ~$0.10/1M tokens (~$0.001/page) | No |

**Self-hosted GLM-OCR notes:**
- vLLM only accepts images, not PDFs. For scanned PDFs, PyMuPDF converts each page to a 200 DPI PNG image before sending to vLLM.
- Uses `max_tokens: 4096` (model context is 8192; the image consumes the rest).
- If self-hosted is unavailable (no GPU, container down, OOM), falls back to Z.AI.
- If Z.AI returns 429 (out of credits), falls back to Gemini.
- Gemini returns text-only (no bounding boxes), so extraction still works but without source coordinate mapping.
- If all three fail, the job fails with "All text extraction and OCR providers failed".

**GPU Memory (RTX 3060 12GB):** The docker-compose uses `--max-num-seqs 16 --gpu-memory-utilization 0.85` to fit within 12GB. If you get OOM errors, lower `--max-num-seqs` further or reduce `--gpu-memory-utilization`.

## Tests

```bash
source .venv/bin/activate
pytest tests/ -v
```

22 tests covering:
- Health API endpoint
- Confidence scoring heuristics
- Text chunking and canonical fact building
- Evidence map construction and lookup
- Flow A JSON parsing (valid, code block, invalid, partial)
- Normalization mapper (exact match, synonym, miss)
- Unit conversion

Tests use mocked env vars (no real Supabase/LLM calls needed).

## Logging

Uses `structlog` with PHI-safe practices:
- JSON renderer in production, console renderer in debug mode
- **`redact_phi` structlog processor** automatically replaces PHI-sensitive log fields (`fact`, `chunk_text`, `extracted_text`, `message`, `content`, `source_text`, `raw_value_text`, `summary`) with `[REDACTED]` before rendering
- Only logs IDs, status transitions, timing, and error codes

## Credits

AI credits are deducted after results are saved to the database:
- `AI_CREDITS_PER_EXTRACTION` (default: 3) per extraction
- `AI_CREDITS_PER_CHAT` (default: 1) per chat message

Credit deduction happens AFTER the save step. If deduction fails (e.g. insufficient credits), results are still preserved and a warning is logged -- the user keeps their extracted data. Uses the existing `deduct_ai_credits` RPC function in Supabase.
