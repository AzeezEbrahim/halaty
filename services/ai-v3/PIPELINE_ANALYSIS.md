# Halaty AI Pipeline — Complete Technical Analysis

> Auto-generated from source code analysis. Last updated: 2026-03-08.

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Infrastructure](#infrastructure)
- [Worker & Job System](#worker--job-system)
- [Layer 0: Prefill](#layer-0-prefill)
- [Layer 1: Ingestion](#layer-1-ingestion)
- [Layer 2: Dual OCR](#layer-2-dual-ocr)
- [Layer 2.5: Regex Preprocessing](#layer-25-regex-preprocessing)
- [Layer 3: Two-Stage Extraction](#layer-3-two-stage-extraction)
- [Layer 4: Canonical Mapping](#layer-4-canonical-mapping)
- [Layer 4b: Targeted Vision](#layer-4b-targeted-vision)
- [Layer 5: Normalization](#layer-5-normalization)
- [Layer 5b: Validation](#layer-5b-validation)
- [Layer 6: Embedding](#layer-6-embedding)
- [Post-Pipeline: Save & Notify](#post-pipeline-save--notify)
- [On-Demand Endpoints](#on-demand-endpoints)
- [Data Models](#data-models)
- [LLM Client & Routing](#llm-client--routing)
- [Source Grounding](#source-grounding)
- [Canonical Seed Data](#canonical-seed-data)
- [Configuration Reference](#configuration-reference)
- [File Map](#file-map)

---

## Architecture Overview

The pipeline processes uploaded medical documents (PDFs, images, DOCX) through 7 sequential layers to extract structured health data (lab results, medications, vital signs, diagnoses) with source grounding, canonical mapping, unit normalization, and RAG embeddings.

```
User uploads document
        |
        v
  [Next.js app] --POST /documents/process--> [ai-v3 FastAPI :8000]
        |                                            |
        |                                     Creates processing_job
        |                                     PG NOTIFY -> Worker
        |                                            |
        v                                            v
  [Poll /status]                          [Prefect @flow orchestrator]
        |                                    |
        |                          Layer 1: Ingestion (file routing)
        |                          Layer 2: Dual OCR (PaddleOCR + GLM-OCR)
        |                          Layer 2.5: Regex preprocessing
        |                          Layer 3: Extraction (LangExtract + Instructor)
        |                          Layer 4: Canonical mapping (alias/embed/LLM)
        |                          Layer 4b: Targeted vision (Tier 3 labs only)
        |                          Layer 5: Normalization + validation
        |                          Layer 6: Embedding (3-level RAG)
        |                          Save to DB + notify user
        |                                    |
        v                                    v
  [UI shows results]              [processing_job.status = completed]
```

### LLM Call Count Per Document

| Layer | LLM Calls | Model | Purpose |
|-------|-----------|-------|---------|
| Layer 2 | 1-N per page | `glm-ocr-local` | GLM-OCR vision (1 call per page) |
| Layer 3 | 2 | `gemini-flash` | LangExtract (Stage A) + Instructor (Stage B) |
| Layer 4 | 0-N | `gemini-flash` + `gemini-embedding` | Embedding batch + LLM arbitration (only for unmatched) |
| Layer 4b | 0-N | `gemini-flash` | Vision verification (only for Tier 3/unmapped labs) |
| Layer 5 | 0-1 | `gemini-flash` | Batch unit conversion (only for unknown conversions) |
| Layer 6 | 1 | `gemini-embedding` | Single batch embedding call for all chunks+facts |

**Best case** (all labs alias-matched, common units): ~N+4 calls (N pages OCR + 2 extraction + 1 canonical embed + 1 RAG embed)
**Worst case** (many unmapped labs, unknown units): ~2N+6+M calls (M = unmapped labs needing vision)

---

## Infrastructure

All LLM traffic flows through LiteLLM proxy. The infrastructure runs via Docker Compose in `services/infra/`.

### Docker Compose Services (`services/infra/docker-compose.yml`)

| Service | Image | Port | Purpose |
|---------|-------|------|---------|
| `ollama` | `ollama/ollama` | `:11434` (host network) | Local GLM-OCR vision model, NVIDIA GPU |
| `ollama-pull` | `ollama/ollama` | -- | One-shot: pulls `glm-ocr` model on first run |
| `litellm` | `litellm-database:main-latest` | `:4000` (host network) | Unified LLM gateway, dashboard at `/ui` |
| `redis` | `redis:7-alpine` | `:6379` (host network) | Embedding cache for LiteLLM |
| `prefect` | `prefecthq/prefect:3-latest` | `:4200` (host network) | Pipeline orchestration dashboard |

### LiteLLM Model Aliases (`services/infra/config.yaml`)

| Alias | Provider | Actual Model | Used For |
|-------|----------|-------------|----------|
| `gemini-flash` | Gemini | `gemini/gemini-3.1-flash-lite-preview` | Extraction, canonical, normalization, chat, vision |
| `gemini-flash-lite` | Gemini | `gemini/gemini-3.1-flash-lite-preview` | Prefill (fast/cheap) |
| `gemini-embedding` | Gemini | `gemini/gemini-embedding-001` | Canonical mapping vectors, RAG chunks (768 dims) |
| `glm-ocr-local` | Ollama | `ollama_chat/glm-ocr` | Primary OCR (local GPU) |
| `glm-ocr-cloud` | Zhipu | `openai/glm-ocr` | OCR fallback (cloud API) |

### Fallback Chains

```
glm-ocr-local  ->  glm-ocr-cloud  ->  gemini-flash
gemini-flash   ->  glm-ocr-cloud
gemini-flash-lite -> gemini-flash
```

### LiteLLM Features

- **Embedding cache**: Redis-backed, only caches `embedding` calls (not completions)
- **Spend tracking**: Per-user (`user` param passed on every call), stored in `litellm` database
- **HIPAA**: `turn_off_message_logging: true` -- message content never logged to DB
- **Retries**: 2 retries per request, 120s timeout, 60s cooldown after 3 fails

### Environment Variables

**`services/infra/.env`** (LiteLLM proxy):
```
LITELLM_MASTER_KEY=sk-halaty-local-dev
LITELLM_SALT_KEY=sk-halaty-salt-key
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/litellm
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
GEMINI_API_KEY=<your-key>
GLM_API_KEY=<optional>
GLM_BASE_URL=https://api.z.ai/api/coding/paas/v4
OLLAMA_BASE_URL=http://localhost:11434
```

**`services/ai-v3/.env`** (AI service):
```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_SERVICE_ROLE_KEY=<key>
SUPABASE_JWT_SECRET=<secret>
AI_SERVICE_API_KEY=<shared-with-nextjs>
LITELLM_URL=http://localhost:4000
LITELLM_API_KEY=sk-halaty-local-dev
MODEL_GEMINI_FLASH=gemini-flash
MODEL_GEMINI_FLASH_LITE=gemini-flash-lite
MODEL_EMBEDDING=gemini-embedding
MODEL_GLM_OCR=glm-ocr-local
OCR_ENGINE=dual
PADDLEOCR_LANG=en
PADDLEOCR_DET_MODEL=PP-OCRv5_server_det
PADDLEOCR_USE_GPU=false
PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True
LANGEXTRACT_PASSES=2
LANGEXTRACT_MAX_WORKERS=4
PREFILL_MAX_CHARS=3000
PREFILL_TIMEOUT_SECONDS=3.0
CANONICAL_HIGH_THRESHOLD=0.85
CANONICAL_MEDIUM_THRESHOLD=0.65
MAX_PAGES_PER_DOCUMENT=50
MAX_FILE_SIZE_MB=50
WORKER_POLL_INTERVAL_SECONDS=30
WORKER_MAX_CONCURRENT_JOBS=2
AI_CREDITS_PER_EXTRACTION=3
AI_CREDITS_PER_CHAT=1
HOST=0.0.0.0
PORT=8000
LOG_LEVEL=info
```

---

## Worker & Job System

**File**: `app/worker.py`

The worker is a standalone process (`python -m app.worker`) that listens for extraction jobs via PostgreSQL `LISTEN/NOTIFY` on channel `new_extraction_job`.

### Flow

1. **Startup**: Connects to PostgreSQL via `asyncpg`, warms up PaddleOCR models
2. **Job arrival**: PG NOTIFY payload = `job_id` from `processing_jobs` table
3. **Claim**: Atomically claims the job (`claim_processing_job`) to prevent races between workers
4. **Route**:
   - **Full pipeline** (no `start_from_layer`): Calls `extraction_pipeline_flow()` -- Prefect orchestrated
   - **Single-layer rerun** (has `start_from_layer`): Calls `run_single_layer()` -- bypasses Prefect
5. **Concurrency**: `asyncio.Semaphore(worker_max_concurrent_jobs)` gates parallel runs (default: 2)
6. **Fallback polling**: Every `worker_poll_interval_seconds` (30s), queries for `pending` jobs (in case NOTIFY was missed)
7. **Reconnection**: Exponential backoff (1s -> 60s) on connection loss
8. **Graceful shutdown**: SIGINT/SIGTERM sets `_shutdown` flag, exits after current jobs complete

### PHI Redaction

Both `worker.py` and `main.py` configure structlog with a `redact_phi` processor that replaces sensitive fields (`fact`, `chunk_text`, `extracted_text`, `message`, `content`, `source_text`, `raw_value_text`, `summary`) with `[REDACTED]` in all log output.

---

## Prefect Orchestration

**File**: `app/pipeline/orchestrator.py`

The full pipeline is a Prefect `@flow` named `document-extraction-pipeline` with 7 `@task`s. Each task has independent retry/timeout settings.

| Task | Retries | Retry Delay | Timeout | Tags |
|------|---------|-------------|---------|------|
| `layer-1-ingestion` | 0 | -- | 30s | pipeline, ingestion |
| `layer-2-ocr` | 2 | 5s | 120s | pipeline, ocr, gpu |
| `layer-3-extraction` | 1 | 3s | 180s | pipeline, extraction, llm |
| `layer-4-canonical` | 1 | 3s | 120s | pipeline, canonical, llm |
| `layer-4b-targeted-vision` | 1 | 5s | 120s | pipeline, vision, llm |
| `layer-5-normalization` | 1 | 2s | 60s | pipeline, normalization |
| `layer-6-embedding` | 2 | 5s | 120s | pipeline, embedding, llm |

All tasks use `cache_policy=NO_CACHE` (no Prefect result caching -- each run is unique).

The flow has a 600s (10 min) global timeout. Progress is tracked in the `processing_jobs` table via `_update_progress()`, reporting both `progress_percent` and structured `layer_statuses`/`layer_outputs`.

### Progress Tracking

| Layer | Progress % |
|-------|-----------|
| Download document | 5% |
| Ingestion | 10% |
| Dual OCR | 15-30% |
| Extraction | 30-55% |
| Canonical mapping | 55-70% |
| Targeted vision | 70-78% |
| Normalization | 78-85% |
| Embedding | 85-95% |
| Save + Complete | 95-100% |

---

## Layer 0: Prefill

**Files**: `app/pipeline/prefill.py`, `app/api/documents.py` (`/prefill` endpoint)

Called **before** the full pipeline -- runs when a user uploads a file to provide instant metadata suggestions (title, date, hospital, doctor, tags, type).

### Two Modes

**Quick mode** (`preprocess_quick`): Used by the `/prefill` API endpoint
1. Download file from Supabase Storage
2. Extract text: PyMuPDF reader -> PaddleOCR mobile -> GLM-OCR -> Gemini fallback (first page only)
3. Limit to `PREFILL_MAX_CHARS` (3000)
4. LLM call (`gemini-flash-lite`, max 1000 tokens, temp 0.1)
5. Post-verify: `_verify_in_text()` -- rejects hallucinated hospital/doctor names by checking if enough tokens appear in OCR text (50% token match threshold)
6. Timeout: 3 seconds total
7. Saves suggestions to `documents.ai_suggestions` JSONB column

**Full mode** (`preprocess_full`): Used during pipeline (Layer 2.5)
- Regex only, no LLM call
- `clean_text()`: NFKC normalization, strip control chars, collapse whitespace
- `detect_language()`: Arabic vs Latin character ratio in first 500 chars
- `detect_type()`: Pattern matching for Lab Report, Prescription, Physical Exam, Discharge Summary, Imaging Report
- `extract_hospital()`: First 10 lines, pattern `hospital|medical center|clinic|مستشفى|عيادة|مركز`
- `extract_doctor()`: First 2000 chars, pattern `Dr.` / `physician:` / `attending:` / `دكتور`
- `extract_date()`: Date extraction utility (from `app/utils/date_parser.py`)

### Valid Tags

Only 4 values accepted: `lab tests`, `medication`, `vital sign`, `diagnosis`

---

## Layer 1: Ingestion

**File**: `app/pipeline/layers/ingestion.py`

Routes files by MIME type and extracts embedded text when possible.

### File Type Handling

| MIME Type | Handler | Output |
|-----------|---------|--------|
| `application/pdf` | PyMuPDF (`fitz`) | Text + word-level bboxes (same format as PaddleOCR) |
| DOCX types | `python-docx` | Paragraph + table text |
| `text/plain`, `text/csv`, `text/html` | UTF-8/Latin-1 decode | Raw text |
| `image/*` (jpeg, png, webp, heic, tiff, gif, bmp) | Flagged for OCR | No text extraction |

In the Prefect orchestrator, **ingestion always returns `needs_ocr=True`** -- PaddleOCR handles all PDFs regardless of embedded text (more accurate than PyMuPDF extraction for medical documents).

### PyMuPDF Reader Details

For PDFs with embedded text:
- Extracts `page.get_text("text")` for text content
- Extracts `page.get_text("words", sort=True)` for word-level bounding boxes
- Creates `PaddleOCRPage` objects from word positions (same format as PaddleOCR output)
- Returns `MergedOCRResult` with `method="reader"`

### Pre-OCR Guards (in Orchestrator)

Before Layer 2 starts, the orchestrator checks:
- **File size**: Rejects files > `MAX_FILE_SIZE_MB` (50MB)
- **Page count**: Rejects PDFs > `MAX_PAGES_PER_DOCUMENT` (50 pages) -- checked with PyMuPDF before OCR burns GPU time

---

## Layer 2: Dual OCR

**File**: `app/pipeline/layers/ocr.py`

Configurable via `OCR_ENGINE` env var. Three modes:

### `dual` (default) -- PaddleOCR + GLM-OCR

Runs both engines and merges results:
- **PaddleOCR v5** (`paddleocr>=3.4.0`): Provides bounding boxes (spatial positions) but less accurate text
- **GLM-OCR** (via LiteLLM -> Ollama local): Provides accurate semantic text but no bounding boxes

Merge strategy: GLM text is used as the primary text output; PaddleOCR boxes are attached for source grounding.

### `glm_only` -- GLM-OCR only

GLM-OCR text, no bounding boxes. Fallback chain: `glm-ocr-local` -> `glm-ocr-cloud` -> `gemini-flash`.

### `paddle_only` -- PaddleOCR only

PaddleOCR text + bounding boxes. Fully offline, no API keys needed.

### PaddleOCR Details

- **Models**: `PP-OCRv5_server_det` (default, accurate) or `PP-OCRv5_mobile_det` (faster, used for prefill)
- **Thread safety**: `_paddle_lock` (threading.Lock) serializes GPU access -- PaddleOCR is not thread-safe
- **Memory management**: Processes one PDF page at a time (render to PNG at 150 DPI -> OCR -> free). Numpy array freed immediately after prediction. `gc.collect()` called after each page.
- **Warm-up**: Both `main.py` (API server) and `worker.py` pre-load PaddleOCR on startup to avoid slow first request
- **Event loop**: Synchronous PaddleOCR runs in `asyncio.to_thread()` to avoid blocking
- **PIR workaround**: `enable_mkldnn=False` for CPU mode (PaddlePaddle 3.3+ PIR compiler breaks OneDNN kernels)
- **API**: Uses PaddleOCR v3 API -- `ocr.predict(input=img_array)` returns iterator of dict-like results with `rec_texts`, `rec_scores`, `rec_polys`

### GLM-OCR Details

- Each page rendered to PNG at 150 DPI via PyMuPDF
- Images normalized to RGB PNG before sending (handles format edge cases via PIL)
- Prompt: `"Extract all text from this document."`
- Max tokens: 4096
- Pages processed sequentially (not parallel) to avoid Ollama overload

### Gemini OCR Fallback

- Used when both GLM-OCR local and cloud are down
- Detailed prompt: preserve structure, tables, numbers, units, reference ranges, dates, names exactly as shown. No summarization.
- Max tokens: 8192
- Supports native PDF input (no page-by-page rendering needed)
- Supported MIME types: PDF, JPEG, PNG, WebP, HEIC, HEIF, TIFF, GIF, BMP

### Output Model

```python
MergedOCRResult(
    text: str,              # Primary text (GLM in dual, PaddleOCR in paddle_only)
    num_pages: int,
    paddle_pages: list[PaddleOCRPage],  # Bounding boxes per page
    glm_text: str,          # GLM text (if available)
    method: str,            # "merged" | "paddle_only" | "glm_only" | "reader" | "failed"
    model: str,             # Which LLM was used (e.g. "glm-ocr-local", "gemini-flash")
)
```

---

## Layer 2.5: Regex Preprocessing

**File**: `app/pipeline/prefill.py` (`preprocess_full` function)

Runs after OCR, before extraction. No LLM calls -- pure regex/heuristic.

1. `clean_text()`: NFKC normalization, strip control chars, collapse whitespace, limit to 2 consecutive newlines
2. `detect_language()`: Arabic vs Latin character ratio in first 500 chars
3. `detect_type()`: Pattern matching against first 3000 chars for document type (Lab Report, Prescription, Physical Exam, Discharge Summary, Imaging Report)
4. `extract_hospital()`: Scans first 10 header lines for hospital/clinic/medical center patterns (EN + AR)
5. `extract_doctor()`: Scans first 2000 chars for `Dr.` / `physician:` / `attending:` / `دكتور` patterns
6. `extract_date()`: Date extraction utility

Results fill metadata gaps if the LLM extraction (Layer 3) doesn't return these fields.

---

## Layer 3: Two-Stage Extraction

**Files**: `app/pipeline/layers/extraction.py` (orchestrator), `extraction_langextract.py` (Stage A), `extraction_instructor.py` (Stage B)

### Stage A: LangExtract

**Purpose**: Extract entities with source grounding (character offsets -> bounding boxes)

1. Build messages with few-shot examples (`app/extraction_examples/few_shot_examples.py`)
2. LLM call (`gemini-flash`, 8000 tokens, temp 0.1)
3. Parse JSON response -- entities array with `entity_type`, `name`, `value`, `unit`, `source_text`, `char_start`, `char_end`, `confidence`
4. For each entity, build grounding source:
   - Build char offset map from PaddleOCR boxes (`build_char_offset_map`)
   - Search entity name in PaddleOCR text for bbox lookup (more unique than full source text)
   - Use entity value for disambiguation when name appears multiple times (e.g., "LYMPH" in header vs data row -- value picks the correct row)
   - Fallback: char interval in OCR text, then case-insensitive search
5. Capture PaddleOCR row text (`paddle_row_text`) for each lab -- used as unit fallback in normalization
6. Blood pressure entities auto-split: `blood_pressure` with `value_primary` and `value_secondary` -> separate `systolic_blood_pressure` and `diastolic_blood_pressure` entities

### Stage A Entity Parsing Details

- **Lab results**: `value` converted to float (string -> float), `reference_min`/`reference_max` parsed with `_fix_ref_range()` (negative min with null max -> positive max, catches OCR em-dash-as-minus)
- **Medications**: `dosage_amount` as float, `frequency_count` as int, `frequency_unit` validated
- **Vital signs**: Compound vitals (BP) split into separate entities
- **Diagnoses**: Simple name + date + confidence

### Stage B: Instructor

**Purpose**: Structured extraction with Pydantic validation, also extracts document metadata (title, date, hospital, doctor, type)

1. Build messages with system prompt specifying exact JSON schema for all entity types + metadata
2. LLM call (`gemini-flash`, 8000 tokens, temp 0.1)
3. Parse into typed Pydantic models
4. Includes diagnosis code extraction (`diagnosis_code`, `code_system` defaulting to ICD-10)

### Merge Strategy

| Scenario | Result |
|----------|--------|
| Both succeed | Stage A entities (have grounding) + Stage B metadata. Stage B entities fill gaps not found in Stage A (by name dedup) |
| Stage A fails | Stage B entirely (lose grounding) |
| Both fail | Empty result |

### Post-Merge Processing

1. Fill metadata gaps from regex preprocessing (date, type, hospital, doctor)
2. **Deduplication**: Remove duplicates within each entity list by lowercase name/type, keeping first occurrence
3. Log dedup count

### Retry Logic

Both stages retry up to 2 times (`MAX_RETRIES = 2`) on failure before giving up.

### Prompt Design

Prompts (`app/prompts/extraction.py`) are highly specific:
- **is_abnormal detection**: Explicit list of flag patterns (H, HH, L, LL, High, Low, *, **, arrows, Arabic flags, bold/highlighted)
- **source_text**: Must be VERBATIM copy-paste -- never rewrite or expand abbreviations
- **vital_type**: Enumerated valid values, NEVER use "blood_pressure"
- **frequency_unit**: Must be one of `hour`, `day`, `week`, `month`, `year`, `as_needed`
- **PRN handling**: Set `frequency_unit="as_needed"`, `frequency_count=null`, do NOT put in notes
- **ai_notes**: OCR/extraction problems ONLY, never clinical interpretations

---

## Layer 4: Canonical Mapping

**File**: `app/pipeline/layers/canonical.py`

Maps raw extracted entity names to standardized canonical concepts in the `canonical_concepts` table. Four-tier matching with dimension guard.

### Step-by-Step

**Step 1: Collect entity refs**
- Build `_EntityRef` for each lab, medication, diagnosis (not vital signs)
- Dedup by `(name_lower, concept_type, unit_dimension)` -- same name with different units (e.g., Lymphocytes % vs Lymphocytes absolute) are treated as separate entities

**Step 2: Multi-term alias search (Tier 1)**
- `_extract_search_terms()` generates multiple search candidates from raw name, in priority order:
  - Full name: `"hematocrit (hct)"`
  - Parenthetical abbreviation: `"hct"` (handles ASCII and fullwidth parens)
  - Without parenthetical: `"hematocrit"`
  - Before comma: `"ldl chol."` from `"ldl chol., calculated"`
  - Comma-reordered: `"total cholesterol"` from `"cholesterol, total"`
  - Short first word: `"ldl"` (if <=6 chars, likely abbreviation)
  - Affix-stripped forms of all above: strips prefixes (`serum `, `blood `, `plasma `, `total `, `fasting `, etc.) and suffixes (` level`, ` count`, ` test`, ` value`, ` measurement`, ` concentration`)
- For each search term, query `canonical_concepts.aliases` (case-insensitive `get_canonical_by_alias_all`)
- **Dimension guard**: Reject matches where unit dimensions are incompatible:
  - `percent` vs `count_per_vol` or `concentration`
  - `concentration` vs `mass_or_volume`
  - Lenient for `unknown`/`other` dimensions
- **Multi-candidate tiebreaker**: When multiple concepts match same alias, score by `(value_fits_range, unit_match_score)`:
  - `value_fits_range`: Checks if extracted value plausibly fits the concept's `metadata.normal_ranges` (within 10x band)
  - `unit_match_score`: 2 for exact/equivalent match, 1 for same dimension, 0 for no info
- **Self-learning**: If matched via sub-term (not full name), add original name as new alias to the concept for future instant lookup

**Step 3: Batch embed unmatched names (Tier 2)**
- Collect all names that had no alias match
- Single batch embedding call (`gemini-embedding`, 768 dims)

**Step 4: Parallel vector search**
- For each embedded name, query `match_canonical_concepts` (pgvector cosine similarity)
- Returns top 5 candidates above `CANONICAL_MEDIUM_THRESHOLD` (0.65)
- Dimension guard applied to embedding results too

**Step 5: Route by similarity score**

| Similarity | Action | Confidence |
|------------|--------|------------|
| >= 0.85 (high) | Auto-accept, add alias for future | similarity score |
| 0.65-0.85 (medium) | LLM arbitration (Tier 3) | LLM-determined |
| < 0.65 (low) | Create new concept | 0.60 |

**Step 6: LLM arbitration (Tier 3)**
- Prompt (`app/prompts/mapping.py`): Show raw term + candidate list with similarity scores, ask which best matches
- LLM picks best match (confidence >= 0.7 to accept) or says "none"
- If match: add alias, return match
- If no match: falls through to create new concept

**Step 7: Create new concept**
- LLM standardizes the name: returns `canonical_name`, LOINC/ATC/ICD-10 code, category, `canonical_unit`
- Prompt specifies: use SHORT canonical names (e.g., "CK-MB", not "Creatine kinase.MB [Mass/volume] in Serum or Plasma")
- Before inserting, checks if LLM's canonical name already exists in DB (prevents duplicates from garbled OCR -- e.g., "HENOXOLBIN" -> "Hemoglobin")
- Dimension guard on reuse too (prevents wrong-dimension reuse, e.g., "Neutrophils" % vs absolute)
- Generates embedding for the new canonical name
- Inserts with `user_id` (per-user concepts) or NULL (global)

**Step 8: Apply results back**
- Sets on each entity: `canonical_name`, `mapping_method`, `canonical_unit`, `category`, `test_code`/`medication_code`/`diagnosis_code`, `needs_review`, `extraction_confidence` (blended with `match_confidence`), `concept_metadata`, `concept_id`
- Unmapped entities: `mapping_method="unmapped"`, `needs_review=true`, confidence capped at 0.30

**Post-canonical dedup**: After mapping, deduplicates labs by `canonical_name` (catches "WBC" and "White Blood Cells" mapping to the same concept).

### Mapping Methods Summary

| Method | Meaning | Confidence |
|--------|---------|-----------|
| `alias` | Matched via alias lookup (Tier 1) | 0.98 (full match) / 0.90 (sub-term) |
| `embedding` | Matched via vector similarity (Tier 2) | similarity score |
| `llm` | LLM arbitrated or created new concept (Tier 3) | 0.60-0.80 |
| `unmapped` | No match found at any tier | 0.30 |

---

## Layer 4b: Targeted Vision

**File**: `app/pipeline/layers/targeted_vision.py`

Post-canonical verification using page images. **Only runs for Tier 3 (LLM-mapped) or unmapped labs** -- skips entirely when all labs are Tier 1/2 (zero cost for most documents).

### Process

1. **Filter targets**: Labs where `mapping_method in ("llm", None)` or `(needs_review and not canonical_name)`
2. **Group by page**: Uses extraction sources to find which page each lab is on
3. **Render pages**: PDF pages to PNG at 200 DPI (via `asyncio.to_thread`), images used as-is
4. **Parallel verification**: For each target lab on each page, send page image + lab details to Gemini Vision (`chat_completion_vision`, 1000 tokens, temp 0.1)
5. **Apply corrections** if confidence >= 0.7:
   - Value, unit, reference range corrections
   - Test name correction (requires confidence >= 0.8)
   - Updates `ai_notes` with `"Vision corrected (conf=X.X)"`
6. **Re-run canonical mapping** if any test names were corrected by vision (names might now match existing concepts)

### Verification Prompt

For each lab, the prompt:
1. States the current extracted values (test name, value, unit)
2. Asks to find the test row by name in the page image
3. Read actual value, unit, reference range from image
4. Compare and return JSON: corrections or `{"correct": true}`
5. If test not found on page: `{"correct": true, "confidence": 0.0}`

### Skip Conditions

Returns `{"skipped": true}` with reason when:
- No Tier 3/unmapped labs exist (`"no_tier3_or_unmapped"`)
- No renderable pages available (`"no_renderable_pages"`)

---

## Layer 5: Normalization

**File**: `app/pipeline/layers/normalization.py`

Converts extracted lab values to canonical units and detects abnormal/critical values. Runs AFTER canonical mapping so `canonical_name` and `concept_metadata` are available.

### Multi-Pass Approach

**Pass 1: Deterministic conversion**
- Uses `canonical_name` (not `test_name`) for lookup -- more reliable after mapping
- Priority chain for conversion factor:
  1. Normalize unit string (OCR/Unicode fixes via `normalize_unit_str`)
  2. Exact match (already canonical -- `from_norm == canonical_norm`)
  3. Unit equivalence groups (no math, just relabel -- e.g., `meq/l` = `mmol/l`)
  4. DB-driven conversions (from `concept_metadata.unit_conversions`)
  5. Static `CANONICAL_UNITS` dict (~80 tests with conversion factors)
  6. Special conversions: Temperature F->C, HbA1c IFCC->NGSP
- **PaddleOCR fallback**: If conversion fails, extract unit from `paddle_row_text` using regex (`_UNIT_PATTERN`) and retry (catches cases where GLM OCR dropped the unit but PaddleOCR saw it)
- Reference ranges converted using the same factor as the value
- Original reference ranges saved to `original_reference_min`/`original_reference_max` before conversion

**Pass 1.1: Same-unit passthrough**
- Sets `normalized_value = value` when units are already equivalent (ensures consistent UI display even without conversion)

**Pass 1.5: Unitless ratio heuristic**
- For percentage tests where `canonical_unit == "%"` and `0 < value < 1`: assumes ratio, multiplies by 100
- Flags `needs_review = true` with note

**Pass 2: LLM batch fallback**
- Collects all unknown conversions (where deterministic failed and units differ)
- Deduplicates by `(name.lower(), from_unit_normalized, to_unit_normalized)`
- Single LLM call (`gemini-flash`, temp 0.0) asking for multiplication factors
- Prompt: `"Given (test_name, from_unit, to_unit), return factor. null if impossible."`
- Results cached back to `canonical_concepts.metadata.unit_conversions` for future instant lookups
- Null factors (impossible conversions) are also cached to prevent re-asking
- Labs that still fail after all passes: flagged with `needs_review=true` and unit mismatch note

**Pass 3: Plausibility + abnormality detection**
- **Plausibility** (`check_plausibility`): Rejects OCR errors by checking if value is within 10x the reference range width on either side
  - Priority: document-provided range -> DB range (`concept_metadata.normal_ranges`) -> static `NORMAL_RANGES` -> accept any non-negative
- **Abnormal detection** (`check_abnormal`): Checks normalized value against reference range
  - Supports single-bound ranges (only min, only max)
  - Returns `(is_abnormal, is_critical)`
- **Critical detection**: Value > 2x range width outside bounds, or value > 3x upper bound (single-bound)

### Unit Converter Details (`app/utils/unit_converter.py`)

**OCR normalization** (`normalize_unit_str`):
- Unicode NFC + character replacements: `u00b5`/`u03bc` -> `u`, `u00b2` -> `^2`, `u00d7` -> `x`, em/en-dash -> `-`, degree sign removed
- OCR fixes (~25 patterns): `mmo1` -> `mmol`, `g/d1` -> `g/dl`, `x109/` -> `x10^9/`, `f1` -> `fl`, `p9` -> `pg`, `x10%/` -> `x10^9/` (percent from misread superscript 9), `THOUS./CU MM` -> `x10^3/ul`, etc.
- Shorthands: `cu.mm`/`cu mm`/`/cmm`/`cmm`/`cumm` -> `/ul`, `mcg` -> `ug`, `thou` -> `x10^3`, `micro` -> `u`

**Equivalence groups** (13 groups, no math needed):
- `meq/l` = `mmol/l` (monovalent electrolytes)
- `iu/l` = `u/l` (enzyme activity)
- `uiu/ml` = `miu/l` = `mu/l` (TSH)
- `ug/l` = `ng/ml` = `mcg/l` (ferritin, prolactin)
- `pg/ml` = `ng/l` (troponin, BNP)
- `k/ul` = `x10^3/ul` = `thou/ul` = `10^3/ul` (WBC, platelets)
- `m/ul` = `x10^6/ul` = `10^6/ul` (RBC)
- `sec` = `seconds` = `s` (time)
- `mm/h` = `mm/hr` (ESR)
- `ug/dl` = `mcg/dl` (micro concentration)
- `%` = `percent`
- `ml/min/1.73m2` = `ml/min/1.73m^2` (eGFR)
- `/ul` = `/mm3` = `cells/ul` = `cells/mm3` (cell counts -- 1 uL = 1 mm3)

**Dimension classifier** (`classify_unit_dimension`):
- Returns: `percent`, `count_per_vol`, `concentration`, `mass_or_volume`, `ratio`, `time`, `other`, `unknown`
- Used by canonical mapping's dimension guard

**Static conversion table** (`CANONICAL_UNITS`): ~80 entries covering:
- Hematology: hemoglobin, hematocrit, WBC, RBC, platelets, MCV, MCH, MCHC, RDW, MPV, ESR, differentials (% and absolute)
- Chemistry: glucose, HbA1c, lipids (total chol, HDL, LDL, triglycerides, VLDL)
- Kidney: creatinine, BUN, urea, uric acid, eGFR
- Liver: ALT, AST, ALP, GGT, bilirubin (total/direct), albumin, total protein
- Electrolytes: sodium, potassium, chloride, calcium, phosphorus, magnesium, bicarbonate, CO2
- Thyroid: TSH, free T4, free T3, T4, T3
- Iron: iron, ferritin, TIBC, transferrin saturation
- Coagulation: PT, INR, aPTT, fibrinogen, D-dimer
- Cardiac: troponin I/T, BNP, NT-proBNP, CK, CK-MB, LDH
- Inflammatory: CRP, hs-CRP, procalcitonin
- Vitamins: Vitamin D, B12, folate
- Diabetes: insulin, C-peptide
- Urinalysis: specific gravity, pH
- Vitals: BP, heart rate, temperature, respiratory rate, SpO2, weight, height, BMI

**Static normal ranges** (`NORMAL_RANGES`): ~60 entries with (min, max) in canonical units, used as fallback when DB ranges unavailable.

---

## Layer 5b: Validation

**File**: `app/pipeline/layers/validation.py`

Pure deterministic checks after normalization. No LLM calls. Catches problems the LLM missed.

### Lab Result Checks

1. **Missed abnormality flags**: Scans `source_text` and `raw_value_text` for flag indicators:
   - Unambiguous only: `HH`, `LL`, `High`, `Low`, `Abnormal`, `Critical`, `مرتفع`, `منخفض`, `↑`, `↓`, `▲`, `▼`, `*`, `**`
   - Note: Single-letter `H`/`L` excluded -- causes false positives with OCR-fragmented units like "MMOL/ L", "MMOU L"
   - Secondary check: value vs reference range using `normalized_value` when available (catches flags missed by text scan)
2. **Inverted reference range**: Swaps `ref_min`/`ref_max` if `min > max`, flags `needs_review`
3. **Failed normalization**: If unit present but `normalized_value` is null and canonical unit is known, flags the suspicious unit with details
4. **Missing unit**: Value without unit flagged for review

### Vital Sign Checks

Physiological survival bounds -- values outside these are OCR/extraction errors, not real measurements:

| Vital | Min | Max | Unit |
|-------|-----|-----|------|
| Systolic BP | 40 | 300 | mmHg |
| Diastolic BP | 20 | 200 | mmHg |
| Heart Rate | 20 | 300 | bpm |
| Respiratory Rate | 4 | 60 | breaths/min |
| SpO2 | 40 | 100 | % |
| Weight | 0.5 | 500 | kg |
| Height | 20 | 280 | cm |
| BMI | 5 | 100 | kg/m2 |
| Temperature (C) | 25 | 45 | C |
| Temperature (F) | 77 | 113 | F |

### Medication Checks

- Invalid `dosage_unit` not in: `mg`, `g`, `mcg`, `ml`, `IU`, `tablet`, `capsule`, `drop`, `puff`, `patch`, `unit`
- Invalid `frequency_unit` not in: `hour`, `day`, `week`, `month`, `year`, `as_needed`
- Dosage amount without unit (or vice versa)

---

## Layer 6: Embedding

**Files**: `app/pipeline/layers/embedding.py`, `app/services/embedding_service.py`

Three-level embeddings for RAG (Retrieval-Augmented Generation) stored in `document_embeddings` table.

### Embedding Levels

| Level | Type | Content | Purpose |
|-------|------|---------|---------|
| 1 | `raw_text` | Overlapping text chunks (512 tokens / ~2048 chars, 64 token / ~256 char overlap) | Full-text semantic search |
| 2 | `canonical_fact` | Structured fact sentences per entity | Entity-level search ("What was my hemoglobin?") |
| 3 | `transcript` | Document summary (title, type, date, hospital, entity lists) | Document-level overview search |

### Canonical Fact Format Examples

```
Hemoglobin: 14.5 g/dL (normal range 12.0-17.5), status: normal, category: hematology
heart_rate: 72 bpm
Medication: Metformin 500mg 2x/day
Diagnosis: Type 2 Diabetes diagnosed 2026-01-15
```

### Transcript Format Example

```
Document: Complete Blood Count Report
Type: Lab Report
Date: 2026-03-01
Hospital: City Medical Center
Lab tests: Hemoglobin, WBC, Platelets, RBC
Medications: Metformin, Amlodipine
Diagnoses: Type 2 Diabetes
Vitals: systolic_blood_pressure, diastolic_blood_pressure
```

### Optimization

All texts (chunks + facts + transcript) are collected upfront and sent in a **single batch embedding call** to `gemini-embedding` (768 dimensions). Embeddings are then assigned back by index -- avoids N separate API calls.

Each embedding row includes metadata: `chunk_type`, `document_type`, `document_title`, `document_date`, and entity-specific metadata (`entity_type`, `category`).

---

## Post-Pipeline: Save & Notify

After all layers complete (in `orchestrator.py`):

1. **Date fallback**: If no date was extracted, uses current UTC date. Applies to all entities missing dates.
2. **PRN medication normalization**: Converts notes like "as needed", "prn", "عند الحاجة", "عند اللزوم" -> `frequency_unit="as_needed"`, `frequency_count=null`, clears `notes`
3. **Build extraction data**: `_build_extraction_data()` formats all entities for the PostgreSQL `save_extraction_results` function
4. **Save to DB**: Calls `save_extraction_results()` -- handles deduplication, returns inserted IDs and duplicate counts
5. **Deduct credits**: `AI_CREDITS_PER_EXTRACTION` (3) credits from user's balance
6. **Mark complete**: Updates `processing_jobs` with full result payload:
   - Entity counts (lab_results, medications, vital_signs, diagnoses)
   - `needs_review` count
   - `input_method` ("ocr" or "reader")
   - `ocr_method` ("merged", "paddle_only", "glm_only")
   - Duplicate counts (if any skipped)
   - All `layer_statuses` (name, status, duration_ms, details)
   - All `layer_outputs` (structured data from each layer)
7. **Update document**: Sets `documents.processing_status = "completed"`
8. **Notify user**: Creates notification with summary, e.g.:
   - `"CBC Report" -- 15 lab results, 2 medications. 3 results need review.`
   - `"CBC Report" -- all 5 entities were duplicates of existing records.`
   - Priority `high` if any results need review

### Error Handling

On failure at any layer:
- Sets `documents.processing_status = "failed"`
- Sets `processing_jobs.status = "failed"` with error message (truncated to 500 chars)
- Appends failed `LayerStatus` with error details
- Preserves partial `layer_statuses` and `layer_outputs` from completed layers
- Notifies user: `"Failed to process 'Document Title'."`

---

## On-Demand Endpoints

**File**: `app/api/documents.py`

### `POST /documents/prefill`
Instant metadata suggestions for newly uploaded documents. See [Layer 0](#layer-0-prefill).

### `POST /documents/process`
Start full extraction pipeline (async). Creates a `processing_job` with `status="pending"`, sends PG NOTIFY to worker. Returns `job_id` for polling.

Supports `start_from_layer` parameter for single-layer reruns (debug/sandbox -- bypasses Prefect, runs directly via `run_single_layer`).

### `GET /documents/{id}/status`
Poll processing status. Returns `status`, `progress_percent`, `result` (layer statuses/outputs), and `error`.

### `POST /documents/fix-lab-result`
AI re-verification of a single flagged lab result against its source page image.

**File**: `app/pipeline/fix_review.py`

Process:
1. Fetch lab result + extraction source (page number) from DB
2. Download document, render page at 200 DPI
3. Send full page image to Gemini Vision with detailed 3-source prompt:
   - **Source 1**: The image (attached)
   - **Source 2**: Raw extraction (what OCR extracted -- value, unit, ref range)
   - **Source 3**: Normalized values (if available -- auto-converted to standard unit)
4. AI compares all three sources and returns corrections or confirms correctness
5. Returns `LabResultSuggestion` with current vs suggested values
6. Handles normalized vs raw reference range comparison (prevents false diffs from unit conversion)

### `POST /documents/fix-lab-results-batch`
Same as above but for multiple lab results in parallel (max 50 per request).

### `POST /documents/renormalize-lab-result`
Re-normalize a single lab result after manual user edit.

**File**: `app/pipeline/renormalize.py`

Process:
1. Fetch lab result's `canonical_name` from DB
2. Look up canonical concept by name to get `canonical_unit` + `metadata.unit_conversions`
3. Run `convert_value()` with new raw values
4. Save: `normalized_value`, `canonical_unit`, converted `reference_min`/`reference_max`, original refs

### `POST /documents/renormalize-lab-results-batch`
Same as above but for multiple lab results in parallel (max 100 per request).

### `POST /documents/deep-analyze`
On-demand full-document vision verification of ALL lab results (not just Tier 3).

Process:
1. Fetch all lab results for document (includes normalized fields)
2. Fetch extraction sources for page mapping
3. Group labs by page, render needed pages at 200 DPI
4. Verify each lab in parallel against page image (skips user-verified labs via `verified_by_user` flag)
5. Recomputes abnormality flags from current values (catches wrong flags even when OCR values are correct)
6. Returns `DeepAnalyzeResponse` with `suggestions` list, `total_labs_checked`, `corrections_found`

---

## Data Models

**File**: `app/models/extraction.py`

### LabResultEntity

| Field | Type | Source | Description |
|-------|------|--------|-------------|
| `test_name` | `str` | Layer 3 | Raw extracted test name |
| `test_code` | `str?` | Layer 4 | LOINC code from canonical mapping |
| `value` | `float?` | Layer 3 | Raw extracted numeric value |
| `raw_value_text` | `str?` | Layer 3 | Original text ("positive", ">200", "12.5") |
| `unit` | `str?` | Layer 3 | Raw extracted unit |
| `reference_min` | `float?` | Layer 3/5 | After normalization: converted reference range |
| `reference_max` | `float?` | Layer 3/5 | After normalization: converted reference range |
| `original_reference_min` | `float?` | Layer 5 | Pre-normalization reference range (saved before conversion) |
| `original_reference_max` | `float?` | Layer 5 | Pre-normalization reference range |
| `is_abnormal` | `bool` | Layer 5/5b | From normalization + validation checks |
| `is_critical` | `bool` | Layer 5 | Value > 2x range width outside bounds |
| `test_date` | `str?` | Layer 3 | YYYY-MM-DD |
| `extraction_confidence` | `float` | Layer 3/4 | 0.0-1.0 (blended extraction + mapping confidence) |
| `source_text` | `str` | Layer 3 | Verbatim from document |
| `canonical_name` | `str?` | Layer 4 | Standard name from canonical mapping |
| `canonical_unit` | `str?` | Layer 4 | Standard unit from canonical concept |
| `normalized_value` | `float?` | Layer 5 | Value converted to canonical unit |
| `mapping_method` | `str?` | Layer 4 | "alias", "embedding", "llm", "unmapped" |
| `category` | `str?` | Layer 4 | "hematology", "lipids", etc. |
| `needs_review` | `bool` | Layer 4/5/5b | Flagged for user review |
| `notes` | `str?` | Layer 3 | Lab comments ("fasting sample", "hemolyzed") |
| `ai_notes` | `str?` | Layer 3/4b/5/5b | OCR/extraction/normalization problems only |
| `concept_metadata` | `dict?` | Layer 4 | Transient -- from canonical_concepts.metadata |
| `concept_id` | `str?` | Layer 4 | Transient -- canonical concept UUID |
| `paddle_row_text` | `str?` | Layer 3 | Transient -- PaddleOCR row text for unit fallback |

### MedicationEntity

| Field | Type | Description |
|-------|------|-------------|
| `name` | `str` | Medication name |
| `dosage_amount` | `float?` | e.g., 500 |
| `dosage_unit` | `str?` | mg, g, mcg, ml, IU, tablet, capsule, drop, puff, patch, unit |
| `frequency_count` | `int?` | e.g., 2 (null for as_needed) |
| `frequency_unit` | `str?` | hour, day, week, month, year, as_needed |
| `medication_code` | `str?` | ATC code |
| `start_date` / `end_date` | `str?` | YYYY-MM-DD |
| `source_text` | `str` | Verbatim from document |
| `notes` | `str?` | Instructions ("take with food") |
| `canonical_name` | `str?` | From canonical mapping |
| `mapping_method` | `str?` | alias/embedding/llm/unmapped |
| `needs_review` | `bool` | Flagged for review |

### VitalSignEntity

| Field | Type | Description |
|-------|------|-------------|
| `vital_type` | `str` | systolic_blood_pressure, diastolic_blood_pressure, heart_rate, temperature, respiratory_rate, oxygen_saturation, weight, height, bmi |
| `value_primary` | `float?` | ONE value per entity (BP split into 2 entities) |
| `unit` | `str?` | mmHg, bpm, C, etc. |
| `measurement_date` | `str?` | YYYY-MM-DD |

### DiagnosisEntity

| Field | Type | Description |
|-------|------|-------------|
| `name` | `str` | Diagnosis name |
| `diagnosis_code` | `str?` | ICD-10 code |
| `code_system` | `str` | Default "ICD-10" |
| `diagnosis_date` | `str?` | YYYY-MM-DD |
| `canonical_name` | `str?` | From canonical mapping |
| `mapping_method` | `str?` | alias/embedding/llm/unmapped |

### ExtractionSourceEntity (Grounding)

| Field | Type | Description |
|-------|------|-------------|
| `entity_type` | `str` | "lab_result", "medication", "vital_sign", "diagnosis" |
| `entity_table` | `str` | DB table name |
| `entity_index` | `int?` | 0-based index within entity type array |
| `source_type` | `str` | "bounding_box" or "char_interval" |
| `page_number` | `int?` | Page in document |
| `raw_text` | `str` | Source text snippet |
| `confidence` | `float` | 0.0-1.0 |
| `bounding_box` | `dict?` | {page, x1, y1, x2, y2, page_width, page_height} |
| `char_interval` | `dict?` | {start, end, text} |

### Pipeline Models (`app/models/pipeline.py`)

- **LayerStatus**: `name`, `status` (pending/running/completed/failed/skipped), `duration_ms`, `error`, `details`
- **PipelineResult**: Full result with extraction, text, counts, telemetry, layer statuses
- **PreprocessResult**: Regex preprocessing output (cleaned text, suggested metadata, language)

---

## LLM Client & Routing

**File**: `app/services/llm_client.py`

Single `AsyncOpenAI` client pointing at LiteLLM proxy (`LITELLM_URL/v1`). Singleton pattern via `get_llm_client()`. All calls go through one gateway.

### Provider Aliases

| Provider string | Model alias |
|----------------|-------------|
| `"gemini"` | `gemini-flash` (from `MODEL_GEMINI_FLASH`) |
| `"gemini-lite"` | `gemini-flash-lite` (from `MODEL_GEMINI_FLASH_LITE`) |

### Methods

| Method | Purpose | Used By |
|--------|---------|---------|
| `chat_completion()` | Text completion | Extraction, mapping arbitration, unit conversion |
| `chat_completion_json()` | Text completion + `response_format: json_object` | Prefill |
| `chat_completion_vision()` | Image + text (base64 encoded) | OCR, targeted vision, fix review, deep analyze |
| `get_embedding()` | Single text embedding | New concept creation |
| `get_embeddings_batch()` | Batch text embeddings | Canonical mapping, RAG embedding |

### JSON Extraction (`_extract_json`)

Robust JSON parser that handles LLM output quirks:
1. Try direct `json.loads()`
2. Strip markdown code fences (`\`\`\`json ... \`\`\``) and retry
3. Balanced-brace extraction -- walks the string character by character tracking `{}`/`[]` depth, string escaping, and quote state. Extracts the **last** valid JSON object/array found (handles reasoning preamble).

---

## Source Grounding

**File**: `app/utils/grounding.py`

Maps extracted entities back to their source locations in the document for UI highlighting.

### Char Offset Map

`build_char_offset_map(paddle_pages)` builds:
- A sorted list of `(char_start, char_end, bbox, text)` from all PaddleOCR boxes across all pages
- Concatenated `paddle_text` string that the offsets refer to
- Page separators (`\n\n---\n\n`) accounted for in offsets
- Individual boxes separated by newlines in the offset calculation

**Important**: Grounding searches against `paddle_text` (not GLM text) for correct bbox lookups in dual mode.

### Bbox Lookup Strategy (`find_bboxes_for_text`)

1. **Exact substring match**: Find ALL occurrences of search text (lowercased) in PaddleOCR's concatenated text
2. **Disambiguation by value**: When entity name appears multiple times, prefer the match whose row contains the entity value (checks all boxes on same page within 2% vertical distance). Example: "LYMPH" appears as section header AND as test name -- the one with "45" in the same row is the correct match.
3. **Fragment matching** (fallback): Extract tokens (words >= 2 chars, numbers) from search text, score each PaddleOCR box by token hits. Groups same-row boxes (same page, within 2% vertical distance of best match). Handles cases where PaddleOCR splits text differently than GLM (e.g., separate boxes for "WBC", "14.8", "x 10^9/L").

### Row Text Extraction (`get_row_text`)

Concatenates all PaddleOCR box texts on the same row (same page, within 2% vertical distance) -- used for unit fallback in normalization when GLM OCR missed the unit.

---

## Canonical Seed Data

**Files**: `app/seed/canonical_seed.json`, `app/seed/build_seed_from_loinc.py`, `app/seed/loinc_codes.json`, `app/seed/non_loinc_concepts.json`

### Seed Contents

129 canonical concepts:
- **Lab tests** (~90): Hematology (CBC, differential %), chemistry (glucose, HbA1c), lipids, kidney, liver, electrolytes, thyroid, iron, coagulation, cardiac, inflammatory, vitamins, diabetes, urinalysis
- **Medications** (~15): Common drugs (Metformin, Amlodipine, Atorvastatin, etc.)
- **Diagnoses** (~15): Common conditions (Type 2 Diabetes, Hypertension, etc.)
- **Vital signs** (~9): BP (systolic/diastolic), heart rate, temperature, respiratory rate, SpO2, weight, height, BMI

### LOINC Enrichment (`build_seed_from_loinc.py`)

Reads LOINC 2.82 CSV files (~230MB in `data/loinc/`, gitignored) to enrich seed concepts:
- English aliases from LOINC `RELATEDNAMES2`, `SHORTNAME`, `CONSUMER_NAME`
- 7 language translations: Arabic (arJO32), French (frFR18), Spanish (esES12), German (deDE15), Turkish (trTR19), Chinese (zhCN5), Russian (ruRU20)
- Result: 599 -> 1,874 aliases across all concepts

Each concept in `canonical_seed.json` includes:
- `canonical_name`, `canonical_code` (LOINC/ATC/ICD-10), `code_system`
- `aliases` (multilingual, lowercase, deduplicated)
- `category` (hematology, lipids, kidney, liver, etc.)
- `canonical_unit` (standard reporting unit)
- `metadata.normal_ranges` (default, male, female reference ranges)

### Seed Loading

```bash
cd services/ai-v3 && python -m app.seed.load_seed
```

Loads `canonical_seed.json` into `canonical_concepts` table, generating embeddings for each concept.

---

## Configuration Reference

**File**: `app/config.py` -- Pydantic `BaseSettings` with `.env` file loading.

| Setting | Default | Description |
|---------|---------|-------------|
| `supabase_url` | (required) | Supabase project URL |
| `supabase_service_role_key` | (required) | Bypasses RLS |
| `supabase_jwt_secret` | (required) | JWT verification |
| `ai_service_api_key` | (required) | Shared with Next.js app |
| `litellm_url` | `http://localhost:4000` | LiteLLM proxy URL |
| `litellm_api_key` | `sk-halaty-local-dev` | LiteLLM auth key |
| `model_gemini_flash` | `gemini-flash` | Main model alias |
| `model_gemini_flash_lite` | `gemini-flash-lite` | Fast/cheap model alias |
| `model_embedding` | `gemini-embedding` | Embedding model alias |
| `model_glm_ocr` | `glm-ocr-local` | OCR model alias |
| `embedding_dimensions` | `768` | Embedding vector size |
| `ocr_engine` | `dual` | `dual` / `glm_only` / `paddle_only` |
| `paddleocr_lang` | `en` | PaddleOCR language model |
| `paddleocr_use_gpu` | `false` | GPU for PaddleOCR |
| `paddleocr_det_model` | `PP-OCRv5_server_det` | Detection model (server or mobile) |
| `langextract_passes` | `2` | Extraction retry attempts |
| `langextract_max_workers` | `4` | Parallel extraction workers |
| `prefill_max_chars` | `3000` | Max text sent to prefill LLM |
| `prefill_timeout_seconds` | `3.0` | Prefill total timeout |
| `canonical_high_threshold` | `0.85` | Auto-accept embedding similarity |
| `canonical_medium_threshold` | `0.65` | LLM arbitration threshold |
| `max_pages_per_document` | `50` | Reject PDFs above this |
| `max_file_size_mb` | `50` | Reject files above this |
| `worker_poll_interval_seconds` | `30` | Fallback polling interval |
| `worker_max_concurrent_jobs` | `2` | Concurrent pipeline runs per worker |
| `ai_credits_per_extraction` | `3` | Credits deducted per document |
| `ai_credits_per_chat` | `1` | Credits deducted per chat |
| `prefect_api_url` | `http://localhost:4200/api` | Prefect server URL |
| `database_url` | `""` | Direct PG DSN (optional, derived from supabase_url if empty) |
| `allowed_origins` | `http://localhost:3000,...` | CORS origins (comma-separated) |
| `log_level` | `INFO` | Logging level |

### Derived Properties

- `cors_origins`: Splits `allowed_origins` by comma
- `pg_dsn`: If `database_url` is set, uses it directly. Otherwise derives from `supabase_url`:
  - localhost/127.0.0.1 -> `postgresql://postgres:postgres@127.0.0.1:54322/postgres`
  - host.docker.internal -> same but with docker host
  - Production: extracts project ref from Supabase URL

---

## File Map

```
services/ai-v3/
├── app/
│   ├── main.py                          # FastAPI app, CORS, Scalar docs (dev), PaddleOCR warmup
│   ├── worker.py                        # Job worker (PG LISTEN/NOTIFY, Prefect, PHI redaction)
│   ├── config.py                        # Pydantic BaseSettings (all env vars)
│   ├── dependencies.py                  # API key verification middleware
│   │
│   ├── api/
│   │   ├── router.py                    # API router setup
│   │   ├── documents.py                 # /prefill, /process, /status, /fix, /deep-analyze, /renormalize
│   │   ├── chat.py                      # AI chat endpoint
│   │   └── health.py                    # Health check
│   │
│   ├── pipeline/
│   │   ├── orchestrator.py              # Prefect @flow + 7 @tasks (retries, timeouts, progress)
│   │   ├── runner.py                    # Non-Prefect pipeline runner + shared helpers
│   │   ├── prefill.py                   # Layer 0: regex + LLM metadata suggestions
│   │   ├── fix_review.py                # AI re-verification (Gemini Vision, 3-source prompt)
│   │   ├── renormalize.py               # Re-normalize after manual edits
│   │   └── layers/
│   │       ├── ingestion.py             # Layer 1: file routing (PDF/DOCX/text/image)
│   │       ├── ocr.py                   # Layer 2: PaddleOCR v5 + GLM-OCR + Gemini fallback
│   │       ├── extraction.py            # Layer 3: orchestrator (Stage A + B merge + dedup)
│   │       ├── extraction_langextract.py # Layer 3 Stage A: LLM extraction + bbox grounding
│   │       ├── extraction_instructor.py  # Layer 3 Stage B: structured extraction + metadata
│   │       ├── canonical.py             # Layer 4: 4-tier mapping (alias/embed/LLM/create)
│   │       ├── targeted_vision.py       # Layer 4b: per-page vision for Tier 3 labs
│   │       ├── normalization.py         # Layer 5: unit conversion + abnormality detection
│   │       ├── validation.py            # Layer 5b: deterministic validation checks
│   │       ├── embedding.py             # Layer 6: 3-level RAG embeddings
│   │       └── vision_verify.py         # Legacy (kept for reference, not in auto pipeline)
│   │
│   ├── models/
│   │   ├── extraction.py                # LabResult, Medication, VitalSign, Diagnosis, Metadata, Source
│   │   ├── pipeline.py                  # LayerStatus, PipelineResult, PreprocessResult
│   │   ├── ocr.py                       # PaddleOCRBox/Page, GLMOCRResult, MergedOCRResult
│   │   ├── common.py                    # BoundingBox, CharInterval
│   │   ├── documents.py                 # API request/response models
│   │   ├── chat.py                      # Chat models
│   │   └── vision.py                    # Vision models
│   │
│   ├── prompts/
│   │   ├── extraction.py                # 3 prompts: extraction, prefill, langextract
│   │   ├── mapping.py                   # 2 prompts: arbitration, new concept
│   │   ├── conversion.py               # 1 prompt: batch unit conversion
│   │   ├── chat.py                      # Chat system prompt
│   │   └── vision_verify.py            # Vision verification prompt (legacy)
│   │
│   ├── services/
│   │   ├── llm_client.py                # AsyncOpenAI -> LiteLLM singleton (5 methods)
│   │   ├── supabase_client.py           # PostgREST + Storage client (service role)
│   │   ├── embedding_service.py         # 3-level embedding generation (batch)
│   │   └── chat_service.py             # AI chat service
│   │
│   ├── utils/
│   │   ├── unit_converter.py            # OCR normalization, equivalence, conversions, ranges
│   │   ├── grounding.py                 # Char offset -> bbox mapping, row text, fragments
│   │   ├── date_parser.py              # Date extraction/validation
│   │   └── bbox.py                      # Bounding box utilities
│   │
│   ├── seed/
│   │   ├── canonical_seed.json          # 129 concepts, 1874 aliases (LOINC-enriched)
│   │   ├── loinc_codes.json             # Curated LOINC codes + metadata + ref ranges
│   │   ├── non_loinc_concepts.json      # Medications, diagnoses, vital signs
│   │   ├── build_seed_from_loinc.py     # LOINC CSV -> seed generator (7 languages)
│   │   └── load_seed.py                 # Seed -> DB loader (generates embeddings)
│   │
│   └── extraction_examples/
│       └── few_shot_examples.py         # Few-shot examples for LangExtract Stage A
│
├── data/
│   └── loinc/                           # LOINC 2.82 CSVs (gitignored, ~230MB)
│       ├── Loinc.csv                    # Main LOINC table (82MB)
│       ├── ConsumerName.csv             # Patient-friendly names (3.2MB)
│       └── *LinguisticVariant.csv       # 7 language translations
│
├── pyproject.toml                       # Python >=3.11, deps: fastapi, paddleocr, prefect, etc.
├── .env.example                         # All env vars with documentation
├── install.sh                           # Interactive setup script
└── README.md
```

```
services/infra/
├── docker-compose.yml                   # 5 services: Ollama, ollama-pull, LiteLLM, Redis, Prefect
├── config.yaml                          # 5 model aliases, fallback chains, Redis cache, HIPAA
├── .env.example                         # LiteLLM env vars (master key, DB, Redis, API keys)
├── ensure-databases.sh                  # Creates litellm + prefect databases in Supabase PG
└── README.md                            # Full infrastructure docs
```

### Dependencies (`pyproject.toml`)

**Core**: `fastapi`, `uvicorn`, `httpx`, `pydantic`, `pydantic-settings`, `structlog`, `tenacity`, `asyncpg`, `openai`, `PyJWT`
**Document processing**: `Pillow`, `pymupdf`, `python-docx`, `python-multipart`
**OCR**: `paddleocr>=3.4.0` (+ `paddlepaddle>=3.2.0` or `paddlepaddle-gpu` for GPU)
**Extraction**: `langextract>=0.1.0`, `instructor>=1.7.0`
**Orchestration**: `prefect>=3.6.0`
**Constraint**: `numpy<2.4` (PaddlePaddle breaks on numpy 2.4+)
